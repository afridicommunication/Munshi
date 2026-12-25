import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  inventoryLocations,
  mobileUnits,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  stockAdjustments,
  stockMovements,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canReverseTransactions,
  requireFeature,
} from '../../auth.ts';
import { purgeHistoryForTokens } from '../../historyCleanup.ts';
import { roundPKR } from '../../../lib/financialEngine.ts';
import type { Sale } from '../../../types/index.ts';

export const hardDeleteAdminRouter = Router();

// ---------------------------------------------------------------------------
// Hard Delete Routes (Products, Categories, Brands, Stock Logs & Audit Logs)
// ---------------------------------------------------------------------------

hardDeleteAdminRouter.delete(
  '/products/:id',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid product ID.' });

  try {
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      const [prod] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, ctx.shopId)))
        .limit(1);
      if (!prod) {
        return { status: 404, body: { error: 'Product not found.' } };
      }

      const historyTokens: string[] = [prod.id, prod.sku, prod.name];

      const linkedSaleItems = await tx
        .select()
        .from(saleItems)
        .where(and(eq(saleItems.shopId, ctx.shopId), eq(saleItems.productId, id)));
      const affectedSaleIds = Array.from(new Set(linkedSaleItems.map((it) => it.saleId)));

      if (linkedSaleItems.length > 0) {
        await tx
          .delete(saleItems)
          .where(and(eq(saleItems.shopId, ctx.shopId), eq(saleItems.productId, id)));
      }

      for (const sId of affectedSaleIds) {
        const remaining = await tx
          .select({ id: saleItems.id, lineTotal: saleItems.lineTotal })
          .from(saleItems)
          .where(and(eq(saleItems.shopId, ctx.shopId), eq(saleItems.saleId, sId)));
        if (remaining.length === 0) {
          const [orphanSale] = await tx
            .select()
            .from(sales)
            .where(and(eq(sales.id, sId), eq(sales.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (orphanSale) {
            historyTokens.push(orphanSale.id, orphanSale.invoiceNumber);
            const allocs = await tx
              .select()
              .from(paymentAllocations)
              .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.saleId, sId)));
            const payIds = Array.from(new Set(allocs.map((a) => a.paymentId)));
            await tx
              .delete(paymentAllocations)
              .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.saleId, sId)));
            for (const pId of payIds) {
              const otherAllocs = await tx
                .select({ id: paymentAllocations.id })
                .from(paymentAllocations)
                .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.paymentId, pId)));
              if (otherAllocs.length === 0) {
                const [payRow] = await tx
                  .select()
                  .from(payments)
                  .where(and(eq(payments.id, pId), eq(payments.shopId, ctx.shopId)))
                  .for('update')
                  .limit(1);
                if (payRow) {
                  historyTokens.push(payRow.id, payRow.paymentNumber);
                  await tx
                    .delete(payments)
                    .where(and(eq(payments.id, pId), eq(payments.shopId, ctx.shopId)));
                }
              }
            }
            await tx.delete(sales).where(and(eq(sales.id, sId), eq(sales.shopId, ctx.shopId)));
          }
        } else {
          const [parentSale] = await tx
            .select()
            .from(sales)
            .where(and(eq(sales.id, sId), eq(sales.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (parentSale) {
            const nextSubtotal = roundPKR(
              remaining.reduce((sum, it) => sum + Number(it.lineTotal || 0), 0)
            );
            const nextDiscount = Math.min(
              nextSubtotal,
              Math.max(0, roundPKR(Number(parentSale.discount || 0)))
            );
            const nextTotal = Math.max(0, roundPKR(nextSubtotal - nextDiscount));
            const nextAmountPaid = Math.min(
              nextTotal,
              Math.max(0, roundPKR(Number(parentSale.amountPaid || 0)))
            );
            const nextOutstanding = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
            const nextStatus: Sale['status'] =
              nextAmountPaid >= nextTotal
                ? 'paid'
                : nextAmountPaid > 0
                  ? 'partial'
                  : 'outstanding';

            await tx
              .update(sales)
              .set({
                subtotal: nextSubtotal,
                discount: nextDiscount,
                total: nextTotal,
                amountPaid: nextAmountPaid,
                outstandingAmount: nextOutstanding,
                status: nextStatus,
              })
              .where(and(eq(sales.id, sId), eq(sales.shopId, ctx.shopId)));

            const existingAllocs = await tx
              .select()
              .from(paymentAllocations)
              .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.saleId, sId)));
            let allocRemainingCap = nextAmountPaid;
            for (const alloc of existingAllocs) {
              const allocAmt = Math.max(0, roundPKR(Number(alloc.amount || 0)));
              if (allocRemainingCap <= 0) {
                await tx
                  .delete(paymentAllocations)
                  .where(and(eq(paymentAllocations.id, alloc.id), eq(paymentAllocations.shopId, ctx.shopId)));
              } else if (allocAmt > allocRemainingCap) {
                await tx
                  .update(paymentAllocations)
                  .set({ amount: allocRemainingCap })
                  .where(and(eq(paymentAllocations.id, alloc.id), eq(paymentAllocations.shopId, ctx.shopId)));
                allocRemainingCap = 0;
              } else {
                allocRemainingCap = roundPKR(allocRemainingCap - allocAmt);
              }
            }
          }
        }
      }

      const prodMobiles = await tx
        .select({ id: mobileUnits.id, imei: mobileUnits.imei })
        .from(mobileUnits)
        .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.productId, id)));
      for (const m of prodMobiles) {
        historyTokens.push(m.id, m.imei);
      }
      if (prodMobiles.length > 0) {
        await tx
          .delete(mobileUnits)
          .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.productId, id)));
      }

      await tx
        .delete(stockMovements)
        .where(and(eq(stockMovements.shopId, ctx.shopId), eq(stockMovements.productId, id)));
      await tx
        .delete(stockAdjustments)
        .where(and(eq(stockAdjustments.shopId, ctx.shopId), eq(stockAdjustments.productId, id)));
      await tx
        .delete(inventoryLocations)
        .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.productId, id)));
      await tx.delete(products).where(and(eq(products.id, id), eq(products.shopId, ctx.shopId)));

      await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);

      return { status: 200, body: { success: true } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Delete product failed:', err);
    return res.status(500).json({ error: 'Unable to delete product.' });
  }
});

hardDeleteAdminRouter.delete(
  '/categories/:id',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid category ID.' });

  try {
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      const [cat] = await tx
        .select()
        .from(categories)
        .where(and(eq(categories.id, id), eq(categories.shopId, ctx.shopId)))
        .limit(1);
      if (!cat) {
        return { status: 404, body: { error: 'Category not found.' } };
      }

      await tx
        .update(products)
        .set({ categoryId: null, categoryName: '', updatedAt: new Date() })
        .where(and(eq(products.shopId, ctx.shopId), eq(products.categoryId, id)));
      await tx.delete(categories).where(and(eq(categories.id, id), eq(categories.shopId, ctx.shopId)));
      await purgeHistoryForTokens(tx, ctx.shopId, [cat.id, cat.name]);

      return { status: 200, body: { success: true } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Delete category failed:', err);
    return res.status(500).json({ error: 'Unable to delete category.' });
  }
});

hardDeleteAdminRouter.delete(
  '/brands/:id',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid brand ID.' });

  try {
    const db = getDb();
    const outcome = await db.transaction(async (tx) => {
      const [brand] = await tx
        .select()
        .from(brands)
        .where(and(eq(brands.id, id), eq(brands.shopId, ctx.shopId)))
        .limit(1);
      if (!brand) {
        return { status: 404, body: { error: 'Brand not found.' } };
      }

      await tx
        .update(products)
        .set({ brandId: null, brandName: '', updatedAt: new Date() })
        .where(and(eq(products.shopId, ctx.shopId), eq(products.brandId, id)));
      await tx.delete(brands).where(and(eq(brands.id, id), eq(brands.shopId, ctx.shopId)));
      await purgeHistoryForTokens(tx, ctx.shopId, [brand.id, brand.name]);

      return { status: 200, body: { success: true } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Delete brand failed:', err);
    return res.status(500).json({ error: 'Unable to delete brand.' });
  }
});

hardDeleteAdminRouter.delete(
  '/stock/movements/:id',
  requireFeature('inventory.stock_movements'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid movement ID.' });

  try {
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .delete(stockMovements)
        .where(and(eq(stockMovements.id, id), eq(stockMovements.shopId, ctx.shopId)));
      await purgeHistoryForTokens(tx, ctx.shopId, [id]);
    });
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete stock movement failed:', err);
    return res.status(500).json({ error: 'Unable to delete stock movement.' });
  }
});

hardDeleteAdminRouter.delete(
  '/stock/adjustments/:id',
  requireFeature('inventory.stock_adjustments'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid adjustment ID.' });

  try {
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx
        .delete(stockAdjustments)
        .where(and(eq(stockAdjustments.id, id), eq(stockAdjustments.shopId, ctx.shopId)));
      await purgeHistoryForTokens(tx, ctx.shopId, [id]);
    });
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete stock adjustment failed:', err);
    return res.status(500).json({ error: 'Unable to delete stock adjustment.' });
  }
});

hardDeleteAdminRouter.delete(
  '/audit-logs/:id',
  requireFeature('admin.audit_log'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid audit log ID.' });

  try {
    const db = getDb();
    await db.delete(auditLogs).where(and(eq(auditLogs.id, id), eq(auditLogs.shopId, ctx.shopId)));
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete audit log failed:', err);
    return res.status(500).json({ error: 'Unable to delete audit log entry.' });
  }
});

hardDeleteAdminRouter.delete(
  '/audit-logs',
  requireFeature('admin.audit_log'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (ctx.role !== 'owner' && !canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Owner or Manager privileges required.' });
  }

  try {
    const db = getDb();
    await db.delete(auditLogs).where(eq(auditLogs.shopId, ctx.shopId));
    return res.json({ success: true });
  } catch (err) {
    console.error('Clear audit logs failed:', err);
    return res.status(500).json({ error: 'Unable to clear audit logs.' });
  }
});
