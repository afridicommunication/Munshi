import { Router } from 'express';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  auditLogs,
  inventoryLocations,
  products,
  shelves,
  stockAdjustments,
  stockMovements,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  formatServerTimestamp,
  isShopFeatureEnabled,
  makeId,
  requireFeature,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import { ensureDefaultShelfTx } from '../commerce/shared.ts';
import {
  computeWeightedAverageCost,
  roundPKR,
} from '../../../lib/financialEngine.ts';

export const stockOpsAdminRouter = Router();

// ---------------------------------------------------------------------------
// Warehouse Stock Operations: Move, Adjust, Restock (Manager/Owner + Non-Serialized Guard)
// ---------------------------------------------------------------------------
stockOpsAdminRouter.post(
  '/stock/move',
  requireFeature('inventory.stock_movements'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required to move stock.' });
    }
    const schema = z.object({
      productId: z.string().min(1),
      fromShelfId: z.string().min(1),
      toShelfId: z.string().min(1),
      quantity: z.number().int().positive(),
      notes: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid stock movement payload.' });

    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: '/api/v1/stock/move',
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, fromShelfId, toShelfId, quantity, notes } = parsed.data;
          if (fromShelfId === toShelfId) {
            return { status: 400, body: { error: 'Source and destination shelves must differ.' } };
          }

          const [prod] = await tx
            .select()
            .from(products)
            .where(and(eq(products.id, productId), eq(products.shopId, ctx.shopId)))
            .limit(1);
          const [fromShelf] = await tx
            .select()
            .from(shelves)
            .where(and(eq(shelves.id, fromShelfId), eq(shelves.shopId, ctx.shopId)))
            .limit(1);
          const [toShelf] = await tx
            .select()
            .from(shelves)
            .where(and(eq(shelves.id, toShelfId), eq(shelves.shopId, ctx.shopId)))
            .limit(1);

          if (!prod || !fromShelf || !toShelf) {
            return { status: 404, body: { error: 'Product or shelf not found.' } };
          }
          if (prod.trackingType === 'serialized') {
            return {
              status: 400,
              body: {
                error: 'Serialized phones must be moved individually by IMEI on the Mobile Stock page to preserve IMEI-shelf parity.',
              },
            };
          }

          const [fromLoc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, productId),
                eq(inventoryLocations.shelfId, fromShelfId)
              )
            )
            .for('update')
            .limit(1);

          if (!fromLoc || fromLoc.quantity < quantity) {
            return {
              status: 400,
              body: { error: `Insufficient quantity on ${fromShelf.shelfNumber} to move.` },
            };
          }

          const now = new Date();
          await tx
            .update(inventoryLocations)
            .set({ quantity: fromLoc.quantity - quantity, updatedAt: now })
            .where(eq(inventoryLocations.id, fromLoc.id));

          const [toLoc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, productId),
                eq(inventoryLocations.shelfId, toShelfId)
              )
            )
            .for('update')
            .limit(1);

          if (toLoc) {
            await tx
              .update(inventoryLocations)
              .set({ quantity: toLoc.quantity + quantity, updatedAt: now })
              .where(eq(inventoryLocations.id, toLoc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId,
              shelfId: toShelf.id,
              shelfNumber: toShelf.shelfNumber,
              quantity,
            });
          }

          const movementId = makeId('mov');
          const ts = formatServerTimestamp(now);
          await tx.insert(stockMovements).values({
            id: movementId,
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            fromShelfId,
            fromShelfNumber: fromShelf.shelfNumber,
            toShelfId,
            toShelfNumber: toShelf.shelfNumber,
            quantity,
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: ts,
            notes: notes || null,
          });

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Moved',
            entityType: 'Inventory',
            entityId: prod.sku,
            summary: `Moved ${quantity}x ${prod.name} from ${fromShelf.shelfNumber} to ${toShelf.shelfNumber}`,
          });

          return { status: 201, body: { success: true, movementId } };
        },
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Failed to move stock:', err);
      return res.status(500).json({ error: 'Unable to move stock.' });
    }
  });

stockOpsAdminRouter.post(
  '/stock/adjust',
  requireFeature('inventory.stock_adjustments'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner' && ctx.role !== 'manager') {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }

    const schema = z.object({
      productId: z.string().min(1),
      shelfId: z.string().optional().default(''),
      newQuantity: z.number().int().nonnegative(),
      reason: z.enum(['Damaged', 'Lost', 'Missing', 'Counting error', 'Unknown', 'Other']),
      notes: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid stock adjustment payload.' });

    try {
      const racksEnabled = isShopFeatureEnabled(ctx, 'inventory.racks_shelves');
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: '/api/v1/stock/adjust',
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, shelfId: rawShelfId, newQuantity, reason, notes } = parsed.data;
          const [prod] = await tx
            .select()
            .from(products)
            .where(and(eq(products.id, productId), eq(products.shopId, ctx.shopId)))
            .limit(1);
          if (!prod) return { status: 404, body: { error: 'Product not found.' } };

          let shelf: typeof shelves.$inferSelect | undefined;
          if (rawShelfId) {
            const [foundShelf] = await tx
              .select()
              .from(shelves)
              .where(and(eq(shelves.id, rawShelfId), eq(shelves.shopId, ctx.shopId)))
              .limit(1);
            shelf = foundShelf;
          }
          if (!shelf && !racksEnabled) {
            const [existingProdLoc] = await tx
              .select({ shelfId: inventoryLocations.shelfId })
              .from(inventoryLocations)
              .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.productId, productId)))
              .limit(1);
            if (existingProdLoc) {
              const [existingShelf] = await tx
                .select()
                .from(shelves)
                .where(and(eq(shelves.id, existingProdLoc.shelfId), eq(shelves.shopId, ctx.shopId)))
                .limit(1);
              shelf = existingShelf;
            }
            if (!shelf) {
              shelf = await ensureDefaultShelfTx(tx, ctx.shopId);
            }
          }
          if (!shelf) return { status: 404, body: { error: 'Product or shelf not found.' } };
          const shelfId = shelf.id;
          if (prod.trackingType === 'serialized') {
            return {
              status: 400,
              body: {
                error: 'Cannot manually adjust bulk quantity for serialized phones. Update IMEI unit status on the Mobile Stock page instead.',
              },
            };
          }

          const [loc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, productId),
                eq(inventoryLocations.shelfId, shelfId)
              )
            )
            .for('update')
            .limit(1);

          const prevQty = loc ? loc.quantity : 0;
          const diff = newQuantity - prevQty;
          const now = new Date();

          if (loc) {
            await tx
              .update(inventoryLocations)
              .set({ quantity: newQuantity, updatedAt: now })
              .where(eq(inventoryLocations.id, loc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId,
              shelfId,
              shelfNumber: shelf.shelfNumber,
              quantity: newQuantity,
            });
          }

          const adjId = makeId('adj');
          await tx.insert(stockAdjustments).values({
            id: adjId,
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            shelfId,
            shelfNumber: shelf.shelfNumber,
            previousQuantity: prevQty,
            newQuantity,
            difference: diff,
            reason,
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: formatServerTimestamp(now),
            approvalStatus: 'approved',
            approvedBy: authUser.name,
            notes: notes || null,
          });

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Adjusted',
            entityType: 'Inventory',
            entityId: prod.sku,
            summary: `Adjusted ${prod.name} on ${shelf.shelfNumber}: ${prevQty} -> ${newQuantity} (${reason})`,
          });

          return { status: 201, body: { success: true, adjustmentId: adjId, newQuantity } };
        },
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Failed to adjust stock:', err);
      return res.status(500).json({ error: 'Unable to adjust stock.' });
    }
  });

stockOpsAdminRouter.post(
  '/stock/restock',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const schema = z.object({
      productId: z.string().min(1),
      shelfId: z.string().optional().default(''),
      addedQuantity: z.number().int().positive(),
      unitCost: z.number().nonnegative().optional(),
      sellingPrice: z.number().nonnegative().optional(),
      notes: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid restock payload.' });

    try {
      const racksEnabled = isShopFeatureEnabled(ctx, 'inventory.racks_shelves');
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey: extractIdempotencyKey(req),
        endpoint: '/api/v1/stock/restock',
        requestBody: parsed.data,
        run: async (tx) => {
          const { productId, shelfId: rawShelfId, addedQuantity, unitCost, sellingPrice, notes } = parsed.data;
          const [prod] = await tx
            .select()
            .from(products)
            .where(and(eq(products.id, productId), eq(products.shopId, ctx.shopId)))
            .limit(1);
          if (!prod) return { status: 404, body: { error: 'Product not found.' } };

          let shelf: typeof shelves.$inferSelect | undefined;
          if (rawShelfId) {
            const [foundShelf] = await tx
              .select()
              .from(shelves)
              .where(and(eq(shelves.id, rawShelfId), eq(shelves.shopId, ctx.shopId)))
              .limit(1);
            shelf = foundShelf;
          }
          if (!shelf && !racksEnabled) {
            const [existingProdLoc] = await tx
              .select({ shelfId: inventoryLocations.shelfId })
              .from(inventoryLocations)
              .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.productId, productId)))
              .limit(1);
            if (existingProdLoc) {
              const [existingShelf] = await tx
                .select()
                .from(shelves)
                .where(and(eq(shelves.id, existingProdLoc.shelfId), eq(shelves.shopId, ctx.shopId)))
                .limit(1);
              shelf = existingShelf;
            }
            if (!shelf) {
              shelf = await ensureDefaultShelfTx(tx, ctx.shopId);
            }
          }
          if (!shelf) return { status: 404, body: { error: 'Product or shelf not found.' } };
          const shelfId = shelf.id;
          if (prod.trackingType === 'serialized') {
            return {
              status: 400,
              body: {
                error: 'Serialized phones must be restocked through IMEI Lot Intake so every unit has a unique IMEI.',
              },
            };
          }

          const allProductLocs = await tx
            .select()
            .from(inventoryLocations)
            .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.productId, productId)))
            .for('update');

          const totalExistingQty = allProductLocs.reduce(
            (sum, row) => sum + Math.max(0, Number(row.quantity || 0)),
            0
          );
          const loc = allProductLocs.find((row) => row.shelfId === shelfId);

          const prevQty = loc ? loc.quantity : 0;
          const newQty = prevQty + addedQuantity;
          const now = new Date();

          const canSeeCost = ctx.role === 'owner' || (ctx.role === 'manager' && Boolean(ctx.permissionOverrides?.canViewProfit));
          const effectiveUnitCost = canSeeCost ? unitCost : undefined;
          const oldCost = Number(prod.purchaseCost || 0);
          const oldSellingPrice = Number(prod.sellingPrice || 0);
          const nextPurchaseCost =
            effectiveUnitCost !== undefined
              ? computeWeightedAverageCost({
                  existingQuantity: totalExistingQty,
                  existingUnitCost: oldCost,
                  addedQuantity,
                  newUnitCost: effectiveUnitCost,
                })
              : oldCost;
          const nextSellingPrice =
            sellingPrice !== undefined ? roundPKR(sellingPrice) : oldSellingPrice;

          if (loc) {
            await tx
              .update(inventoryLocations)
              .set({ quantity: newQty, updatedAt: now })
              .where(eq(inventoryLocations.id, loc.id));
          } else {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId,
              shelfId,
              shelfNumber: shelf.shelfNumber,
              quantity: newQty,
            });
          }

          if (nextPurchaseCost !== oldCost || nextSellingPrice !== oldSellingPrice) {
            await tx
              .update(products)
              .set({
                purchaseCost: nextPurchaseCost,
                sellingPrice: nextSellingPrice,
                updatedAt: now,
              })
              .where(and(eq(products.id, productId), eq(products.shopId, ctx.shopId)));
          }

          const costNote =
            effectiveUnitCost !== undefined && nextPurchaseCost !== oldCost
              ? ` · Avg Cost: Rs. ${oldCost.toLocaleString()} -> Rs. ${nextPurchaseCost.toLocaleString()}`
              : '';

          await tx.insert(stockAdjustments).values({
            id: makeId('adj'),
            shopId: ctx.shopId,
            productId,
            productName: prod.name,
            sku: prod.sku,
            shelfId,
            shelfNumber: shelf.shelfNumber,
            previousQuantity: prevQty,
            newQuantity: newQty,
            difference: addedQuantity,
            reason: 'Other',
            performedById: authUser.id,
            performedByName: authUser.name,
            createdAt: formatServerTimestamp(now),
            approvalStatus: 'approved',
            approvedBy: authUser.name,
            notes: `${notes || `Restocked +${addedQuantity} units`}${costNote}`,
          });

          if (nextPurchaseCost !== oldCost || nextSellingPrice !== oldSellingPrice) {
            await tx.insert(auditLogs).values({
              id: makeId('aud'),
              shopId: ctx.shopId,
              timestamp: formatServerTimestamp(now, true),
              actorId: authUser.id,
              actorName: authUser.name,
              actorRole: ctx.role,
              actionVerb: 'Adjusted',
              entityType: 'Inventory',
              entityId: prod.sku,
              summary: `Restocked +${addedQuantity} pcs of ${prod.name} on ${shelf.shelfNumber}${costNote}`,
              beforeState: `${prevQty} pcs · Cost Rs. ${oldCost.toLocaleString()}`,
              afterState: `${newQty} pcs · Avg Cost Rs. ${nextPurchaseCost.toLocaleString()}`,
            });
          }

          return {
            status: 201,
            body: {
              success: true,
              newQuantity: newQty,
              purchaseCost: canSeeCost ? nextPurchaseCost : 0,
              sellingPrice: nextSellingPrice,
            },
          };
        },
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Failed to restock product:', err);
      return res.status(500).json({ error: 'Unable to restock product.' });
    }
  });
