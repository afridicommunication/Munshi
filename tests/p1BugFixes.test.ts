import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPaymentReversalToSales } from '../src/lib/finance/ledgers.ts';
import { canUserReverseOrDeleteTransactions } from '../src/lib/hardening.ts';
import { canReverseTransactions } from '../src/server/auth.ts';
import { reconcileTruncatedPaymentFields } from '../src/server/routes/commerce/shared.ts';
import { reversalAndDeleteRouter } from '../src/server/routes/commerce/reversalAndDeleteRoutes.ts';
import { hardDeleteAdminRouter } from '../src/server/routes/inventory-admin/hardDeleteRoutes.ts';
import { shopAdminRouter } from '../src/server/routes/inventory-admin/shopAdminRoutes.ts';
import type { Sale } from '../src/types/index.ts';

function makeSale(partial: Partial<Sale> & Pick<Sale, 'id' | 'invoiceNumber' | 'total' | 'amountPaid' | 'outstandingAmount' | 'status'>): Sale {
  return {
    dealerId: 'dlr-1',
    dealerName: 'Lahore Mobile Zone',
    employeeId: 'usr-1',
    employeeName: 'Owner',
    createdAt: '2026-12-04 12:00',
    items: [],
    subtotal: partial.total,
    discount: 0,
    paymentMethod: 'Cash',
    ...partial,
  };
}

test('P1-8: applyPaymentReversalToSales restores linked invoice amountPaid, outstandingAmount, and status', () => {
  const initialSales: Sale[] = [
    makeSale({
      id: 'sal-1',
      invoiceNumber: 'INV-1001',
      total: 100000,
      amountPaid: 100000,
      outstandingAmount: 0,
      status: 'paid',
    }),
    makeSale({
      id: 'sal-2',
      invoiceNumber: 'INV-1002',
      total: 50000,
      amountPaid: 20000,
      outstandingAmount: 30000,
      status: 'partial',
    }),
    makeSale({
      id: 'sal-rev',
      invoiceNumber: 'INV-1003',
      total: 40000,
      amountPaid: 40000,
      outstandingAmount: 0,
      status: 'paid',
      isReversed: true,
    }),
  ];

  const updated = applyPaymentReversalToSales(initialSales, [
    { saleId: 'sal-1', amount: 40000 },
    { saleId: 'sal-2', amount: 20000 },
    { saleId: 'sal-rev', amount: 40000 },
  ]);

  assert.equal(updated[0].amountPaid, 60000);
  assert.equal(updated[0].outstandingAmount, 40000);
  assert.equal(updated[0].status, 'partial');

  assert.equal(updated[1].amountPaid, 0);
  assert.equal(updated[1].outstandingAmount, 50000);
  assert.equal(updated[1].status, 'outstanding');

  // Reversed invoice remains untouched
  assert.equal(updated[2].amountPaid, 40000);
  assert.equal(updated[2].status, 'paid');
});

test('P1-8: server canReverseTransactions allows manager by default and respects explicit override', () => {
  const baseCtx = {
    shopId: 'shp-1',
    shopName: 'Test Shop',
    membershipId: 'mbr-1',
    status: 'active' as const,
    featureConfig: { plan: 'base' as const, enabledPacks: [], overrides: {} },
    resolvedFeatures: {} as never,
    currency: 'PKR' as const,
  };

  assert.equal(
    canReverseTransactions({ ...baseCtx, role: 'manager', permissionOverrides: {} }),
    true
  );
  assert.equal(
    canReverseTransactions({
      ...baseCtx,
      role: 'manager',
      permissionOverrides: { canDeleteOrReverse: false },
    }),
    false
  );
  assert.equal(
    canReverseTransactions({
      ...baseCtx,
      role: 'sales_worker',
      permissionOverrides: { canDeleteOrReverse: true },
    }),
    false
  );
  assert.equal(
    canReverseTransactions({ ...baseCtx, role: 'sales_worker', permissionOverrides: {} }),
    false
  );
});

test('P1-10 & P1-11: delete routes attach requireFeature middleware and shadowed /reports/summary is removed', () => {
  const getDeleteLayers = (router: typeof reversalAndDeleteRouter) =>
    (router.stack as unknown as Array<{ route?: { path: string; methods: Record<string, boolean>; stack: unknown[] } }>)
      .filter((layer) => layer.route?.methods?.delete)
      .map((layer) => ({
        path: layer.route!.path,
        middlewareCount: layer.route!.stack.length,
      }));

  const reversalDeletes = getDeleteLayers(reversalAndDeleteRouter);
  assert.equal(reversalDeletes.length, 7);
  for (const r of reversalDeletes) {
    assert.ok(r.middlewareCount >= 2, `Expected requireFeature middleware on DELETE ${r.path}`);
  }

  const hardDeletes = getDeleteLayers(hardDeleteAdminRouter);
  assert.equal(hardDeletes.length, 7);
  for (const r of hardDeletes) {
    assert.ok(r.middlewareCount >= 2, `Expected requireFeature middleware on DELETE ${r.path}`);
  }

  const hasShadowedSummary = (
    shopAdminRouter.stack as unknown as Array<{ route?: { path: string; methods: Record<string, boolean> } }>
  ).some((layer) => layer.route?.path === '/reports/summary' && layer.route?.methods?.get);
  assert.equal(hasShadowedSummary, false);
});

test('Residual Polish: canUserReverseOrDeleteTransactions and reconcileTruncatedPaymentFields stay consistent', () => {
  assert.equal(canUserReverseOrDeleteTransactions({ role: 'owner' }), true);
  assert.equal(canUserReverseOrDeleteTransactions({ role: 'manager', permissionOverrides: {} }), true);
  assert.equal(
    canUserReverseOrDeleteTransactions({
      role: 'manager',
      permissionOverrides: { canDeleteOrReverse: false },
    }),
    false
  );
  assert.equal(
    canUserReverseOrDeleteTransactions({
      role: 'sales_worker',
      permissionOverrides: { canDeleteOrReverse: true },
    }),
    false
  );

  const shrunk = reconcileTruncatedPaymentFields(
    'Split',
    [
      { paymentMethod: 'Cash', amount: 15000 },
      { paymentMethod: 'Easypaisa', amount: 25000 },
    ],
    '',
    25000
  );
  assert.equal(shrunk.paymentMethod, 'Easypaisa');
  assert.equal(shrunk.paymentBreakdown, null);
});
