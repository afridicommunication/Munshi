import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDailyProfitLoss } from '../src/lib/financialEngine.ts';
import type { MobileUnit, Product, Sale } from '../src/types/index.ts';

const baseProduct: Product = {
  id: 'prod-charger',
  sku: 'ACC-20W',
  barcode: 'ACC-20W',
  name: '20W Fast Charger',
  brandId: 'b1',
  brandName: 'Generic',
  categoryId: 'c1',
  categoryName: 'Accessories',
  description: '',
  purchaseCost: 600,
  sellingPrice: 950,
  minStockLevel: 5,
  unit: 'piece',
  trackingType: 'quantity',
  status: 'active',
  createdAt: '2026-11-01',
  updatedAt: '2026-11-01',
};

const phoneProduct: Product = {
  ...baseProduct,
  id: 'prod-ip15',
  sku: 'MOB-IP15',
  barcode: 'MOB-IP15',
  name: 'iPhone 15 Pro',
  purchaseCost: 240000,
  sellingPrice: 265000,
  trackingType: 'serialized',
};

const unit1: MobileUnit = {
  id: 'mu-1',
  imei: '351234567890123',
  productId: 'prod-ip15',
  modelName: 'iPhone 15 Pro',
  brandName: 'Apple',
  storage: '256GB',
  color: 'Natural Titanium',
  batteryHealth: 98,
  ptaStatus: 'PTA Approved',
  lotNumber: 'LOT-01',
  shelfId: 's1',
  shelfNumber: 'A1',
  purchaseCost: 235000,
  sellingPrice: 265000,
  status: 'sold',
  addedAt: '2026-11-01',
  addedBy: 'Owner',
  soldSaleId: 'sale-1',
};

test('computeDailyProfitLoss calculates serialized IMEI + quantity COGS, discounts, and expenses', () => {
  const sales: Sale[] = [
    {
      id: 'sale-1',
      invoiceNumber: 'INV-101',
      dealerId: 'd1',
      dealerName: 'Walk-in',
      employeeId: 'u1',
      employeeName: 'Owner',
      items: [
        {
          id: 'si-1',
          productId: 'prod-charger',
          productName: '20W Fast Charger',
          sku: 'ACC-20W',
          shelfId: 's1',
          shelfNumber: 'A1',
          quantity: 2,
          unitPrice: 950,
          discount: 0,
          lineTotal: 1900,
        },
        {
          id: 'si-2',
          productId: 'prod-ip15',
          productName: 'iPhone 15 Pro',
          sku: 'MOB-IP15',
          shelfId: 's1',
          shelfNumber: 'A1',
          quantity: 1,
          unitPrice: 265000,
          discount: 0,
          lineTotal: 265000,
          mobileUnitIds: ['mu-1'],
        },
      ],
      subtotal: 266900,
      discount: 1000,
      total: 265900,
      amountPaid: 265900,
      outstandingAmount: 0,
      paymentMethod: 'Cash',
      status: 'paid',
      createdAt: '2026-11-27 14:30',
      idempotencyKey: 'k1',
    },
    {
      id: 'sale-rev',
      invoiceNumber: 'INV-102',
      dealerId: 'd1',
      dealerName: 'Walk-in',
      employeeId: 'u1',
      employeeName: 'Owner',
      items: [
        {
          id: 'si-3',
          productId: 'prod-charger',
          productName: '20W Fast Charger',
          sku: 'ACC-20W',
          shelfId: 's1',
          shelfNumber: 'A1',
          quantity: 5,
          unitPrice: 950,
          discount: 0,
          lineTotal: 4750,
        },
      ],
      subtotal: 4750,
      discount: 0,
      total: 4750,
      amountPaid: 4750,
      outstandingAmount: 0,
      paymentMethod: 'Cash',
      status: 'paid',
      createdAt: '2026-11-27 16:00',
      idempotencyKey: 'k2',
      isReversed: true,
    },
  ];

  const summary = computeDailyProfitLoss({
    businessDate: '2026-11-27',
    sales,
    products: [baseProduct, phoneProduct],
    mobileUnits: [unit1],
    dailyRegisters: [{ businessDate: '2026-11-27', cashExpenses: 1200 }],
  });

  assert.equal(summary.salesCount, 1);
  assert.equal(summary.netRevenue, 265900);
  // COGS = 2 * 600 + 235000 (unit1 purchaseCost) = 236200
  assert.equal(summary.cogs, 236200);
  assert.equal(summary.grossProfit, 29700);
  assert.equal(summary.expenses, 1200);
  assert.equal(summary.netProfit, 28500);
  assert.equal(summary.isLoss, false);
});

test('computeDailyProfitLoss detects Net Loss when expenses + COGS exceed revenue', () => {
  const sales: Sale[] = [
    {
      id: 'sale-loss',
      invoiceNumber: 'INV-103',
      dealerId: 'd1',
      dealerName: 'Walk-in',
      employeeId: 'u1',
      employeeName: 'Owner',
      items: [
        {
          id: 'si-4',
          productId: 'prod-charger',
          productName: '20W Fast Charger',
          sku: 'ACC-20W',
          shelfId: 's1',
          shelfNumber: 'A1',
          quantity: 1,
          unitPrice: 500,
          discount: 0,
          lineTotal: 500,
        },
      ],
      subtotal: 500,
      discount: 0,
      total: 500,
      amountPaid: 500,
      outstandingAmount: 0,
      paymentMethod: 'Cash',
      status: 'paid',
      createdAt: '2026-11-27 18:00',
      idempotencyKey: 'k3',
    },
  ];

  const summary = computeDailyProfitLoss({
    businessDate: '2026-11-27',
    sales,
    products: [baseProduct],
    mobileUnits: [],
    overrideExpenses: 400,
  });

  // Revenue 500 - COGS 600 = Gross -100; minus Expenses 400 = Net Loss -500
  assert.equal(summary.grossProfit, -100);
  assert.equal(summary.netProfit, -500);
  assert.equal(summary.isLoss, true);
});
