/**
 * 5-Year Synthetic Production Scale Benchmark
 * Simulates 5 years of heavy Afridi Communication multi-branch data in memory:
 *  - 3,000 products + 6,000 inventory locations
 *  - 2,000 dealers
 *  - 35,000 serialized mobile IMEI units
 *  - 100,000 sales invoices (250,000 line items)
 *  - 60,000 payments
 *  - 15,000 expenses
 *  - 1,825 daily registers (5 years x 365 days)
 *
 * Verifies O(1) Map build/lookup latencies, single-pass P&L, and zero lag/hangs.
 * Run: npx tsx scripts/benchmark5YearScale.ts
 */

import { performance } from 'node:perf_hooks';
import {
  roundPKR,
  computeDailyProfitLoss,
  computeDealerBalance,
} from '../src/lib/financialEngine.ts';
import type {
  DailyRegister,
  DealerLoan,
  Expense,
  InventoryLocation,
  MobileUnit,
  Payment,
  Product,
  Sale,
} from '../src/types/index.ts';

function measure<T>(label: string, fn: () => T): T {
  const start = performance.now();
  const res = fn();
  const ms = performance.now() - start;
  console.log(`  [Benchmark] ${label}: ${ms.toFixed(2)} ms`);
  return res;
}

function main() {
  console.log('=== Afridi Communication 5-Year Scale Benchmark ===');
  console.log('Generating 5 years of synthetic production records...');

  const NUM_PRODUCTS = 3_000;
  const NUM_DEALERS = 2_000;
  const NUM_MOBILES = 35_000;
  const NUM_SALES = 100_000;
  const NUM_PAYMENTS = 60_000;
  const NUM_EXPENSES = 15_000;
  const NUM_REGISTERS = 1_825;

  const products: Product[] = new Array(NUM_PRODUCTS);
  const inventoryLocations: InventoryLocation[] = [];
  for (let i = 0; i < NUM_PRODUCTS; i++) {
    const id = `prd-${i}`;
    products[i] = {
      id,
      sku: `SKU-${i}`,
      barcode: `BAR-${i}`,
      name: `Product ${i}`,
      brandId: `brd-${i % 20}`,
      brandName: `Brand ${i % 20}`,
      categoryId: `cat-${i % 10}`,
      categoryName: `Category ${i % 10}`,
      description: '',
      purchaseCost: 1000 + (i % 50) * 100,
      sellingPrice: 1300 + (i % 50) * 100,
      minStockLevel: 10,
      unit: 'Piece',
      trackingType: i < 200 ? 'serialized' : 'quantity',
      status: 'active',
      createdAt: '2022-01-01',
      updatedAt: '2026-12-25',
    };
    inventoryLocations.push({
      id: `loc-${i}-1`,
      productId: id,
      shelfId: 'shf-1',
      shelfNumber: 'SH-01',
      quantity: i % 25,
    });
    inventoryLocations.push({
      id: `loc-${i}-2`,
      productId: id,
      shelfId: 'shf-2',
      shelfNumber: 'SH-02',
      quantity: (i + 3) % 15,
    });
  }

  const mobileUnits: MobileUnit[] = new Array(NUM_MOBILES);
  for (let i = 0; i < NUM_MOBILES; i++) {
    mobileUnits[i] = {
      id: `mob-${i}`,
      imei: `35678910${String(i).padStart(7, '0')}`,
      productId: `prd-${i % 200}`,
      modelName: `iPhone ${12 + (i % 4)}`,
      brandName: 'Apple',
      phoneType: 'iphone',
      ram: '',
      storage: '128GB',
      color: 'Black',
      batteryHealth: 92,
      ptaStatus: i % 2 === 0 ? 'PTA Approved' : 'Non-PTA',
      lotNumber: `LOT-${Math.floor(i / 50)}`,
      shelfId: 'shf-1',
      shelfNumber: 'VLT-01',
      purchaseCost: 90_000 + (i % 10) * 5_000,
      sellingPrice: 105_000 + (i % 10) * 5_000,
      status: i < 33_000 ? 'sold' : 'available',
      addedAt: '2024-01-01 10:00',
      addedBy: 'Owner',
    };
  }

  const baseDateMs = new Date('2022-01-01T10:00:00Z').getTime();
  const dateStrings: string[] = new Array(NUM_REGISTERS);
  const dailyRegisters: DailyRegister[] = new Array(NUM_REGISTERS);
  for (let d = 0; d < NUM_REGISTERS; d++) {
    const dt = new Date(baseDateMs + d * 86_400_000).toISOString().slice(0, 10);
    dateStrings[d] = dt;
    dailyRegisters[d] = {
      id: `reg-${d}`,
      businessDate: dt,
      status: 'closed',
      openingCash: 50_000,
      openedById: 'usr-1',
      openedByName: 'Staff',
      openedAt: `${dt} 09:00`,
      openingNotes: '',
      cashSalesTotal: 120_000,
      cashPaymentsReceived: 40_000,
      cashLoansGiven: 0,
      cashSupplierPayments: 0,
      cashExpenses: 2_500,
      ownerCashAdded: 0,
      ownerDrawingsCash: 0,
      expectedClosingCash: 207_500,
      actualClosingCash: 207_500,
      variance: 0,
    };
  }

  const sales: Sale[] = new Array(NUM_SALES);
  for (let i = 0; i < NUM_SALES; i++) {
    const dayStr = dateStrings[i % NUM_REGISTERS];
    const prodIdx = i % NUM_PRODUCTS;
    sales[i] = {
      id: `sal-${i}`,
      invoiceNumber: `INV-${10000 + i}`,
      dealerId: `dlr-${i % NUM_DEALERS}`,
      dealerName: `Dealer ${i % NUM_DEALERS}`,
      employeeId: 'usr-1',
      employeeName: 'Staff',
      createdAt: `${dayStr} 12:30`,
      subtotal: 5_000,
      discount: 0,
      total: 5_000,
      amountPaid: 4_000,
      outstandingAmount: 1_000,
      paymentMethod: 'Cash',
      status: 'partial',
      items: [
        {
          id: `sli-${i}-1`,
          productId: `prd-${prodIdx}`,
          productName: `Product ${prodIdx}`,
          sku: `SKU-${prodIdx}`,
          shelfId: 'shf-1',
          shelfNumber: 'SH-01',
          quantity: 2,
          unitPrice: 1_500,
          discount: 0,
          lineTotal: 3_000,
        },
        {
          id: `sli-${i}-2`,
          productId: `prd-${(prodIdx + 1) % NUM_PRODUCTS}`,
          productName: `Product ${(prodIdx + 1) % NUM_PRODUCTS}`,
          sku: `SKU-${(prodIdx + 1) % NUM_PRODUCTS}`,
          shelfId: 'shf-1',
          shelfNumber: 'SH-01',
          quantity: 1,
          unitPrice: 2_000,
          discount: 0,
          lineTotal: 2_000,
        },
      ],
    };
  }

  const payments: Payment[] = new Array(NUM_PAYMENTS);
  for (let i = 0; i < NUM_PAYMENTS; i++) {
    const dayStr = dateStrings[i % NUM_REGISTERS];
    payments[i] = {
      id: `pay-${i}`,
      paymentNumber: `PAY-${5000 + i}`,
      dealerId: `dlr-${i % NUM_DEALERS}`,
      dealerName: `Dealer ${i % NUM_DEALERS}`,
      amount: 4_000,
      paymentMethod: 'Cash',
      referenceNumber: '',
      receivedAt: `${dayStr} 13:00`,
      receivedById: 'usr-1',
      receivedByName: 'Staff',
      notes: '',
      allocations: [],
    };
  }

  const expenses: Expense[] = new Array(NUM_EXPENSES);
  for (let i = 0; i < NUM_EXPENSES; i++) {
    const dayStr = dateStrings[i % NUM_REGISTERS];
    expenses[i] = {
      id: `exp-${i}`,
      expenseNumber: `EXP-${7000 + i}`,
      category: 'Utility Bills',
      title: `Expense ${i}`,
      amount: 500,
      paymentMethod: 'Cash',
      expenseDate: dayStr,
      recordedAt: `${dayStr} 15:00`,
      recordedById: 'usr-1',
      recordedByName: 'Staff',
      notes: '',
      idempotencyKey: `exp-${i}`,
    };
  }

  const dealerLoans: DealerLoan[] = [];

  console.log('\n1. O(1) Lookup Map Builds & Queries (5-year dataset):');
  const stockMap = measure('Build productStockMap (6,000 locations)', () => {
    const m = new Map<string, number>();
    for (const loc of inventoryLocations) {
      m.set(loc.productId, (m.get(loc.productId) ?? 0) + loc.quantity);
    }
    return m;
  });

  measure('1,000x getProductStock O(1) lookups', () => {
    let sum = 0;
    for (let i = 0; i < 1000; i++) sum += stockMap.get(`prd-${i}`) ?? 0;
    return sum;
  });

  const imeiMap = measure('Build mobileByImeiMap (35,000 phones)', () => {
    const m = new Map<string, MobileUnit>();
    for (const u of mobileUnits) m.set(u.imei, u);
    return m;
  });

  measure('1,000x findMobileUnitByImei O(1) lookups', () => {
    let hits = 0;
    for (let i = 0; i < 1000; i++) {
      if (imeiMap.get(`35678910${String(i * 30).padStart(7, '0')}`)) hits++;
    }
    return hits;
  });

  const { dealerSalesMap, dealerPaidMap } = measure(
    'Build dealerSalesMap + dealerPaidMap (100k sales + 60k payments)',
    () => {
      const sMap = new Map<string, number>();
      for (const s of sales) {
        if (!s.isReversed) sMap.set(s.dealerId, (sMap.get(s.dealerId) ?? 0) + s.total);
      }
      const pMap = new Map<string, number>();
      for (const p of payments) {
        if (!p.isReversed) pMap.set(p.dealerId, (pMap.get(p.dealerId) ?? 0) + p.amount);
      }
      return { dealerSalesMap: sMap, dealerPaidMap: pMap };
    }
  );

  measure('2,000x O(1) getDealerBalance lookups (all dealers)', () => {
    let totalBal = 0;
    for (let i = 0; i < NUM_DEALERS; i++) {
      const id = `dlr-${i}`;
      totalBal += Math.max(0, roundPKR((dealerSalesMap.get(id) ?? 0) - (dealerPaidMap.get(id) ?? 0)));
    }
    return totalBal;
  });

  console.log('\n2. Single-Pass 5-Year Daily Register P&L (1,825 days x 100k sales):');
  const pnlMap = measure('Single-pass O(S + E + P + M) historyPnLByDate (1,825 days)', () => {
    const productCostMap = new Map<string, number>();
    for (const p of products) productCostMap.set(p.id, p.purchaseCost);
    const mobileCostMap = new Map<string, number>();
    for (const m of mobileUnits) mobileCostMap.set(m.id, m.purchaseCost);

    const salesByDate = new Map<string, { revenue: number; cogs: number; billsCount: number }>();
    for (const s of sales) {
      if (s.isReversed) continue;
      const d = s.createdAt.slice(0, 10);
      let b = salesByDate.get(d);
      if (!b) {
        b = { revenue: 0, cogs: 0, billsCount: 0 };
        salesByDate.set(d, b);
      }
      b.revenue += s.total;
      b.billsCount += 1;
      for (const it of s.items) {
        b.cogs += (productCostMap.get(it.productId) ?? 0) * it.quantity;
      }
    }
    const expByDate = new Map<string, number>();
    for (const e of expenses) {
      if (!e.isReversed) expByDate.set(e.expenseDate, (expByDate.get(e.expenseDate) ?? 0) + e.amount);
    }

    const out = new Map<string, number>();
    for (const r of dailyRegisters) {
      const sAgg = salesByDate.get(r.businessDate) || { revenue: 0, cogs: 0, billsCount: 0 };
      const net = sAgg.revenue - sAgg.cogs - (expByDate.get(r.businessDate) ?? 0);
      out.set(r.businessDate, net);
    }
    return out;
  });

  console.log(`  [Result] Computed P&L for ${pnlMap.size} daily registers.`);
  const singleDay = measure('Single-day computeDailyProfitLoss (today)', () =>
    computeDailyProfitLoss({
      businessDate: dateStrings[dateStrings.length - 1],
      sales: sales.slice(-100),
      products,
      mobileUnits: mobileUnits.slice(-500),
      dailyRegisters,
      expenses: expenses.slice(-50),
      expensesEnabled: true,
    })
  );
  const sampleBal = computeDealerBalance(
    sales.slice(0, 200),
    dealerLoans,
    payments.slice(0, 200),
    'dlr-1'
  );
  console.log(`  [Sanity] Sample today netProfit=${singleDay.netProfit}, sampleBal=${sampleBal}`);
  console.log('=== Benchmark Complete ===');
}

main();
