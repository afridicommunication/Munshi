import test from 'node:test';
import assert from 'node:assert/strict';
import { extractOutboxEntityRefs, orderOutboxOpsFifo } from '../src/lib/outboxHelpers.ts';
import { getOutboxEndpoint, isRecoverableNetworkError } from '../src/lib/apiAdapter.ts';
import { adjustPaymentBreakdownToAppliedAmount, resolveEffectivePaymentSelection } from '../src/lib/finance/paymentMethods.ts';
import { createSaleSchema, createSupplierPurchaseSchema } from '../src/server/routes/commerce/shared.ts';

test('P0-2: extractOutboxEntityRefs resolves nested sale, upfrontPayment, payment, loan, and supplier_payment IDs', () => {
  const saleRefs = extractOutboxEntityRefs({
    entityType: 'sale',
    payload: {
      sale: { id: 'sal-100' },
      upfrontPayment: { id: 'pay-100' },
    },
  });
  assert.deepEqual(saleRefs, [
    { bucket: 'sale', id: 'sal-100' },
    { bucket: 'payment', id: 'pay-100' },
  ]);

  const payRefs = extractOutboxEntityRefs({
    entityType: 'payment',
    payload: { payment: { id: 'pay-200' } },
  });
  assert.deepEqual(payRefs, [{ bucket: 'payment', id: 'pay-200' }]);

  const loanRefs = extractOutboxEntityRefs({
    entityType: 'loan',
    payload: { loan: { id: 'lon-300' } },
  });
  assert.deepEqual(loanRefs, [{ bucket: 'dealer_loan', id: 'lon-300' }]);

  const supPurRefs = extractOutboxEntityRefs({
    entityType: 'supplier_purchase',
    payload: { id: 'spur-400', upfrontPaymentId: 'spay-400' },
  });
  assert.deepEqual(supPurRefs, [
    { bucket: 'supplier_payment', id: 'spay-400' },
    { bucket: 'supplier_purchase', id: 'spur-400' },
  ]);

  const flatSupPay = extractOutboxEntityRefs({
    entityType: 'supplier_payment',
    payload: { id: 'spay-500' },
  });
  assert.deepEqual(flatSupPay, [{ bucket: 'supplier_payment', id: 'spay-500' }]);
});

test('P0-2: orderOutboxOpsFifo replays prepended newest-first queue in oldest-first FIFO order', () => {
  // Enqueue order: Dealer (oldest) -> Sale -> Payment (newest, stored at index 0)
  const queueNewestFirst = [
    { opId: 'op-3', createdAt: '2026-12-04 10:02:00' },
    { opId: 'op-2', createdAt: '2026-12-04 10:01:00' },
    { opId: 'op-1', createdAt: '2026-12-04 10:00:00' },
  ];
  const fifo = orderOutboxOpsFifo(queueNewestFirst);
  assert.deepEqual(
    fifo.map((o) => o.opId),
    ['op-1', 'op-2', 'op-3']
  );

  // Also preserves oldest-first even when timestamps match
  const sameTsQueue = [
    { opId: 'op-b', createdAt: '2026-12-04 10:00:00' },
    { opId: 'op-a', createdAt: '2026-12-04 10:00:00' },
  ];
  assert.deepEqual(
    orderOutboxOpsFifo(sameTsQueue).map((o) => o.opId),
    ['op-a', 'op-b']
  );
});

test('P0-2: audit outbox route never returns undefined for non-delete actions', () => {
  assert.equal(getOutboxEndpoint('audit', 'create'), '/api/v1/sync/outbox');
  assert.equal(getOutboxEndpoint('audit', 'update'), '/api/v1/sync/outbox');
  assert.equal(getOutboxEndpoint('audit', 'delete'), '/api/v1/audit-logs/');
});

test('P0-5: isRecoverableNetworkError catches online-WiFi timeouts and 5xx outages without allowing 401/403 bypass', () => {
  assert.equal(
    isRecoverableNetworkError(
      { ok: false, error: 'Request timed out after 35 seconds. Your data stays queued locally.' },
      true
    ),
    true
  );
  assert.equal(
    isRecoverableNetworkError(
      { ok: false, error: 'Backend unreachable (offline or server down). Local offline mode remains active.' },
      true
    ),
    true
  );
  assert.equal(
    isRecoverableNetworkError({ ok: false, status: 503, error: 'Backend server error (503)' }, true),
    true
  );
  assert.equal(
    isRecoverableNetworkError({ ok: false, status: 401, error: 'Session expired' }, true),
    false
  );
  assert.equal(
    isRecoverableNetworkError({ ok: false, status: 403, error: 'Access denied' }, true),
    false
  );
});

test('P0-4: createSaleSchema and createSupplierPurchaseSchema accept client upfront payment IDs', () => {
  const parsedSale = createSaleSchema.safeParse({
    id: 'sal-client-1',
    dealerId: 'dlr-cash',
    items: [
      {
        productId: 'prd-1',
        productName: 'iPhone 15',
        shelfId: 'shf-1',
        quantity: 1,
        unitPrice: 200000,
        discount: 0,
        lineTotal: 200000,
      },
    ],
    subtotal: 200000,
    discount: 0,
    total: 200000,
    amountPaid: 200000,
    paymentMethod: 'Cash',
    upfrontPayment: {
      id: 'pay-client-1',
      paymentNumber: 'PAY-5001',
    },
  });
  assert.equal(parsedSale.success, true);
  if (parsedSale.success) {
    assert.equal(parsedSale.data.upfrontPayment?.id, 'pay-client-1');
  }

  const parsedSupPur = createSupplierPurchaseSchema.safeParse({
    id: 'spur-client-1',
    dealerId: 'dlr-sup-1',
    totalAmount: 100000,
    initialPaid: 40000,
    paymentMethod: 'Cash',
    upfrontPaymentId: 'spay-client-1',
  });
  assert.equal(parsedSupPur.success, true);
  if (parsedSupPur.success) {
    assert.equal(parsedSupPur.data.upfrontPaymentId, 'spay-client-1');
  }
});

test('P0-7: shrinking a multi-invoice split payment keeps paymentBreakdown reconciled with reduced amount', () => {
  const originalBreakdown = [
    { paymentMethod: 'Cash' as const, amount: 20000 },
    { paymentMethod: 'Bank Transfer' as const, amount: 30000 },
  ];
  // Original total 50,000; deleted invoice took 20,000 -> 30,000 remaining (Cash deducted first -> Bank Transfer 30,000)
  const adjusted = adjustPaymentBreakdownToAppliedAmount(originalBreakdown, 30000);
  const resolved = resolveEffectivePaymentSelection('Split', adjusted, '');
  assert.equal(resolved.paymentMethod, 'Bank Transfer');
  assert.equal(resolved.paymentBreakdown, undefined);

  // Remaining 35,000 -> Cash 5,000 + Bank Transfer 30,000 stays Split summing cleanly to 35,000
  const adjustedSplit = adjustPaymentBreakdownToAppliedAmount(originalBreakdown, 35000);
  const resolvedSplit = resolveEffectivePaymentSelection('Split', adjustedSplit, '');
  assert.equal(resolvedSplit.paymentMethod, 'Split');
  assert.deepEqual(resolvedSplit.paymentBreakdown, [
    { paymentMethod: 'Cash', amount: 5000 },
    { paymentMethod: 'Bank Transfer', amount: 30000 },
  ]);
});
