import type {
  Expense,
  MobileUnit,
  OwnerCapitalEntry,
  Product,
  Sale,
} from '../../types/index.ts';
import { roundPKR } from './money.ts';

export interface DailyExpenseBreakdown {
  standaloneCashExpenses: number;
  standaloneNonCashExpenses: number;
  registerExtraCashExpenses: number;
  cashExpensesTotal: number;
  totalExpenses: number;
}

/**
 * Computes expenses for a given YYYY-MM-DD date.
 */
export function computeExpensesForDate(params: {
  businessDate: string;
  expenses?: Expense[];
  dailyRegisters?: Array<{ businessDate: string; cashExpenses: number }>;
  overrideRegisterExpenses?: number;
  expensesEnabled?: boolean;
}): DailyExpenseBreakdown {
  const {
    businessDate,
    expenses = [],
    dailyRegisters = [],
    overrideRegisterExpenses,
    expensesEnabled = true,
  } = params;

  if (!expensesEnabled) {
    return {
      standaloneCashExpenses: 0,
      standaloneNonCashExpenses: 0,
      registerExtraCashExpenses: 0,
      cashExpensesTotal: 0,
      totalExpenses: 0,
    };
  }

  let standaloneCashExpenses = 0;
  let standaloneNonCashExpenses = 0;
  for (const exp of expenses) {
    if (exp.isReversed || exp.expenseDate !== businessDate) continue;
    const amt = Math.max(0, roundPKR(exp.amount || 0));
    if (exp.paymentMethod === 'Cash') {
      standaloneCashExpenses += amt;
    } else {
      standaloneNonCashExpenses += amt;
    }
  }

  const registerMatch = dailyRegisters.find((r) => r.businessDate === businessDate);
  const registerExtraCashExpenses = Math.max(
    0,
    roundPKR(
      overrideRegisterExpenses !== undefined
        ? overrideRegisterExpenses
        : registerMatch?.cashExpenses || 0
    )
  );
  const cashExpensesTotal = roundPKR(standaloneCashExpenses + registerExtraCashExpenses);
  const totalExpenses = roundPKR(cashExpensesTotal + standaloneNonCashExpenses);

  return {
    standaloneCashExpenses: roundPKR(standaloneCashExpenses),
    standaloneNonCashExpenses: roundPKR(standaloneNonCashExpenses),
    registerExtraCashExpenses,
    cashExpensesTotal,
    totalExpenses,
  };
}

export function computeDayOwnerCashMovements(
  entries: OwnerCapitalEntry[],
  businessDate: string
): { ownerCashAdded: number; ownerDrawingsCash: number } {
  let ownerCashAdded = 0;
  let ownerDrawingsCash = 0;
  for (const entry of entries) {
    if (entry.isReversed || entry.entryDate !== businessDate) continue;
    if (entry.paymentMethod !== 'Cash') continue;
    const amt = Math.max(0, roundPKR(entry.amount || 0));
    if (entry.entryType === 'deposit') ownerCashAdded += amt;
    else if (entry.entryType === 'withdrawal') ownerDrawingsCash += amt;
  }
  return {
    ownerCashAdded: roundPKR(ownerCashAdded),
    ownerDrawingsCash: roundPKR(ownerDrawingsCash),
  };
}

export function computeOwnerCapitalSummary(entries: OwnerCapitalEntry[]): {
  totalWithdrawn: number;
  totalDeposited: number;
  netWithdrawn: number;
} {
  let totalWithdrawn = 0;
  let totalDeposited = 0;
  for (const entry of entries) {
    if (entry.isReversed) continue;
    const amt = Math.max(0, roundPKR(entry.amount || 0));
    if (entry.entryType === 'withdrawal') totalWithdrawn += amt;
    else if (entry.entryType === 'deposit') totalDeposited += amt;
  }
  return {
    totalWithdrawn: roundPKR(totalWithdrawn),
    totalDeposited: roundPKR(totalDeposited),
    netWithdrawn: roundPKR(totalWithdrawn - totalDeposited),
  };
}

export interface DailySaleProfitRow {
  saleId: string;
  invoiceNumber: string;
  customerName: string;
  createdAt: string;
  revenue: number;
  cogs: number;
  profit: number;
  marginPct: number;
}

export interface DailyProfitLossSummary {
  businessDate: string;
  salesCount: number;
  grossRevenue: number;
  discounts: number;
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  cashExpenses: number;
  nonCashExpenses: number;
  netProfit: number;
  grossMarginPct: number;
  netMarginPct: number;
  isLoss: boolean;
  billBreakdown: DailySaleProfitRow[];
}

function buildSaleLookupMaps(products: Product[], mobileUnits: MobileUnit[]) {
  const productMap = new Map<string, Product>();
  for (const p of products) {
    productMap.set(p.id, p);
  }
  const unitById = new Map<string, MobileUnit>();
  const unitsBySaleProduct = new Map<string, MobileUnit[]>();
  for (const u of mobileUnits) {
    unitById.set(u.id, u);
    if (u.soldSaleId && u.productId) {
      const key = `${u.soldSaleId}:${u.productId}`;
      const list = unitsBySaleProduct.get(key) || [];
      list.push(u);
      unitsBySaleProduct.set(key, list);
    }
  }
  return { productMap, unitById, unitsBySaleProduct };
}

function computeSaleCogs(
  sale: Sale,
  lookups: ReturnType<typeof buildSaleLookupMaps>
): number {
  const { productMap, unitById, unitsBySaleProduct } = lookups;
  let saleCogs = 0;
  for (const item of sale.items || []) {
    const prod = productMap.get(item.productId);
    const qty = Math.max(0, Number(item.quantity || 0));

    if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
      let matchedCount = 0;
      for (const uid of item.mobileUnitIds) {
        const unit = unitById.get(uid);
        if (unit) {
          saleCogs += roundPKR(unit.purchaseCost || prod?.purchaseCost || 0);
          matchedCount += 1;
        }
      }
      if (qty > matchedCount) {
        saleCogs += roundPKR((prod?.purchaseCost || 0) * (qty - matchedCount));
      }
    } else if (prod?.trackingType === 'serialized') {
      const matchedUnits = unitsBySaleProduct.get(`${sale.id}:${item.productId}`) || [];
      if (matchedUnits.length > 0) {
        const slice = matchedUnits.slice(0, Math.max(1, qty));
        for (const u of slice) {
          saleCogs += roundPKR(u.purchaseCost || prod.purchaseCost || 0);
        }
        if (qty > slice.length) {
          saleCogs += roundPKR((prod.purchaseCost || 0) * (qty - slice.length));
        }
      } else {
        saleCogs += roundPKR((prod.purchaseCost || 0) * qty);
      }
    } else {
      saleCogs += roundPKR((prod?.purchaseCost || 0) * qty);
    }
  }
  return roundPKR(saleCogs);
}

/**
 * Computes Daily Profit & Loss (P&L) for a given YYYY-MM-DD business date.
 */
export function computeDailyProfitLoss(params: {
  businessDate: string;
  sales: Sale[];
  products: Product[];
  mobileUnits: MobileUnit[];
  dailyRegisters?: Array<{ businessDate: string; cashExpenses: number }>;
  expenses?: Expense[];
  expensesEnabled?: boolean;
  overrideExpenses?: number;
}): DailyProfitLossSummary {
  const {
    businessDate,
    sales,
    products,
    mobileUnits,
    dailyRegisters = [],
    expenses: expenseList = [],
    expensesEnabled = true,
    overrideExpenses,
  } = params;

  const lookups = buildSaleLookupMaps(products, mobileUnits);

  const daySales = sales.filter(
    (s) => !s.isReversed && Boolean(s.createdAt) && s.createdAt.startsWith(businessDate)
  );

  let grossRevenue = 0;
  let discounts = 0;
  let netRevenue = 0;
  let totalCogs = 0;
  const billBreakdown: DailySaleProfitRow[] = [];

  for (const sale of daySales) {
    const saleGross = roundPKR(sale.subtotal || 0);
    const saleDiscount = roundPKR(sale.discount || 0);
    const saleRevenue = roundPKR(sale.total || 0);
    const saleCogs = computeSaleCogs(sale, lookups);
    const saleProfit = roundPKR(saleRevenue - saleCogs);
    const saleMarginPct =
      saleRevenue > 0 ? Number(((saleProfit / saleRevenue) * 100).toFixed(1)) : 0;

    grossRevenue += saleGross;
    discounts += saleDiscount;
    netRevenue += saleRevenue;
    totalCogs += saleCogs;

    billBreakdown.push({
      saleId: sale.id,
      invoiceNumber: sale.invoiceNumber,
      customerName: sale.customerName || sale.dealerName,
      createdAt: sale.createdAt,
      revenue: saleRevenue,
      cogs: saleCogs,
      profit: saleProfit,
      marginPct: saleMarginPct,
    });
  }

  const expBreakdown = computeExpensesForDate({
    businessDate,
    expenses: expenseList,
    dailyRegisters,
    overrideRegisterExpenses: overrideExpenses,
    expensesEnabled,
  });

  const grossProfit = roundPKR(netRevenue - totalCogs);
  const netProfit = roundPKR(grossProfit - expBreakdown.totalExpenses);
  const grossMarginPct =
    netRevenue > 0 ? Number(((grossProfit / netRevenue) * 100).toFixed(1)) : 0;
  const netMarginPct = netRevenue > 0 ? Number(((netProfit / netRevenue) * 100).toFixed(1)) : 0;

  billBreakdown.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    businessDate,
    salesCount: daySales.length,
    grossRevenue: roundPKR(grossRevenue),
    discounts: roundPKR(discounts),
    netRevenue: roundPKR(netRevenue),
    cogs: roundPKR(totalCogs),
    grossProfit,
    expenses: expBreakdown.totalExpenses,
    cashExpenses: expBreakdown.cashExpensesTotal,
    nonCashExpenses: expBreakdown.standaloneNonCashExpenses,
    netProfit,
    grossMarginPct,
    netMarginPct,
    isLoss: netProfit < 0,
    billBreakdown,
  };
}

/**
 * Computes Profit & Loss (P&L) for an arbitrary pre-filtered list of sales and expenses.
 */
export function computePeriodProfitLoss(params: {
  sales: Sale[];
  products: Product[];
  mobileUnits: MobileUnit[];
  expenses?: Expense[];
  expensesEnabled?: boolean;
}): {
  salesCount: number;
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  netProfit: number;
  isLoss: boolean;
} {
  const { sales, products, mobileUnits, expenses: expenseList = [], expensesEnabled = true } = params;
  const lookups = buildSaleLookupMaps(products, mobileUnits);

  let netRevenue = 0;
  let totalCogs = 0;
  let activeCount = 0;

  for (const sale of sales) {
    if (sale.isReversed) continue;
    activeCount += 1;
    netRevenue += roundPKR(sale.total || 0);
    totalCogs += computeSaleCogs(sale, lookups);
  }

  let totalExpenses = 0;
  if (expensesEnabled) {
    for (const exp of expenseList) {
      if (exp.isReversed) continue;
      totalExpenses += Math.max(0, roundPKR(exp.amount || 0));
    }
  }

  const grossProfit = roundPKR(netRevenue - totalCogs);
  const netProfit = roundPKR(grossProfit - totalExpenses);

  return {
    salesCount: activeCount,
    netRevenue: roundPKR(netRevenue),
    cogs: roundPKR(totalCogs),
    grossProfit,
    expenses: roundPKR(totalExpenses),
    netProfit,
    isLoss: netProfit < 0,
  };
}

/**
 * Computes cumulative all-time business Net Profit vs Owner Drawings / Returned Capital.
 */
export function computeCumulativeProfitAndOwnerBalance(params: {
  sales: Sale[];
  products: Product[];
  mobileUnits: MobileUnit[];
  expenses?: Expense[];
  dailyRegisters?: Array<{ businessDate: string; cashExpenses: number }>;
  ownerEntries?: OwnerCapitalEntry[];
  expensesEnabled?: boolean;
}): {
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  totalExpenses: number;
  netProfitEarned: number;
  totalWithdrawn: number;
  totalDeposited: number;
  netOwnerWithdrawn: number;
  availableRetainedProfit: number;
} {
  const {
    sales,
    products,
    mobileUnits,
    expenses: expenseList = [],
    dailyRegisters = [],
    ownerEntries = [],
    expensesEnabled = true,
  } = params;

  const lookups = buildSaleLookupMaps(products, mobileUnits);
  let netRevenue = 0;
  let cogs = 0;
  for (const sale of sales) {
    if (sale.isReversed) continue;
    netRevenue += roundPKR(sale.total || 0);
    cogs += computeSaleCogs(sale, lookups);
  }

  let totalExpenses = 0;
  if (expensesEnabled) {
    for (const exp of expenseList) {
      if (!exp.isReversed) totalExpenses += Math.max(0, roundPKR(exp.amount || 0));
    }
    for (const reg of dailyRegisters) {
      totalExpenses += Math.max(0, roundPKR(reg.cashExpenses || 0));
    }
  }

  const grossProfit = roundPKR(netRevenue - cogs);
  const netProfitEarned = roundPKR(grossProfit - totalExpenses);
  const ownerSummary = computeOwnerCapitalSummary(ownerEntries);
  const availableRetainedProfit = roundPKR(netProfitEarned - ownerSummary.netWithdrawn);

  return {
    netRevenue: roundPKR(netRevenue),
    cogs: roundPKR(cogs),
    grossProfit,
    totalExpenses: roundPKR(totalExpenses),
    netProfitEarned,
    totalWithdrawn: ownerSummary.totalWithdrawn,
    totalDeposited: ownerSummary.totalDeposited,
    netOwnerWithdrawn: ownerSummary.netWithdrawn,
    availableRetainedProfit,
  };
}
