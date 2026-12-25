import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDayCashBreakdown,
  computeExpectedClosingCash,
  computeSuggestedCarryForward,
} from '../src/lib/financialEngine.ts';
import {
  buildNextBusinessDayTimestamp,
  getNextBusinessDate,
  isValidBusinessTimestamp,
} from '../src/lib/dateUtils.ts';
import {
  formatServerDate,
  formatServerTimestamp,
  resolveBusinessTimestamp,
} from '../src/server/auth.ts';
import type { DealerLoan, Payment, SupplierPayment } from '../src/types/index.ts';

test('Roznamcha cash breakdown deducts drawer supplier cash payments (legacy & explicit)', () => {
  const payments: Payment[] = [
    {
      id: 'pay-1',
      paymentNumber: 'PAY-5001',
      dealerId: 'dlr-cash',
      dealerName: 'Walk-In Cash',
      amount: 135700,
      paymentMethod: 'Cash',
      referenceNumber: 'INV-DEPOSIT-INV-10001',
      receivedById: 'usr-1',
      receivedByName: 'Cashier',
      receivedAt: '2026-12-01 14:15',
      notes: '',
      allocations: [],
    },
  ];
  const dealerLoans: DealerLoan[] = [];
  const supplierPayments: SupplierPayment[] = [
    {
      id: 'spay-6082',
      paymentNumber: 'SPAY-6082',
      dealerId: 'dlr-asharib',
      dealerName: 'ASHARIB',
      amount: 110000,
      paymentMethod: 'Cash',
      // Legacy record without cashSource must default to counter drawer
      referenceNumber: 'PUR-3003',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 23:25',
      notes: '',
      allocations: [],
    },
    {
      id: 'spay-ext',
      paymentNumber: 'SPAY-6083',
      dealerId: 'dlr-asharib',
      dealerName: 'ASHARIB',
      amount: 50000,
      paymentMethod: 'Cash',
      cashSource: 'external',
      referenceNumber: 'SAFE-1',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 23:30',
      notes: 'Paid from safe',
      allocations: [],
    },
    {
      id: 'spay-bank',
      paymentNumber: 'SPAY-6084',
      dealerId: 'dlr-asharib',
      dealerName: 'ASHARIB',
      amount: 25000,
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'HBL-991',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 23:35',
      notes: '',
      allocations: [],
    },
    {
      id: 'spay-rev',
      paymentNumber: 'SPAY-6085',
      dealerId: 'dlr-asharib',
      dealerName: 'ASHARIB',
      amount: 10000,
      paymentMethod: 'Cash',
      cashSource: 'drawer',
      referenceNumber: 'REV',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 23:40',
      notes: '',
      allocations: [],
      isReversed: true,
    },
  ];

  const breakdown = computeDayCashBreakdown({
    businessDate: '2026-12-01',
    payments,
    dealerLoans,
    supplierPayments,
  });

  assert.equal(breakdown.cashSalesTotal, 135700);
  assert.equal(breakdown.cashPaymentsReceived, 0);
  assert.equal(breakdown.cashSupplierPayments, 110000);
  assert.equal(breakdown.externalCashSupplierPayments, 50000);
  assert.equal(breakdown.digitalSupplierPayments, 25000);

  const expectedClosing = computeExpectedClosingCash({
    openingCash: 0,
    ...breakdown,
    cashExpenses: 18500,
  });

  // 0 + 135,700 - 110,000 - 18,500 = 7,200
  assert.equal(expectedClosing, 7200);
});

test('Carry-forward strictly uses previous closed day actualClosingCash instead of expectedClosingCash', () => {
  const registers = [
    {
      businessDate: '2026-11-30',
      status: 'closed',
      actualClosingCash: 15000,
      expectedClosingCash: 15000,
    },
    {
      businessDate: '2026-12-01',
      status: 'closed',
      actualClosingCash: 7200,
      expectedClosingCash: 135700,
    },
    {
      businessDate: '2026-12-02',
      status: 'open',
      actualClosingCash: null,
      expectedClosingCash: 7200,
    },
  ];

  assert.equal(computeSuggestedCarryForward(registers, '2026-12-02'), 7200);
  assert.equal(computeSuggestedCarryForward(registers, '2026-12-01'), 15000);

  // Explicit zero actualClosingCash must carry forward 0 (not expectedClosingCash)
  assert.equal(
    computeSuggestedCarryForward(
      [
        {
          businessDate: '2026-12-01',
          status: 'closed',
          actualClosingCash: 0,
          expectedClosingCash: 50000,
        },
      ],
      '2026-12-02'
    ),
    0
  );
});

test('Next business day routing and server PKT timezone formatting prevent midnight date drift', () => {
  assert.equal(getNextBusinessDate('2026-12-01'), '2026-12-02');
  assert.equal(getNextBusinessDate('2026-12-31'), '2027-01-01');
  assert.equal(buildNextBusinessDayTimestamp('2026-12-01'), '2026-12-02 00:01');
  assert.equal(isValidBusinessTimestamp('2026-12-02 00:01'), true);
  assert.equal(isValidBusinessTimestamp('bad-ts'), false);

  // 19:25 UTC = 00:25 Asia/Karachi (+05:00) on the next day
  const utcEvening = new Date('2026-12-01T19:25:00.000Z');
  assert.equal(formatServerDate(utcEvening), '2026-12-02');
  assert.equal(formatServerTimestamp(utcEvening), '2026-12-02 00:25');

  // Client-provided business timestamp must be preserved verbatim through API normalization
  assert.equal(resolveBusinessTimestamp('2026-12-02 00:01:45', utcEvening), '2026-12-02 00:01');
});
