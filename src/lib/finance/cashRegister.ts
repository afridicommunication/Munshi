import type { Expense, OwnerCapitalEntry, PaymentBreakdownPart } from '../../types/index.ts';
import { roundPKR } from './money.ts';
import { normalizePaymentBreakdown } from './paymentMethods.ts';
import { computeDayOwnerCashMovements, computeExpensesForDate } from './expensesAndCapital.ts';

export interface DayCashBreakdown {
  cashSalesTotal: number;
  cashPaymentsReceived: number;
  digitalAndBankTotal: number;
  methodBreakdown: {
    bankTransfer: number;
    jazzCash: number;
    easyPaisa: number;
    cheque: number;
  };
  cashLoansGiven: number;
  cashSupplierPayments: number;
  externalCashSupplierPayments: number;
  digitalSupplierPayments: number;
  totalCashInflow: number;
  totalCashOutflowExcludingExpenses: number;
}

/**
 * Single authoritative formula used by DailyRegisterPage live preview, client closeDailyRegister,
 * and server computeDayCashFiguresTx so drawer figures never drift between client and PostgreSQL.
 */
export function computeDayCashBreakdown(params: {
  businessDate: string;
  payments: Array<{
    amount: number;
    paymentMethod: string;
    paymentBreakdown?: PaymentBreakdownPart[] | null;
    referenceNumber?: string;
    receivedAt?: string;
    isReversed?: boolean;
  }>;
  dealerLoans: Array<{
    amount: number;
    paymentMethod: string;
    givenAt?: string;
    isReversed?: boolean;
  }>;
  supplierPayments?: Array<{
    amount: number;
    paymentMethod: string;
    paymentBreakdown?: PaymentBreakdownPart[] | null;
    cashSource?: string;
    paidAt?: string;
    isReversed?: boolean;
  }>;
}): DayCashBreakdown {
  const { businessDate, payments, dealerLoans, supplierPayments = [] } = params;

  let cashSalesTotal = 0;
  let cashPaymentsReceived = 0;
  let digitalAndBankTotal = 0;
  const methodBreakdown = {
    bankTransfer: 0,
    jazzCash: 0,
    easyPaisa: 0,
    cheque: 0,
  };

  const addDigitalMethodAmount = (methodName: string, partAmount: number) => {
    digitalAndBankTotal += partAmount;
    const m = (methodName || '').toLowerCase();
    if (m === 'bank transfer') methodBreakdown.bankTransfer += partAmount;
    else if (m === 'jazzcash') methodBreakdown.jazzCash += partAmount;
    else if (m === 'easypaisa') methodBreakdown.easyPaisa += partAmount;
    else if (m === 'cheque') methodBreakdown.cheque += partAmount;
  };

  for (const p of payments) {
    if (p.isReversed || !p.receivedAt || !p.receivedAt.startsWith(businessDate)) continue;
    const signedAmt = roundPKR(Number(p.amount || 0));
    if (signedAmt < 0) {
      // Today-dated customer refund voucher (from partial sale return)
      if (p.paymentMethod === 'Cash') {
        cashPaymentsReceived += signedAmt;
      } else {
        addDigitalMethodAmount(p.paymentMethod, signedAmt);
      }
      continue;
    }
    const amt = Math.max(0, signedAmt);
    const isInvoiceDeposit = (p.referenceNumber || '').startsWith('INV-DEPOSIT-');
    const parts = normalizePaymentBreakdown(p.paymentBreakdown);
    if (parts.length > 0) {
      for (const part of parts) {
        const partAmt = Math.max(0, roundPKR(part.amount));
        if (partAmt <= 0) continue;
        if (part.paymentMethod === 'Cash') {
          if (isInvoiceDeposit) cashSalesTotal += partAmt;
          else cashPaymentsReceived += partAmt;
        } else {
          addDigitalMethodAmount(part.paymentMethod, partAmt);
        }
      }
      continue;
    }

    if (p.paymentMethod === 'Cash') {
      if (isInvoiceDeposit) cashSalesTotal += amt;
      else cashPaymentsReceived += amt;
    } else {
      addDigitalMethodAmount(p.paymentMethod, amt);
    }
  }

  let cashLoansGiven = 0;
  for (const l of dealerLoans) {
    if (l.isReversed || !l.givenAt || !l.givenAt.startsWith(businessDate)) continue;
    if (l.paymentMethod === 'Cash') {
      cashLoansGiven += Math.max(0, roundPKR(Number(l.amount || 0)));
    }
  }

  let cashSupplierPayments = 0;
  let externalCashSupplierPayments = 0;
  let digitalSupplierPayments = 0;
  for (const sp of supplierPayments) {
    if (sp.isReversed || !sp.paidAt || !sp.paidAt.startsWith(businessDate)) continue;
    const amt = Math.max(0, roundPKR(Number(sp.amount || 0)));
    const parts = normalizePaymentBreakdown(sp.paymentBreakdown);
    if (parts.length > 0) {
      for (const part of parts) {
        const partAmt = Math.max(0, roundPKR(part.amount));
        if (partAmt <= 0) continue;
        if (part.paymentMethod === 'Cash') {
          if (sp.cashSource === 'external') externalCashSupplierPayments += partAmt;
          else cashSupplierPayments += partAmt;
        } else {
          digitalSupplierPayments += partAmt;
        }
      }
      continue;
    }

    if (sp.paymentMethod === 'Cash') {
      if (sp.cashSource === 'external') externalCashSupplierPayments += amt;
      else cashSupplierPayments += amt;
    } else {
      digitalSupplierPayments += amt;
    }
  }

  return {
    cashSalesTotal,
    cashPaymentsReceived,
    digitalAndBankTotal,
    methodBreakdown,
    cashLoansGiven,
    cashSupplierPayments,
    externalCashSupplierPayments,
    digitalSupplierPayments,
    totalCashInflow: cashSalesTotal + cashPaymentsReceived,
    totalCashOutflowExcludingExpenses: cashLoansGiven + cashSupplierPayments,
  };
}

export function computeExpectedClosingCash(params: {
  openingCash: number;
  cashSalesTotal: number;
  cashPaymentsReceived: number;
  ownerCashAdded?: number;
  cashLoansGiven: number;
  cashSupplierPayments?: number;
  cashExpenses: number;
  ownerDrawingsCash?: number;
}): number {
  return roundPKR(
    Number(params.openingCash || 0) +
      Number(params.cashSalesTotal || 0) +
      Number(params.cashPaymentsReceived || 0) +
      Number(params.ownerCashAdded || 0) -
      Number(params.cashLoansGiven || 0) -
      Number(params.cashSupplierPayments || 0) -
      Number(params.cashExpenses || 0) -
      Number(params.ownerDrawingsCash || 0)
  );
}

/**
 * Always carries forward the Actual Counted Cash from the most recent closed register strictly before `businessDate`.
 */
export function computeSuggestedCarryForward(
  dailyRegisters: Array<{
    businessDate: string;
    status: string;
    actualClosingCash?: number | null;
    expectedClosingCash: number;
  }>,
  businessDate: string
): number {
  const priorClosed = dailyRegisters
    .filter((r) => r.status === 'closed' && r.businessDate < businessDate)
    .sort((a, b) => b.businessDate.localeCompare(a.businessDate));
  if (priorClosed.length === 0) return 0;
  const latest = priorClosed[0];
  if (latest.actualClosingCash !== null && latest.actualClosingCash !== undefined) {
    return Math.max(0, roundPKR(Number(latest.actualClosingCash)));
  }
  return Math.max(0, roundPKR(Number(latest.expectedClosingCash ?? 0)));
}

/**
 * Computes live expected cash in drawer for a business date across Dashboard, Reports, and Daily Closing.
 */
export function computeLiveDrawerCashSummary(params: {
  businessDate: string;
  payments: Parameters<typeof computeDayCashBreakdown>[0]['payments'];
  dealerLoans: Parameters<typeof computeDayCashBreakdown>[0]['dealerLoans'];
  supplierPayments?: Parameters<typeof computeDayCashBreakdown>[0]['supplierPayments'];
  expenses?: Expense[];
  ownerCapitalEntries?: OwnerCapitalEntry[];
  dailyRegisters?: Array<{
    businessDate: string;
    status: string;
    openingCash: number;
    cashExpenses: number;
    actualClosingCash?: number | null;
    expectedClosingCash: number;
  }>;
  expensesEnabled?: boolean;
  ownerDrawingsEnabled?: boolean;
}) {
  const {
    businessDate,
    payments,
    dealerLoans,
    supplierPayments = [],
    expenses = [],
    ownerCapitalEntries = [],
    dailyRegisters = [],
    expensesEnabled = true,
    ownerDrawingsEnabled = true,
  } = params;

  const reg = dailyRegisters.find((r) => r.businessDate === businessDate);
  const breakdown = computeDayCashBreakdown({
    businessDate,
    payments,
    dealerLoans,
    supplierPayments,
  });
  const expenseBreakdown = computeExpensesForDate({
    businessDate,
    expenses,
    dailyRegisters,
    overrideRegisterExpenses: reg ? reg.cashExpenses : 0,
    expensesEnabled,
  });
  const ownerCash = ownerDrawingsEnabled
    ? computeDayOwnerCashMovements(ownerCapitalEntries, businessDate)
    : { ownerCashAdded: 0, ownerDrawingsCash: 0 };
  const openingCash = reg ? reg.openingCash : computeSuggestedCarryForward(dailyRegisters, businessDate);
  const drawerCash = computeExpectedClosingCash({
    openingCash,
    cashSalesTotal: breakdown.cashSalesTotal,
    cashPaymentsReceived: breakdown.cashPaymentsReceived,
    ownerCashAdded: ownerCash.ownerCashAdded,
    cashLoansGiven: breakdown.cashLoansGiven,
    cashSupplierPayments: breakdown.cashSupplierPayments,
    cashExpenses: expenseBreakdown.cashExpensesTotal,
    ownerDrawingsCash: ownerCash.ownerDrawingsCash,
  });

  return {
    drawerCash,
    cashExpensesTotal: expenseBreakdown.cashExpensesTotal,
    ownerCashAdded: ownerCash.ownerCashAdded,
    ownerDrawingsCash: ownerCash.ownerDrawingsCash,
  };
}
