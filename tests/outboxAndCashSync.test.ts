import test from 'node:test';
import assert from 'node:assert/strict';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { computeLiveDrawerCashSummary } from '../src/lib/finance/cashRegister.ts';
import {
  buildOutboxFailureToast,
  computeUniquePendingSyncCount,
  filterLegacyOnlyOfflineSales,
  getOutboxRetryDelayMs,
  nextSequentialDocNumber,
} from '../src/lib/outboxHelpers.ts';
import { supplierPurchases } from '../src/db/schema.ts';
import type { MunshiDb } from '../src/db/index.ts';
import { resolveUniqueDocumentNumber } from '../src/server/routes/commerce/shared.ts';

test('computeLiveDrawerCashSummary immediately deducts owner Cash personal withdrawal across pages', () => {
  const today = '2026-12-04';
  const baseParams = {
    businessDate: today,
    payments: [
      {
        amount: 30000,
        paymentMethod: 'Cash',
        referenceNumber: 'INV-DEPOSIT-10001',
        receivedAt: `${today} 11:00`,
      },
    ],
    dealerLoans: [],
    supplierPayments: [],
    expenses: [],
    dailyRegisters: [
      {
        businessDate: today,
        status: 'open',
        openingCash: 50000,
        cashExpenses: 0,
        expectedClosingCash: 80000,
      },
    ],
  };

  const beforeWithdrawal = computeLiveDrawerCashSummary({
    ...baseParams,
    ownerCapitalEntries: [],
  });
  assert.equal(beforeWithdrawal.drawerCash, 80000);
  assert.equal(beforeWithdrawal.ownerDrawingsCash, 0);

  const afterCashWithdrawal = computeLiveDrawerCashSummary({
    ...baseParams,
    ownerCapitalEntries: [
      {
        id: 'own-1',
        entryNumber: 'OWN-8001',
        entryType: 'withdrawal',
        amount: 15000,
        paymentMethod: 'Cash',
        entryDate: today,
        recordedAt: `${today} 12:30`,
        recordedById: 'usr-1',
        recordedByName: 'Owner',
      },
      {
        id: 'own-2',
        entryNumber: 'OWN-8002',
        entryType: 'withdrawal',
        amount: 20000,
        paymentMethod: 'Bank Transfer',
        entryDate: today,
        recordedAt: `${today} 12:45`,
        recordedById: 'usr-1',
        recordedByName: 'Owner',
      },
    ],
  });
  assert.equal(afterCashWithdrawal.drawerCash, 65000);
  assert.equal(afterCashWithdrawal.ownerDrawingsCash, 15000);
});

test('getOutboxRetryDelayMs backs off progressively for slow/flaky internet', () => {
  assert.equal(getOutboxRetryDelayMs([{ status: 'pending', retryCount: 0 }]), 800);
  assert.equal(getOutboxRetryDelayMs([{ status: 'failed', retryCount: 1 }]), 3000);
  assert.equal(getOutboxRetryDelayMs([{ status: 'failed', retryCount: 2 }]), 10000);
  assert.equal(getOutboxRetryDelayMs([{ status: 'failed', retryCount: 3 }]), 25000);
});

test('buildOutboxFailureToast names exact failed transaction and reason for user alerts', () => {
  const validationToast = buildOutboxFailureToast({
    failedOps: [
      {
        summary: 'OWN-8001 · Profit Withdrawal · Rs. 15,000',
        lastError: 'Amount exceeds available limit',
        errorCategory: 'validation',
        retryable: false,
      },
    ],
  });
  assert.equal(validationToast.type, 'error');
  assert.equal(validationToast.title, 'Rejected by Server — Not Created (400)');
  assert.ok(validationToast.description.includes('OWN-8001'));
  assert.ok(validationToast.description.includes('Amount exceeds available limit'));

  const timeoutToast = buildOutboxFailureToast({
    failedOps: [
      {
        summary: 'EXP-7001 · Shop Chai',
        lastError: 'Request timed out after 12s',
        errorCategory: 'timeout',
        retryable: true,
      },
    ],
  });
  assert.equal(timeoutToast.type, 'warning');
  assert.equal(timeoutToast.title, 'Slow Internet — Request Timed Out');
  assert.ok(timeoutToast.description.includes('EXP-7001'));
});

test('computeUniquePendingSyncCount deduplicates offline sales present in both offlineQueue and syncOutbox', () => {
  const sameKey = 'sale_off_123';
  const outbox = [
    {
      entityType: 'sale' as const,
      idempotencyKey: sameKey,
      status: 'pending' as const,
      payload: { sale: { id: 'sal-off-1' } },
    },
  ];
  const offlineQueue = [
    {
      queueId: 'sal-off-1',
      queuedAt: '2026-12-04 12:00',
      temporaryInvoiceNumber: 'OFF-101',
      saleData: {
        idempotencyKey: sameKey,
        dealerId: 'dlr-1',
        dealerName: 'Dealer A',
        items: [],
        subtotal: 1000,
        discount: 0,
        total: 1000,
        amountPaid: 1000,
        outstandingAmount: 0,
        paymentMethod: 'Cash' as const,
        status: 'paid' as const,
      },
    },
    {
      queueId: 'sal-legacy-2',
      queuedAt: '2026-12-04 12:01',
      temporaryInvoiceNumber: 'OFF-102',
      saleData: {
        idempotencyKey: 'legacy_only_key',
        dealerId: 'dlr-1',
        dealerName: 'Dealer A',
        items: [],
        subtotal: 2000,
        discount: 0,
        total: 2000,
        amountPaid: 2000,
        outstandingAmount: 0,
        paymentMethod: 'Cash' as const,
        status: 'paid' as const,
      },
    },
  ];

  assert.equal(filterLegacyOnlyOfflineSales(outbox, offlineQueue).length, 1);
  assert.equal(computeUniquePendingSyncCount(outbox, offlineQueue), 2);
  assert.equal(computeUniquePendingSyncCount(outbox, [offlineQueue[0]]), 1);
});

test('nextSequentialDocNumber skips deletion gaps and never collides with existing numbers', () => {
  // Simulate 17 rows left after PUR-3017 was deleted (PUR-3001..PUR-3016 + PUR-3018)
  const existingAfterDeletion = [
    ...Array.from({ length: 16 }, (_, idx) => `PUR-${3001 + idx}`),
    'PUR-3018',
  ];
  const nextNumber = nextSequentialDocNumber('PUR', 3000, existingAfterDeletion);
  assert.equal(nextNumber, 'PUR-3019');
  assert.equal(existingAfterDeletion.includes(nextNumber), false);
});

test('resolveUniqueDocumentNumber accepts unused candidates and reassigns colliding DB numbers', async () => {
  const dialect = new PgDialect();
  const existingByShop = new Map<string, Set<string>>([
    [
      'shop-40742d114974',
      new Set([
        ...Array.from({ length: 16 }, (_, idx) => `PUR-${3001 + idx}`),
        'PUR-3018',
        'PUR-3019',
      ]),
    ],
  ]);

  const mockTx = {
    select: () => ({
      from: () => ({
        where: (condition: SQL) => ({
          limit: async () => {
            const { params } = dialect.sqlToQuery(condition);
            const shopId = String(params[0] ?? '');
            const docNum = String(params[1] ?? '');
            const existing = existingByShop.get(shopId);
            return existing && existing.has(docNum) ? [{ val: docNum }] : [];
          },
        }),
      }),
    }),
  } as unknown as Pick<MunshiDb, 'select'>;

  // 1. Colliding client candidate (PUR-3018) with baseSeq 3019 -> skips PUR-3019 (taken) -> PUR-3020
  const collided = await resolveUniqueDocumentNumber({
    tx: mockTx,
    table: supplierPurchases,
    shopIdCol: supplierPurchases.shopId,
    numberCol: supplierPurchases.purchaseNumber,
    shopId: 'shop-40742d114974',
    prefix: 'PUR',
    baseSeq: 3019,
    candidateNumber: 'PUR-3018',
  });
  assert.deepEqual(collided, { docNumber: 'PUR-3020', nextSeq: 3020 });

  // 2. Unused client candidate (PUR-3025) is accepted and advances nextSeq to 3025
  const unusedHigher = await resolveUniqueDocumentNumber({
    tx: mockTx,
    table: supplierPurchases,
    shopIdCol: supplierPurchases.shopId,
    numberCol: supplierPurchases.purchaseNumber,
    shopId: 'shop-40742d114974',
    prefix: 'PUR',
    baseSeq: 3019,
    candidateNumber: 'PUR-3025',
  });
  assert.deepEqual(unusedHigher, { docNumber: 'PUR-3025', nextSeq: 3025 });

  // 3. Unused gap candidate (PUR-3017) is accepted without rewinding shop baseSeq (stays >= 3020)
  const unusedGap = await resolveUniqueDocumentNumber({
    tx: mockTx,
    table: supplierPurchases,
    shopIdCol: supplierPurchases.shopId,
    numberCol: supplierPurchases.purchaseNumber,
    shopId: 'shop-40742d114974',
    prefix: 'PUR',
    baseSeq: 3019,
    candidateNumber: 'PUR-3017',
  });
  assert.deepEqual(unusedGap, { docNumber: 'PUR-3017', nextSeq: 3020 });
});
