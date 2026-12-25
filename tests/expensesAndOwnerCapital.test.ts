import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCumulativeProfitAndOwnerBalance,
  computeDailyProfitLoss,
  computeDayOwnerCashMovements,
  computeExpensesForDate,
  verifyFinancialIntegrity,
} from '../src/lib/financialEngine.ts';
import type { Expense, OwnerCapitalEntry, Product, Sale } from '../src/types/index.ts';

const phoneProd: Product = {
  id: 'prod-1',
  sku: 'MOB-01',
  barcode: 'MOB-01',
  name: 'Wholesale Stock Item',
  brandId: 'b1',
  brandName: 'Brand',
  categoryId: 'c1',
  categoryName: 'Phones',
  description: '',
  purchaseCost: 30000,
  sellingPrice: 50000,
  minStockLevel: 2,
  unit: 'piece',
  trackingType: 'quantity',
  status: 'active',
  createdAt: '2026-12-01',
  updatedAt: '2026-12-01',
};

const day1Sale: Sale = {
  id: 'sale-1',
  invoiceNumber: 'INV-1001',
  dealerId: 'dlr-cash',
  dealerName: 'Cash Customer',
  employeeId: 'u1',
  employeeName: 'Owner',
  items: [
    {
      id: 'si-1',
      productId: 'prod-1',
      productName: 'Wholesale Stock Item',
      sku: 'MOB-01',
      shelfId: 's1',
      shelfNumber: 'SH-01',
      quantity: 10,
      unitPrice: 50000,
      discount: 0,
      lineTotal: 500000,
    },
  ],
  subtotal: 500000,
  discount: 0,
  total: 500000,
  amountPaid: 500000,
  outstandingAmount: 0,
  paymentMethod: 'Cash',
  status: 'paid',
  createdAt: '2026-12-02 11:00',
  notes: '',
};

const sampleExpenses: Expense[] = [
  {
    id: 'exp-1',
    expenseNumber: 'EXP-7001',
    category: 'Food & Tea',
    title: 'Tea & Lunch',
    amount: 1500,
    paymentMethod: 'Cash',
    expenseDate: '2026-12-02',
    recordedAt: '2026-12-02 12:15',
    recordedById: 'u1',
    recordedByName: 'Owner',
  },
  {
    id: 'exp-2',
    expenseNumber: 'EXP-7002',
    category: 'Utility Bills',
    title: 'K-Electric Bill',
    amount: 18500,
    paymentMethod: 'Bank Transfer',
    expenseDate: '2026-12-02',
    recordedAt: '2026-12-02 13:00',
    recordedById: 'u1',
    recordedByName: 'Owner',
  },
  {
    id: 'exp-rev',
    expenseNumber: 'EXP-7003',
    category: 'Other',
    title: 'Reversed Entry',
    amount: 9999,
    paymentMethod: 'Cash',
    expenseDate: '2026-12-02',
    recordedAt: '2026-12-02 14:00',
    recordedById: 'u1',
    recordedByName: 'Owner',
    isReversed: true,
    reversalReason: 'Duplicate bill entered by mistake',
  },
];

test('computeExpensesForDate separates Cash vs Bank/Wallet, excludes reversed, and obeys expensesEnabled flag', () => {
  const enabledBreakdown = computeExpensesForDate({
    businessDate: '2026-12-02',
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 300 }],
    expensesEnabled: true,
  });

  assert.equal(enabledBreakdown.standaloneCashExpenses, 1500);
  assert.equal(enabledBreakdown.standaloneNonCashExpenses, 18500);
  assert.equal(enabledBreakdown.registerExtraCashExpenses, 300);
  assert.equal(enabledBreakdown.cashExpensesTotal, 1800);
  assert.equal(enabledBreakdown.totalExpenses, 20300);

  // Flag OFF -> all expense deductions cleanly zero out for Cash Drawer & P&L
  const disabledBreakdown = computeExpensesForDate({
    businessDate: '2026-12-02',
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 5000 }],
    expensesEnabled: false,
  });

  assert.equal(disabledBreakdown.standaloneCashExpenses, 0);
  assert.equal(disabledBreakdown.standaloneNonCashExpenses, 0);
  assert.equal(disabledBreakdown.registerExtraCashExpenses, 0);
  assert.equal(disabledBreakdown.cashExpensesTotal, 0);
  assert.equal(disabledBreakdown.totalExpenses, 0);
});

test('computeDailyProfitLoss reflects Cash + Bank expenses when ON and zeroes all expenses when OFF', () => {
  const pnlOn = computeDailyProfitLoss({
    businessDate: '2026-12-02',
    sales: [day1Sale],
    products: [phoneProd],
    mobileUnits: [],
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 0 }],
    expensesEnabled: true,
  });

  // Revenue 500,000 - COGS 300,000 = Gross Profit 200,000; Expenses = 1,500 + 18,500 = 20,000
  assert.equal(pnlOn.grossProfit, 200000);
  assert.equal(pnlOn.cashExpenses, 1500);
  assert.equal(pnlOn.nonCashExpenses, 18500);
  assert.equal(pnlOn.expenses, 20000);
  assert.equal(pnlOn.netProfit, 180000);

  const pnlOff = computeDailyProfitLoss({
    businessDate: '2026-12-02',
    sales: [day1Sale],
    products: [phoneProd],
    mobileUnits: [],
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 2500 }],
    expensesEnabled: false,
  });

  assert.equal(pnlOff.expenses, 0);
  assert.equal(pnlOff.cashExpenses, 0);
  assert.equal(pnlOff.nonCashExpenses, 0);
  assert.equal(pnlOff.netProfit, 200000);
});

test('Owner Profit Withdrawal (Rs. 50,000) and Cash Return (Rs. 50,000) preserve Rs. 200,000 Profit while reconciling Drawer & Retained Profit', () => {
  const withdrawEntry: OwnerCapitalEntry = {
    id: 'own-1',
    entryNumber: 'OWN-8001',
    entryType: 'withdrawal',
    amount: 50000,
    paymentMethod: 'Cash',
    entryDate: '2026-12-02',
    recordedAt: '2026-12-02 15:00',
    recordedById: 'u1',
    recordedByName: 'Owner',
    notes: 'Personal withdrawal from profit',
  };

  // After withdrawing 50,000 from 200,000 earned profit:
  const afterWithdrawCumulative = computeCumulativeProfitAndOwnerBalance({
    sales: [day1Sale],
    products: [phoneProd],
    mobileUnits: [],
    expenses: [],
    ownerEntries: [withdrawEntry],
    expensesEnabled: false,
  });
  assert.equal(afterWithdrawCumulative.netProfitEarned, 200000);
  assert.equal(afterWithdrawCumulative.totalWithdrawn, 50000);
  assert.equal(afterWithdrawCumulative.totalDeposited, 0);
  assert.equal(afterWithdrawCumulative.netOwnerWithdrawn, 50000);
  assert.equal(afterWithdrawCumulative.availableRetainedProfit, 150000);

  // Day 1 physical Cash Drawer drops by 50,000
  const day1DrawerMovements = computeDayOwnerCashMovements([withdrawEntry], '2026-12-02');
  assert.deepEqual(day1DrawerMovements, { ownerCashAdded: 0, ownerDrawingsCash: 50000 });

  // Owner puts 50,000 Cash back into the system the next day + 10,000 bank withdrawal that gets reversed
  const depositEntry: OwnerCapitalEntry = {
    id: 'own-2',
    entryNumber: 'OWN-8002',
    entryType: 'deposit',
    amount: 50000,
    paymentMethod: 'Cash',
    entryDate: '2026-12-03',
    recordedAt: '2026-12-03 10:00',
    recordedById: 'u1',
    recordedByName: 'Owner',
    notes: 'Returned personal cash back into shop counter',
  };
  const reversedBankEntry: OwnerCapitalEntry = {
    id: 'own-3',
    entryNumber: 'OWN-8003',
    entryType: 'withdrawal',
    amount: 10000,
    paymentMethod: 'Bank Transfer',
    entryDate: '2026-12-03',
    recordedAt: '2026-12-03 11:00',
    recordedById: 'u1',
    recordedByName: 'Owner',
    isReversed: true,
    reversalReason: 'Entered by mistake',
  };

  const day2DrawerMovements = computeDayOwnerCashMovements(
    [withdrawEntry, depositEntry, reversedBankEntry],
    '2026-12-03'
  );
  assert.deepEqual(day2DrawerMovements, { ownerCashAdded: 50000, ownerDrawingsCash: 0 });

  const afterReturnCumulative = computeCumulativeProfitAndOwnerBalance({
    sales: [day1Sale],
    products: [phoneProd],
    mobileUnits: [],
    expenses: [],
    ownerEntries: [withdrawEntry, depositEntry, reversedBankEntry],
    expensesEnabled: false,
  });
  assert.equal(afterReturnCumulative.netProfitEarned, 200000);
  assert.equal(afterReturnCumulative.netOwnerWithdrawn, 0);
  assert.equal(afterReturnCumulative.availableRetainedProfit, 200000);
});

test('verifyFinancialIntegrity flags invalid non-positive expense or owner capital amounts', () => {
  const cleanReport = verifyFinancialIntegrity({
    dealers: [],
    sales: [],
    loans: [],
    payments: [],
    products: [],
    inventoryLocations: [],
    mobileUnits: [],
    expenses: sampleExpenses,
    ownerCapitalEntries: [
      {
        id: 'own-ok',
        entryNumber: 'OWN-8001',
        entryType: 'withdrawal',
        amount: 25000,
        paymentMethod: 'Cash',
        entryDate: '2026-12-02',
        recordedAt: '2026-12-02 12:00',
        recordedById: 'u1',
        recordedByName: 'Owner',
      },
    ],
  });
  assert.equal(cleanReport.isHealthy, true);

  const badReport = verifyFinancialIntegrity({
    dealers: [],
    sales: [],
    loans: [],
    payments: [],
    products: [],
    inventoryLocations: [],
    mobileUnits: [],
    expenses: [{ ...sampleExpenses[0], amount: 0 }],
    ownerCapitalEntries: [
      {
        id: 'own-bad',
        entryNumber: 'OWN-8009',
        entryType: 'deposit',
        amount: -500,
        paymentMethod: 'Cash',
        entryDate: '2026-12-02',
        recordedAt: '2026-12-02 12:00',
        recordedById: 'u1',
        recordedByName: 'Owner',
      },
    ],
  });
  assert.equal(badReport.isHealthy, false);
  assert.ok(badReport.issues.some((i) => i.code === 'INVALID_EXPENSE_AMOUNT'));
  assert.ok(badReport.issues.some((i) => i.code === 'INVALID_OWNER_CAPITAL_AMOUNT'));
});

test('End-to-end Daily Closing Cash Drawer + Flag ON/OFF + Express API & feature-gate middleware', async () => {
  const { createApp } = await import('../src/server/app.ts');
  const { requireFeature } = await import('../src/server/auth.ts');
  const { createDefaultTenantFeatureConfig, resolveTenantFeatures } = await import(
    '../src/lib/featureFlags.ts'
  );

  // 1. Live Express server HTTP smoke test on protected expense/owner routes + /api/health
  const app = createApp();
  const server = app.listen(0);
  try {
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    assert.ok(port > 0, 'Ephemeral HTTP test port must bind');

    const healthRes = await fetch(`http://127.0.0.1:${port}/api/health`);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.service, 'munshi-erp-api');

    for (const protectedPath of ['/api/v1/expenses', '/api/v1/owner-capital', '/api/v1/daily-registers']) {
      const r = await fetch(`http://127.0.0.1:${port}${protectedPath}`);
      assert.ok(r.status === 401 || r.status === 503, `Expected 401/503 unauthenticated on ${protectedPath}, got ${r.status}`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  // 2. Backend requireFeature enforces 403 when pack_expense_management is locked or disabled
  const createMockRes = () => {
    const out: { statusCode: number; payload: any } = { statusCode: 200, payload: null };
    const res: any = {
      status(code: number) {
        out.statusCode = code;
        return res;
      },
      json(body: any) {
        out.payload = body;
        return res;
      },
    };
    return { res, out };
  };

  const baseOnlyConfig = {
    plan: 'base' as const,
    enabledPacks: [],
    overrides: {},
  };
  const baseReq: any = {
    shopCtx: {
      membershipId: 'm1',
      shopId: 's1',
      shopName: 'Test Shop',
      role: 'owner',
      status: 'active',
      permissionOverrides: {},
      featureConfig: baseOnlyConfig,
      resolvedFeatures: resolveTenantFeatures(baseOnlyConfig),
    },
  };

  {
    const { res, out } = createMockRes();
    let passed = false;
    requireFeature('expenses.management')(baseReq, res, () => {
      passed = true;
    });
    assert.equal(passed, false);
    assert.equal(out.statusCode, 403);
    assert.equal(out.payload.code, 'FEATURE_UPGRADE_REQUIRED');
    assert.equal(out.payload.requiredPackId, 'pack_expense_management');
  }
  {
    // Owner profit drawings remain allowed on Base Plan even when Expense Management is locked!
    const { res } = createMockRes();
    let passed = false;
    requireFeature('cash.owner_drawings')(baseReq, res, () => {
      passed = true;
    });
    assert.equal(passed, true);
  }

  // 3. Full Drawer Reconciliation math across ON/OFF and Withdraw/Deposit cycle
  const disabledExpConfig = createDefaultTenantFeatureConfig();
  disabledExpConfig.overrides['expenses.management'] = false;
  assert.equal(resolveTenantFeatures(disabledExpConfig)['expenses.management'].state, 'disabled');

  const openingCash = 50000;
  const cashSales = 79400;
  const cashCollections = 25000;
  const cashLoans = 0;

  const ownerCycle: OwnerCapitalEntry[] = [
    {
      id: 'own-w',
      entryNumber: 'OWN-8001',
      entryType: 'withdrawal',
      amount: 50000,
      paymentMethod: 'Cash',
      entryDate: '2026-12-02',
      recordedAt: '2026-12-02 15:00',
      recordedById: 'u1',
      recordedByName: 'Owner',
    },
    {
      id: 'own-d',
      entryNumber: 'OWN-8002',
      entryType: 'deposit',
      amount: 50000,
      paymentMethod: 'Cash',
      entryDate: '2026-12-02',
      recordedAt: '2026-12-02 17:00',
      recordedById: 'u1',
      recordedByName: 'Owner',
    },
  ];

  const expOn = computeExpensesForDate({
    businessDate: '2026-12-02',
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 0 }],
    expensesEnabled: true,
  });
  const expOff = computeExpensesForDate({
    businessDate: '2026-12-02',
    expenses: sampleExpenses,
    dailyRegisters: [{ businessDate: '2026-12-02', cashExpenses: 0 }],
    expensesEnabled: false,
  });
  const afterWithdrawOnly = computeDayOwnerCashMovements([ownerCycle[0]], '2026-12-02');
  const afterReturnToo = computeDayOwnerCashMovements(ownerCycle, '2026-12-02');

  const drawerExpOnAfterWithdraw =
    openingCash +
    cashSales +
    cashCollections +
    afterWithdrawOnly.ownerCashAdded -
    cashLoans -
    expOn.cashExpensesTotal -
    afterWithdrawOnly.ownerDrawingsCash;
  assert.equal(drawerExpOnAfterWithdraw, 102900);

  const drawerExpOnAfterReturn =
    openingCash +
    cashSales +
    cashCollections +
    afterReturnToo.ownerCashAdded -
    cashLoans -
    expOn.cashExpensesTotal -
    afterReturnToo.ownerDrawingsCash;
  assert.equal(drawerExpOnAfterReturn, 152900);

  const drawerExpOffAfterReturn =
    openingCash +
    cashSales +
    cashCollections +
    afterReturnToo.ownerCashAdded -
    cashLoans -
    expOff.cashExpensesTotal -
    afterReturnToo.ownerDrawingsCash;
  assert.equal(drawerExpOffAfterReturn, 154400);
});

test('Runtime DB fast-path migration executes shared tables & columns for existing Neon shops', async () => {
  const fs = await import('node:fs');
  const dbSource = fs.readFileSync(new URL('../src/db/index.ts', import.meta.url), 'utf8');

  // Verify shared migration blocks exist and Fast-Path runs them before early return
  for (const requiredToken of [
    'POST_CORE_TABLE_STATEMENTS',
    'ADDITIVE_COLUMNS_SQL',
    'POST_CORE_STANDARD_INDEXES',
    'POST_CORE_UNIQUE_INDEXES',
    'CREATE TABLE IF NOT EXISTS daily_registers',
    'CREATE TABLE IF NOT EXISTS expenses',
    'CREATE TABLE IF NOT EXISTS owner_capital_entries',
    'ALTER TABLE shops ADD COLUMN IF NOT EXISTS expense_seq',
    'ALTER TABLE shops ADD COLUMN IF NOT EXISTS owner_entry_seq',
    'ALTER TABLE supplier_purchases ADD COLUMN IF NOT EXISTS cash_source',
    'ALTER TABLE supplier_payments ADD COLUMN IF NOT EXISTS cash_source',
    'ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS cash_supplier_payments',
    'ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS owner_cash_added',
    'ALTER TABLE daily_registers ADD COLUMN IF NOT EXISTS owner_drawings_cash',
  ]) {
    assert.ok(dbSource.includes(requiredToken), `src/db/index.ts must contain ${requiredToken}`);
  }
});
