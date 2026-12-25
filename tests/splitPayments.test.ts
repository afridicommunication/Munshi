import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  adjustPaymentBreakdownToAppliedAmount,
  computeDayCashBreakdown,
  computeDealerBalance,
  computeDealerLedger,
  computeExpectedClosingCash,
  computeSupplierPayableLedger,
  formatPaymentBreakdownDetail,
  formatPaymentBreakdownShort,
  getCashPortionFromPayment,
  matchesPaymentMethodFilter,
  resolveEffectivePaymentSelection,
} from '../src/lib/financialEngine.ts';
import { resolvePosCheckoutMode } from '../src/lib/hardening.ts';
import type {
  Dealer,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../src/types/index.ts';

const sampleDealer: Dealer = {
  id: 'dlr-1',
  businessName: 'Al-Madina Mobile Center',
  contactPerson: 'Bilal',
  phone: '03001234567',
  whatsapp: '03001234567',
  address: 'Hall Road',
  city: 'Lahore',
  creditLimit: 500000,
  accountType: 'both',
  notes: '',
  status: 'active',
  createdAt: '2026-12-01',
};

test('Full split sale (Rs. 60,000 = 20k Cash + 40k Bank) splits daily cash & bank totals and shows in ledger', () => {
  const splitParts = [
    { paymentMethod: 'Cash' as const, amount: 20000 },
    { paymentMethod: 'Bank Transfer' as const, amount: 40000, referenceNumber: 'MEEZAN-8891' },
  ];

  const sale: Sale = {
    id: 'sal-1',
    invoiceNumber: 'INV-10001',
    dealerId: sampleDealer.id,
    dealerName: sampleDealer.businessName,
    employeeId: 'u1',
    employeeName: 'Owner',
    createdAt: '2026-12-02 14:15:00',
    items: [
      {
        id: 'si-1',
        productId: 'p1',
        productName: 'Samsung A55',
        sku: 'SAM-A55',
        shelfId: 's1',
        shelfNumber: 'A1',
        quantity: 1,
        unitCount: 1,
        unitPrice: 60000,
        discount: 0,
        lineTotal: 60000,
      },
    ],
    subtotal: 60000,
    discount: 0,
    total: 60000,
    amountPaid: 60000,
    outstandingAmount: 0,
    paymentMethod: 'Split',
    paymentBreakdown: splitParts,
    status: 'paid',
  };

  const upfrontPayment: Payment = {
    id: 'pay-1',
    paymentNumber: 'PAY-5001',
    dealerId: sampleDealer.id,
    dealerName: sampleDealer.businessName,
    amount: 60000,
    paymentMethod: 'Split',
    paymentBreakdown: splitParts,
    referenceNumber: 'INV-DEPOSIT-INV-10001',
    receivedById: 'u1',
    receivedByName: 'Owner',
    receivedAt: '2026-12-02 14:15:00',
    notes: 'Upfront payment for INV-10001',
    allocations: [{ saleId: sale.id, invoiceNumber: sale.invoiceNumber, amount: 60000 }],
  };

  const breakdown = computeDayCashBreakdown({
    businessDate: '2026-12-02',
    payments: [upfrontPayment],
    dealerLoans: [],
  });

  assert.equal(breakdown.cashSalesTotal, 20000);
  assert.equal(breakdown.cashPaymentsReceived, 0);
  assert.equal(breakdown.digitalAndBankTotal, 40000);
  assert.equal(breakdown.methodBreakdown.bankTransfer, 40000);
  assert.equal(breakdown.totalCashInflow, 20000);

  const expectedDrawer = computeExpectedClosingCash({
    openingCash: 10000,
    cashSalesTotal: breakdown.cashSalesTotal,
    cashPaymentsReceived: breakdown.cashPaymentsReceived,
    cashLoansGiven: 0,
    cashSupplierPayments: 0,
    cashExpenses: 0,
  });
  assert.equal(expectedDrawer, 30000);

  const ledger = computeDealerLedger([sale], [], [upfrontPayment], sampleDealer.id);

  const saleRow = ledger.find((e) => e.type === 'sale');
  const payRow = ledger.find((e) => e.type === 'payment');
  assert.ok(saleRow?.description.includes('Cash: Rs. 20,000'));
  assert.ok(saleRow?.description.includes('Bank Transfer: Rs. 40,000'));
  assert.ok(payRow?.description.includes('Cash: Rs. 20,000'));
  assert.ok(payRow?.description.includes('MEEZAN-8891'));
  assert.equal(
    computeDealerBalance([sale], [], [upfrontPayment], sampleDealer.id),
    0
  );
});

test('Partial split + Baqi (60k total = 20k Cash + 25k Easypaisa => 15k Baqi) preserves F10 and receivables', () => {
  const checkout = resolvePosCheckoutMode({
    paymentMethod: 'Split',
    initialCashPaid: 45000,
    finalTotal: 60000,
    creditEnabled: true,
  });

  assert.equal(checkout.appliedCash, 45000);
  assert.equal(checkout.balanceDue, 15000);
  assert.equal(checkout.saleStatus, 'partial');
  assert.equal(checkout.effectivePaymentMethod, 'Split');
  assert.equal(checkout.preserveTenderOnF10, true);
  assert.equal(checkout.isPartialCashSale, true);

  const day = computeDayCashBreakdown({
    businessDate: '2026-12-02',
    payments: [
      {
        amount: 45000,
        paymentMethod: 'Split',
        paymentBreakdown: [
          { paymentMethod: 'Cash', amount: 20000 },
          { paymentMethod: 'Easypaisa', amount: 25000, referenceNumber: 'EP-991' },
        ],
        referenceNumber: 'INV-DEPOSIT-INV-10002',
        receivedAt: '2026-12-02 16:00:00',
      },
    ],
    dealerLoans: [],
  });

  assert.equal(day.cashSalesTotal, 20000);
  assert.equal(day.digitalAndBankTotal, 25000);
  assert.equal(day.methodBreakdown.easyPaisa, 25000);
});

test('Over-tendered split cash deducts returned change from Cash first', () => {
  const adjusted = adjustPaymentBreakdownToAppliedAmount(
    [
      { paymentMethod: 'Cash', amount: 25000 },
      { paymentMethod: 'Bank Transfer', amount: 40000, referenceNumber: 'TRX-1' },
    ],
    60000
  );

  assert.deepEqual(adjusted, [
    { paymentMethod: 'Cash', amount: 20000 },
    { paymentMethod: 'Bank Transfer', amount: 40000, referenceNumber: 'TRX-1' },
  ]);
});

test('Pure online multi-mode split touches 0 drawer cash and routes to exact digital totals', () => {
  const parts = [
    { paymentMethod: 'Bank Transfer' as const, amount: 30000, referenceNumber: 'HBL-1' },
    { paymentMethod: 'JazzCash' as const, amount: 30000, referenceNumber: 'JC-2' },
  ];

  assert.equal(getCashPortionFromPayment('Split', 60000, parts), 0);

  const day = computeDayCashBreakdown({
    businessDate: '2026-12-02',
    payments: [
      {
        amount: 60000,
        paymentMethod: 'Split',
        paymentBreakdown: parts,
        referenceNumber: 'HBL-1, JC-2',
        receivedAt: '2026-12-02 11:00:00',
      },
    ],
    dealerLoans: [],
  });

  assert.equal(day.cashSalesTotal, 0);
  assert.equal(day.cashPaymentsReceived, 0);
  assert.equal(day.digitalAndBankTotal, 60000);
  assert.equal(day.methodBreakdown.bankTransfer, 30000);
  assert.equal(day.methodBreakdown.jazzCash, 30000);
});

test('Single non-zero line in Split collapses cleanly to its single paymentMethod', () => {
  const collapsed = resolveEffectivePaymentSelection('Split', [
    { paymentMethod: 'Cash', amount: 0 },
    { paymentMethod: 'JazzCash', amount: 25000, referenceNumber: 'JC-55' },
  ]);

  assert.equal(collapsed.paymentMethod, 'JazzCash');
  assert.equal(collapsed.paymentBreakdown, undefined);
  assert.equal(collapsed.referenceNumber, 'JC-55');
});

test('Supplier split payments deduct only Cash drawer portion when drawer-funded and update payable ledger', () => {
  const pur: SupplierPurchase = {
    id: 'pur-1',
    purchaseNumber: 'PUR-3001',
    dealerId: sampleDealer.id,
    dealerName: sampleDealer.businessName,
    totalAmount: 100000,
    amountPaid: 60000,
    balanceOwed: 40000,
    status: 'partial',
    paymentMethod: 'Split',
    paymentBreakdown: [
      { paymentMethod: 'Cash', amount: 20000 },
      { paymentMethod: 'JazzCash', amount: 40000, referenceNumber: 'JC-777' },
    ],
    cashSource: 'drawer',
    referenceNumber: 'JC-777',
    notes: '',
    recordedById: 'u1',
    recordedByName: 'Owner',
    purchasedAt: '2026-12-02 10:00:00',
  };

  const spayDrawer: SupplierPayment = {
    id: 'spay-1',
    paymentNumber: 'SPAY-6001',
    dealerId: sampleDealer.id,
    dealerName: sampleDealer.businessName,
    amount: 60000,
    paymentMethod: 'Split',
    paymentBreakdown: pur.paymentBreakdown,
    cashSource: 'drawer',
    referenceNumber: 'JC-777',
    paidById: 'u1',
    paidByName: 'Owner',
    paidAt: '2026-12-02 10:00:00',
    notes: '',
    purchaseId: pur.id,
    allocations: [{ purchaseId: pur.id, purchaseNumber: pur.purchaseNumber, amount: 60000 }],
  };

  const spayExternalReversedExcluded: SupplierPayment = {
    ...spayDrawer,
    id: 'spay-2',
    paymentNumber: 'SPAY-6002',
    cashSource: 'external',
    amount: 30000,
    paymentBreakdown: [
      { paymentMethod: 'Cash', amount: 10000 },
      { paymentMethod: 'Easypaisa', amount: 20000 },
    ],
    isReversed: true,
  };

  const spayExternal: SupplierPayment = {
    ...spayExternalReversedExcluded,
    id: 'spay-3',
    paymentNumber: 'SPAY-6003',
    isReversed: false,
  };

  const breakdown = computeDayCashBreakdown({
    businessDate: '2026-12-02',
    payments: [],
    dealerLoans: [],
    supplierPayments: [spayDrawer, spayExternalReversedExcluded, spayExternal],
  });

  assert.equal(breakdown.cashSupplierPayments, 20000);
  assert.equal(breakdown.externalCashSupplierPayments, 10000);
  assert.equal(breakdown.digitalSupplierPayments, 60000);

  const payableLedger = computeSupplierPayableLedger(
    [pur],
    [spayDrawer],
    sampleDealer.id
  );

  const row = payableLedger.find((r) => r.type === 'supplier_payment');
  assert.ok(row?.description.includes('Cash: Rs. 20,000'));
  assert.ok(row?.description.includes('JazzCash: Rs. 40,000'));
  assert.equal(row?.runningBalance, 40000);
});

test('Formatting and payment method filter helpers handle Split records consistently', () => {
  const breakdown = [
    { paymentMethod: 'Cash' as const, amount: 20000 },
    { paymentMethod: 'Bank Transfer' as const, amount: 40000, referenceNumber: 'UBL-9' },
  ];

  assert.equal(formatPaymentBreakdownShort('Split', breakdown), 'Cash + Bank Transfer');
  assert.equal(
    formatPaymentBreakdownDetail('Split', breakdown),
    'Cash: Rs. 20,000 + Bank Transfer: Rs. 40,000 (Ref: UBL-9)'
  );
  assert.equal(matchesPaymentMethodFilter('Split', 'Split', breakdown), true);
  assert.equal(matchesPaymentMethodFilter('Cash', 'Split', breakdown), true);
  assert.equal(matchesPaymentMethodFilter('Bank Transfer', 'Split', breakdown), true);
  assert.equal(matchesPaymentMethodFilter('JazzCash', 'Split', breakdown), false);
});

test('Schema, fast-path DB migration, and API routes persist paymentBreakdown across all 4 tables', () => {
  const schemaSrc = fs.readFileSync(path.resolve('src/db/schema.ts'), 'utf8');
  const dbIndexSrc = fs.readFileSync(path.resolve('src/db/index.ts'), 'utf8');
  const sharedRoutesSrc = fs.readFileSync(
    path.resolve('src/server/routes/commerce/shared.ts'),
    'utf8'
  );
  const salesPaymentsRoutesSrc = fs.readFileSync(
    path.resolve('src/server/routes/commerce/salesPaymentsRoutes.ts'),
    'utf8'
  );

  assert.equal((schemaSrc.match(/paymentBreakdown: jsonb\('payment_breakdown'\)/g) || []).length, 4);
  for (const tbl of ['sales', 'payments', 'supplier_purchases', 'supplier_payments']) {
    assert.ok(
      dbIndexSrc.includes(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS payment_breakdown jsonb;`),
      `Missing additive migration for ${tbl}`
    );
  }
  assert.ok(sharedRoutesSrc.includes('paymentBreakdownPartSchema'));
  assert.ok(salesPaymentsRoutesSrc.includes('adjustPaymentBreakdownToAppliedAmount'));
});
