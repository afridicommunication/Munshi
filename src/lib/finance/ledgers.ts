import type {
  DealerLoan,
  LedgerEntry,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../../types/index.ts';
import { roundPKR } from './money.ts';
import { formatPaymentBreakdownDetail, formatPaymentMethodWithFallbackRef } from './paymentMethods.ts';

interface RawLedgerRow {
  date: string;
  rawTimestamp: number;
  sortOrder: number;
  type: LedgerEntry['type'];
  referenceId: string;
  referenceNumber: string;
  description: string;
  debit: number;
  credit: number;
  performedBy: string;
  isReversed?: boolean;
}

function finalizeLedgerRows(
  rows: RawLedgerRow[],
  dealerId: string,
  idPrefix: string,
  deltaFn: (row: RawLedgerRow) => number
): LedgerEntry[] {
  rows.sort(
    (a, b) =>
      a.rawTimestamp - b.rawTimestamp ||
      a.sortOrder - b.sortOrder ||
      a.referenceNumber.localeCompare(b.referenceNumber)
  );

  let running = 0;
  return rows.map((row, idx) => {
    running = roundPKR(running + deltaFn(row));
    return {
      id: `${idPrefix}-${dealerId}-${row.referenceId}-${idx}`,
      dealerId,
      date: row.date,
      type: row.type,
      referenceId: row.referenceId,
      referenceNumber: row.referenceNumber,
      description: row.description,
      debit: row.debit,
      credit: row.credit,
      runningBalance: running,
      performedBy: row.performedBy,
      isReversed: row.isReversed,
    };
  });
}

export function computeDealerTotalSales(sales: Sale[], dealerId: string): number {
  return roundPKR(
    sales
      .filter((s) => s.dealerId === dealerId && !s.isReversed)
      .reduce((sum, s) => sum + roundPKR(s.total || 0), 0)
  );
}

export function computeDealerTotalLoans(loans: DealerLoan[], dealerId: string): number {
  return roundPKR(
    loans
      .filter((l) => l.dealerId === dealerId && !l.isReversed)
      .reduce((sum, l) => sum + roundPKR(l.amount || 0), 0)
  );
}

export function computeDealerTotalPaid(payments: Payment[], dealerId: string): number {
  return roundPKR(
    payments
      .filter((p) => p.dealerId === dealerId && !p.isReversed)
      .reduce((sum, p) => sum + roundPKR(p.amount || 0), 0)
  );
}

/**
 * Strict Double-Entry Derived Balance:
 * Net Balance = Sum(Active Sales Debits) + Sum(Active Cash Loan Debits) - Sum(Active Payment Credits)
 */
export function computeDealerRawNetBalance(
  sales: Sale[],
  loans: DealerLoan[],
  payments: Payment[],
  dealerId: string
): number {
  const totalSales = computeDealerTotalSales(sales, dealerId);
  const totalLoans = computeDealerTotalLoans(loans, dealerId);
  const totalPaid = computeDealerTotalPaid(payments, dealerId);
  return roundPKR(totalSales + totalLoans - totalPaid);
}

export function computeDealerBalance(
  sales: Sale[],
  loans: DealerLoan[],
  payments: Payment[],
  dealerId: string
): number {
  return Math.max(0, computeDealerRawNetBalance(sales, loans, payments, dealerId));
}

export function computeDealerTotalTakenFromShop(
  purchases: SupplierPurchase[],
  dealerId: string
): number {
  return roundPKR(
    purchases
      .filter((p) => p.dealerId === dealerId && !p.isReversed)
      .reduce((sum, p) => sum + roundPKR(p.totalAmount || 0), 0)
  );
}

export function computeDealerTotalPaidToShop(
  supplierPayments: SupplierPayment[],
  dealerId: string
): number {
  return roundPKR(
    supplierPayments
      .filter((p) => p.dealerId === dealerId && !p.isReversed)
      .reduce((sum, p) => sum + roundPKR(p.amount || 0), 0)
  );
}

export function computeDealerRawPayableBalance(
  purchases: SupplierPurchase[],
  supplierPayments: SupplierPayment[],
  dealerId: string
): number {
  const totalTaken = computeDealerTotalTakenFromShop(purchases, dealerId);
  const totalPaid = computeDealerTotalPaidToShop(supplierPayments, dealerId);
  return roundPKR(totalTaken - totalPaid);
}

export function computeDealerPayableBalance(
  purchases: SupplierPurchase[],
  supplierPayments: SupplierPayment[],
  dealerId: string
): number {
  return Math.max(0, computeDealerRawPayableBalance(purchases, supplierPayments, dealerId));
}

/**
 * Builds chronological double-entry payable ledger for a supplier/shop account.
 * Stock Taken = Credit (+) increasing balance owed; Payment Paid = Debit (-) reducing balance owed.
 */
export function computeSupplierPayableLedger(
  purchases: SupplierPurchase[],
  supplierPayments: SupplierPayment[],
  dealerId: string
): LedgerEntry[] {
  const rows: RawLedgerRow[] = [];

  purchases
    .filter((p) => p.dealerId === dealerId)
    .forEach((p) => {
      const ts = new Date(p.purchasedAt).getTime() || 0;
      const summary = [
        p.itemsSummary?.trim(),
        p.lotNumber ? `Lot ${p.lotNumber}` : '',
        p.notes?.trim(),
      ]
        .filter(Boolean)
        .join(' · ');

      rows.push({
        date: p.purchasedAt,
        rawTimestamp: ts,
        sortOrder: 1,
        type: 'supplier_purchase',
        referenceId: p.id,
        referenceNumber: p.purchaseNumber,
        description: summary ? `Stock Taken — ${summary}` : 'Stock Taken / Purchase Bill',
        debit: 0,
        credit: roundPKR(p.totalAmount),
        performedBy: p.recordedByName,
        isReversed: p.isReversed,
      });

      if (p.isReversed) {
        const revTs = new Date(p.reversedAt || p.purchasedAt).getTime() || ts;
        rows.push({
          date: p.reversedAt || p.purchasedAt,
          rawTimestamp: Math.max(ts + 1000, revTs),
          sortOrder: 4,
          type: 'reversal',
          referenceId: p.id,
          referenceNumber: `${p.purchaseNumber}-REV`,
          description: `Reversal of ${p.purchaseNumber}: ${p.reversalReason || 'Cancelled'}`,
          debit: roundPKR(p.totalAmount),
          credit: 0,
          performedBy: p.reversedBy || 'Owner',
        });
      }
    });

  supplierPayments
    .filter((p) => p.dealerId === dealerId)
    .forEach((p) => {
      const ts = new Date(p.paidAt).getTime() || 0;
      const noteText = p.notes ? ` — ${p.notes}` : '';
      const methodLabel = formatPaymentMethodWithFallbackRef(
        p.paymentMethod,
        p.paymentBreakdown,
        p.referenceNumber
      );

      rows.push({
        date: p.paidAt,
        rawTimestamp: ts,
        sortOrder: 2,
        type: 'supplier_payment',
        referenceId: p.id,
        referenceNumber: p.paymentNumber,
        description: `Paid to Shop via ${methodLabel}${noteText}`,
        debit: roundPKR(p.amount),
        credit: 0,
        performedBy: p.paidByName,
        isReversed: p.isReversed,
      });

      if (p.isReversed) {
        const revTs = new Date(p.reversedAt || p.paidAt).getTime() || ts;
        rows.push({
          date: p.reversedAt || p.paidAt,
          rawTimestamp: Math.max(ts + 1000, revTs),
          sortOrder: 4,
          type: 'reversal',
          referenceId: p.id,
          referenceNumber: `${p.paymentNumber}-REV`,
          description: `Supplier Payment Reversal (${p.paymentNumber}): ${p.reversalReason || 'Cancelled'}`,
          debit: 0,
          credit: roundPKR(p.amount),
          performedBy: p.reversedBy || 'Owner',
        });
      }
    });

  return finalizeLedgerRows(rows, dealerId, 'payable-ledger', (r) => r.credit - r.debit);
}

/**
 * Builds the deterministic, chronological double-entry ledger for a dealer.
 */
export function computeDealerLedger(
  sales: Sale[],
  loans: DealerLoan[],
  payments: Payment[],
  dealerId: string
): LedgerEntry[] {
  const rows: RawLedgerRow[] = [];

  sales
    .filter((s) => s.dealerId === dealerId)
    .forEach((s) => {
      const ts = new Date(s.createdAt).getTime() || 0;
      const imeiCount = s.items.reduce((sum, i) => sum + (i.imeis?.length || 0), 0);
      const baseLabel =
        imeiCount > 0
          ? `Sale Invoice (${s.items.length} line${s.items.length > 1 ? 's' : ''}, ${imeiCount} IMEI unit${imeiCount > 1 ? 's' : ''})`
          : `Sale Invoice (${s.items.length} item${s.items.length > 1 ? 's' : ''})`;
      const customerDetails = [s.customerName?.trim(), s.customerPhone?.trim()]
        .filter(Boolean)
        .join(' · ');
      const itemLabel = customerDetails ? `${baseLabel} · ${customerDetails}` : baseLabel;

      rows.push({
        date: s.createdAt,
        rawTimestamp: ts,
        sortOrder: 1,
        type: 'sale',
        referenceId: s.id,
        referenceNumber: s.invoiceNumber,
        description:
          (s.paymentBreakdown?.length || 0) >= 2
            ? `${itemLabel} [Split: ${formatPaymentBreakdownDetail(s.paymentMethod, s.paymentBreakdown)}]`
            : itemLabel,
        debit: roundPKR(s.total),
        credit: 0,
        performedBy: s.employeeName,
        isReversed: s.isReversed,
      });

      if (s.isReversed) {
        const revTs = new Date(s.reversedAt || s.createdAt).getTime() || ts;
        rows.push({
          date: s.reversedAt || s.createdAt,
          rawTimestamp: Math.max(ts + 1000, revTs),
          sortOrder: 4,
          type: 'reversal',
          referenceId: s.id,
          referenceNumber: `${s.invoiceNumber}-REV`,
          description: `Reversal of ${s.invoiceNumber}: ${s.reversalReason || 'Cancelled'}`,
          debit: 0,
          credit: roundPKR(s.total),
          performedBy: s.reversedBy || 'Owner',
        });
      }
    });

  loans
    .filter((l) => l.dealerId === dealerId)
    .forEach((l) => {
      const ts = new Date(l.givenAt).getTime() || 0;
      const noteSuffix = l.notes ? ` — ${l.notes}` : '';
      const dueSuffix = l.dueDate ? ` (Due: ${l.dueDate})` : '';

      rows.push({
        date: l.givenAt,
        rawTimestamp: ts,
        sortOrder: 2,
        type: 'loan',
        referenceId: l.id,
        referenceNumber: l.loanNumber,
        description: `Cash Loan Given via ${l.paymentMethod}${dueSuffix}${noteSuffix}`,
        debit: roundPKR(l.amount),
        credit: 0,
        performedBy: l.givenByName,
        isReversed: l.isReversed,
      });

      if (l.isReversed) {
        const revTs = new Date(l.reversedAt || l.givenAt).getTime() || ts;
        rows.push({
          date: l.reversedAt || l.givenAt,
          rawTimestamp: Math.max(ts + 1000, revTs),
          sortOrder: 4,
          type: 'reversal',
          referenceId: l.id,
          referenceNumber: `${l.loanNumber}-REV`,
          description: `Loan Reversal (${l.loanNumber}): ${l.reversalReason || 'Cancelled'}`,
          debit: 0,
          credit: roundPKR(l.amount),
          performedBy: l.reversedBy || 'Owner',
        });
      }
    });

  payments
    .filter((p) => p.dealerId === dealerId)
    .forEach((p) => {
      const ts = new Date(p.receivedAt).getTime() || 0;
      const methodLabel = formatPaymentMethodWithFallbackRef(
        p.paymentMethod,
        p.paymentBreakdown,
        p.referenceNumber
      );
      rows.push({
        date: p.receivedAt,
        rawTimestamp: ts,
        sortOrder: 3,
        type: 'payment',
        referenceId: p.id,
        referenceNumber: p.paymentNumber,
        description: `Payment via ${methodLabel}`,
        debit: 0,
        credit: roundPKR(p.amount),
        performedBy: p.receivedByName,
        isReversed: p.isReversed,
      });

      if (p.isReversed) {
        const revTs = new Date(p.reversedAt || p.receivedAt).getTime() || ts;
        rows.push({
          date: p.reversedAt || p.receivedAt,
          rawTimestamp: Math.max(ts + 1000, revTs),
          sortOrder: 4,
          type: 'reversal',
          referenceId: p.id,
          referenceNumber: `${p.paymentNumber}-REV`,
          description: `Payment Reversal (${p.paymentNumber}): ${p.reversalReason || 'Cancelled'}`,
          debit: roundPKR(p.amount),
          credit: 0,
          performedBy: p.reversedBy || 'Owner',
        });
      }
    });

  return finalizeLedgerRows(rows, dealerId, 'ledger', (r) => r.debit - r.credit);
}

/**
 * Reverses a payment's allocated amounts back onto linked non-reversed sales,
 * restoring `amountPaid`, `outstandingAmount`, and invoice `status` ('paid' / 'partial' / 'outstanding').
 */
export function applyPaymentReversalToSales(
  sales: Sale[],
  allocations: Array<{ saleId: string; amount: number }> | undefined
): Sale[] {
  if (!allocations || allocations.length === 0) return sales;
  const decBySaleId = new Map<string, number>();
  for (const alloc of allocations) {
    const amt = Math.max(0, roundPKR(Number(alloc.amount) || 0));
    if (!alloc.saleId || amt <= 0) continue;
    decBySaleId.set(alloc.saleId, roundPKR((decBySaleId.get(alloc.saleId) || 0) + amt));
  }
  if (decBySaleId.size === 0) return sales;

  return sales.map((sale) => {
    const dec = decBySaleId.get(sale.id);
    if (!dec || sale.isReversed) return sale;
    const newPaid = Math.max(0, roundPKR(Number(sale.amountPaid || 0) - dec));
    const newOut = Math.max(0, roundPKR(Number(sale.total || 0) - newPaid));
    const nextStatus: Sale['status'] =
      newOut === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'outstanding';
    return {
      ...sale,
      amountPaid: newPaid,
      outstandingAmount: newOut,
      status: nextStatus,
    };
  });
}
