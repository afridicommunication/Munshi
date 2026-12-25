import type {
  Dealer,
  DealerLoan,
  Expense,
  FinancialIntegrityIssue,
  FinancialIntegrityReport,
  InventoryLocation,
  MobileUnit,
  OwnerCapitalEntry,
  Payment,
  Product,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../../types/index.ts';
import { formatLocalTimestamp } from '../dateUtils.ts';
import {
  computeDealerLedger,
  computeDealerRawNetBalance,
  computeDealerRawPayableBalance,
  computeSupplierPayableLedger,
} from './ledgers.ts';
import { roundPKR } from './money.ts';

/**
 * Full A-to-Z Financial & Inventory Integrity Audit:
 * - Verifies double-entry balance reconciliation on every dealer
 * - Verifies invoice arithmetic (subtotal - discount === total; paid + outstanding === total)
 * - Verifies zero duplicate IMEIs across all mobile units
 * - Verifies serialized product shelf quantities match available MobileUnits count
 */
export function verifyFinancialIntegrity(params: {
  dealers: Dealer[];
  sales: Sale[];
  loans: DealerLoan[];
  payments: Payment[];
  products: Product[];
  inventoryLocations: InventoryLocation[];
  mobileUnits: MobileUnit[];
  supplierPurchases?: SupplierPurchase[];
  supplierPayments?: SupplierPayment[];
  expenses?: Expense[];
  ownerCapitalEntries?: OwnerCapitalEntry[];
}): FinancialIntegrityReport {
  const {
    dealers,
    sales,
    loans,
    payments,
    products,
    inventoryLocations,
    mobileUnits,
    supplierPurchases = [],
    supplierPayments = [],
    expenses = [],
    ownerCapitalEntries = [],
  } = params;
  const issues: FinancialIntegrityIssue[] = [];

  for (const dealer of dealers) {
    const ledger = computeDealerLedger(sales, loans, payments, dealer.id);
    const derivedRaw = computeDealerRawNetBalance(sales, loans, payments, dealer.id);
    const ledgerFinal = ledger.length > 0 ? ledger[ledger.length - 1].runningBalance : 0;

    if (ledgerFinal !== derivedRaw) {
      issues.push({
        code: 'LEDGER_BALANCE_MISMATCH',
        severity: 'error',
        entityId: dealer.id,
        message: `${dealer.businessName}: Ledger closing balance (Rs. ${ledgerFinal.toLocaleString()}) differs from derived net (Rs. ${derivedRaw.toLocaleString()}).`,
      });
    }

    const payableLedger = computeSupplierPayableLedger(supplierPurchases, supplierPayments, dealer.id);
    const derivedPayable = computeDealerRawPayableBalance(supplierPurchases, supplierPayments, dealer.id);
    const payableFinal =
      payableLedger.length > 0 ? payableLedger[payableLedger.length - 1].runningBalance : 0;
    if (payableFinal !== derivedPayable) {
      issues.push({
        code: 'PAYABLE_LEDGER_MISMATCH',
        severity: 'error',
        entityId: dealer.id,
        message: `${dealer.businessName}: Payable ledger closing balance (Rs. ${payableFinal.toLocaleString()}) differs from derived payable (Rs. ${derivedPayable.toLocaleString()}).`,
      });
    }
  }

  for (const purchase of supplierPurchases) {
    if (purchase.isReversed) continue;
    const expectedOwed = Math.max(0, roundPKR(purchase.totalAmount) - roundPKR(purchase.amountPaid));
    if (roundPKR(purchase.balanceOwed) !== expectedOwed) {
      issues.push({
        code: 'PURCHASE_BALANCE_DRIFT',
        severity: 'warning',
        entityId: purchase.purchaseNumber,
        message: `Purchase ${purchase.purchaseNumber}: Expected balance owed Rs. ${expectedOwed.toLocaleString()}, stored Rs. ${purchase.balanceOwed.toLocaleString()}.`,
      });
    }
  }

  for (const sale of sales) {
    if (sale.isReversed) continue;
    const expectedTotal = Math.max(0, roundPKR(sale.subtotal) - roundPKR(sale.discount));
    if (roundPKR(sale.total) !== expectedTotal) {
      issues.push({
        code: 'INVOICE_TOTAL_DRIFT',
        severity: 'error',
        entityId: sale.invoiceNumber,
        message: `Invoice ${sale.invoiceNumber}: Subtotal - Discount (Rs. ${expectedTotal.toLocaleString()}) != Total (Rs. ${sale.total.toLocaleString()}).`,
      });
    }
    const expectedOutstanding = Math.max(0, roundPKR(sale.total) - roundPKR(sale.amountPaid));
    if (roundPKR(sale.outstandingAmount) !== expectedOutstanding) {
      issues.push({
        code: 'INVOICE_OUTSTANDING_DRIFT',
        severity: 'warning',
        entityId: sale.invoiceNumber,
        message: `Invoice ${sale.invoiceNumber}: Expected outstanding Rs. ${expectedOutstanding.toLocaleString()}, stored Rs. ${sale.outstandingAmount.toLocaleString()}.`,
      });
    }
  }

  const seenImeis = new Set<string>();
  for (const unit of mobileUnits) {
    const digits = unit.imei.replace(/\D/g, '');
    const normalized = digits.length > 0 ? digits : unit.imei.trim();
    if (seenImeis.has(normalized)) {
      issues.push({
        code: 'DUPLICATE_IMEI',
        severity: 'error',
        entityId: unit.imei,
        message: `Duplicate IMEI detected in mobile inventory: ${unit.imei} (${unit.modelName}).`,
      });
    }
    seenImeis.add(normalized);
  }

  for (const prod of products.filter((p) => p.trackingType === 'serialized')) {
    const availableUnits = mobileUnits.filter((u) => u.productId === prod.id && u.status === 'available').length;
    const shelfTotal = inventoryLocations
      .filter((l) => l.productId === prod.id)
      .reduce((sum, l) => sum + (l.quantity || 0), 0);

    if (availableUnits !== shelfTotal) {
      issues.push({
        code: 'SERIALIZED_STOCK_PARITY',
        severity: 'error',
        entityId: prod.id,
        message: `${prod.name}: Available IMEI count (${availableUnits}) differs from shelf total (${shelfTotal}).`,
      });
    }
  }

  for (const exp of expenses) {
    if (!Number.isFinite(exp.amount) || exp.amount <= 0) {
      issues.push({
        code: 'INVALID_EXPENSE_AMOUNT',
        severity: 'error',
        entityId: exp.expenseNumber || exp.id,
        message: `Expense ${exp.expenseNumber || exp.id}: Invalid amount (${exp.amount}).`,
      });
    }
  }
  for (const entry of ownerCapitalEntries) {
    if (!Number.isFinite(entry.amount) || entry.amount <= 0) {
      issues.push({
        code: 'INVALID_OWNER_CAPITAL_AMOUNT',
        severity: 'error',
        entityId: entry.entryNumber || entry.id,
        message: `Owner entry ${entry.entryNumber || entry.id}: Invalid amount (${entry.amount}).`,
      });
    }
  }

  return {
    checkedAt: formatLocalTimestamp(new Date(), true),
    isHealthy: issues.filter((i) => i.severity === 'error').length === 0,
    dealersChecked: dealers.length,
    salesChecked: sales.length,
    loansChecked: loans.length,
    paymentsChecked: payments.length,
    mobileUnitsChecked: mobileUnits.length,
    issues,
  };
}
