import { Router } from 'express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  inventoryLocations,
  mobileUnits,
  products,
  shelves,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  canViewProfit,
  formatServerTimestamp,
  isPgUniqueViolation,
  isShopFeatureEnabled,
  makeId,
  redactCost,
  requireFeature,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import { roundPKR } from '../../../lib/financialEngine.ts';
import {
  isValidImeiDigits,
  normalizeImeiDigits,
  normalizeSkuKey,
} from '../../../lib/hardening.ts';

import {
  ensureDefaultShelfTx,
  mobileBatchSchema,
  updateMobileUnitSchema,
  unwrapPayload,
} from './shared.ts';

export const mobileUnitsRouter = Router();
mobileUnitsRouter.get(
  '/mobile-units',
  requireFeature('mobiles.imei_inventory'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const rows = await db
        .select()
        .from(mobileUnits)
        .where(eq(mobileUnits.shopId, ctx.shopId))
        .orderBy(desc(mobileUnits.createdAt))
        .limit(1000);

      return res.json({
        mobileUnits: rows.map((u) =>
          redactCost(
            {
              ...u,
              supplierPurchaseId: u.supplierPurchaseId || undefined,
              purchaseCost: Number(u.purchaseCost),
              sellingPrice: Number(u.sellingPrice),
              soldPrice: u.soldPrice !== null ? Number(u.soldPrice) : undefined,
            },
            ctx
          )
        ),
      });
    } catch (err) {
      console.error('Failed to list mobile units:', err);
      return res.status(500).json({ error: 'Unable to load serialized mobile phones.' });
    }
  });

mobileUnitsRouter.post(
  '/mobile-units/batch',
  requireFeature('mobiles.lot_qr_intake'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;

    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }

    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body);
    const parsed = mobileBatchSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid mobile lot intake payload.' });
    }

    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: '/api/v1/mobile-units/batch',
        requestBody: parsed.data,
        run: async (tx) => {
          const now = new Date();
          const timestamp = formatServerTimestamp(now);
          const candidateImeis = Array.from(
            new Set(
              parsed.data.units
                .flatMap((entry) => [entry.imei.trim(), normalizeImeiDigits(entry.imei)])
                .filter(Boolean)
            )
          );
          const existingUnits =
            candidateImeis.length > 0
              ? await tx
                  .select({ imei: mobileUnits.imei })
                  .from(mobileUnits)
                  .where(
                    and(
                      eq(mobileUnits.shopId, ctx.shopId),
                      inArray(mobileUnits.imei, candidateImeis)
                    )
                  )
              : [];
          const existingImeiSet = new Set(existingUnits.map((u) => normalizeImeiDigits(u.imei)));

          // Strict pre-validation: reject batch on ANY invalid or duplicate IMEI (existing or intra-batch)
          const invalidImeis: string[] = [];
          const duplicateImeis: string[] = [];
          const batchSeen = new Set<string>();
          const normalizedEntries = parsed.data.units.map((entry) => {
            const cleanImei = normalizeImeiDigits(entry.imei);
            if (!isValidImeiDigits(cleanImei)) {
              invalidImeis.push(entry.imei);
            } else if (existingImeiSet.has(cleanImei) || batchSeen.has(cleanImei)) {
              duplicateImeis.push(cleanImei);
            } else {
              batchSeen.add(cleanImei);
            }
            return { entry, cleanImei };
          });

          if (invalidImeis.length > 0) {
            return {
              status: 400,
              body: {
                error: `Invalid IMEI format detected (${invalidImeis.slice(0, 5).join(', ')}). Every IMEI must be 14-16 digits.`,
                invalidImeis,
              },
            };
          }

          if (duplicateImeis.length > 0) {
            return {
              status: 409,
              body: {
                error: `Duplicate IMEI blocked: ${duplicateImeis.slice(0, 5).join(', ')} already exist in stock or are repeated in this batch.`,
                duplicateImeis,
              },
            };
          }

          const racksEnabled = isShopFeatureEnabled(ctx, 'inventory.racks_shelves');
          let shopShelves = await tx
            .select()
            .from(shelves)
            .where(eq(shelves.shopId, ctx.shopId));
          let defaultShelf =
            shopShelves.find((s) => s.shelfNumber === 'VLT-01') || shopShelves[0];
          if (!defaultShelf && !racksEnabled) {
            defaultShelf = await ensureDefaultShelfTx(tx, ctx.shopId, 'VLT-01', 'Main Counter');
            shopShelves = [defaultShelf];
          }
          if (!defaultShelf) {
            return { status: 400, body: { error: 'Please create at least one shelf before adding phones.' } };
          }

          const shopCategories = await tx
            .select()
            .from(categories)
            .where(eq(categories.shopId, ctx.shopId));
          const mobileCat =
            shopCategories.find((c) => c.name.toLowerCase().includes('mobile')) || shopCategories[0];

          const shopProducts = await tx
            .select()
            .from(products)
            .where(eq(products.shopId, ctx.shopId));
          const shopBrands = await tx
            .select()
            .from(brands)
            .where(eq(brands.shopId, ctx.shopId));
          const existingSkuKeys = new Set(shopProducts.map((p) => normalizeSkuKey(p.sku)));

          const createdUnits: Array<Record<string, unknown>> = [];
          const unitsToInsert: Array<typeof mobileUnits.$inferInsert> = [];
          const shelfIncrements = new Map<
            string,
            { productId: string; shelfId: string; shelfNumber: string; qty: number }
          >();

          const candidateUnitIds = normalizedEntries
            .map(({ entry }) => entry.id)
            .filter((id): id is string => Boolean(id));
          const existingUnitIds = new Set<string>();
          if (candidateUnitIds.length > 0) {
            const dupRows = await tx
              .select({ id: mobileUnits.id })
              .from(mobileUnits)
              .where(inArray(mobileUnits.id, candidateUnitIds));
            for (const r of dupRows) existingUnitIds.add(r.id);
          }

          for (const { entry, cleanImei } of normalizedEntries) {
            const shelf = shopShelves.find((s) => s.id === entry.shelfId) || defaultShelf;
            const cleanBrandName = (entry.brandName || '').trim();
            let matchedBrand = cleanBrandName
              ? shopBrands.find((b) => b.name.trim().toLowerCase() === cleanBrandName.toLowerCase())
              : undefined;
            if (cleanBrandName && !matchedBrand) {
              const newBrandId = makeId('brd');
              const [insertedBrand] = await tx
                .insert(brands)
                .values({
                  id: newBrandId,
                  shopId: ctx.shopId,
                  name: cleanBrandName,
                  status: 'active',
                })
                .returning();
              if (insertedBrand) {
                matchedBrand = insertedBrand;
                shopBrands.push(insertedBrand);
              }
            }

            let prod =
              (entry.productId && shopProducts.find((p) => p.id === entry.productId)) ||
              shopProducts.find(
                (p) =>
                  p.trackingType === 'serialized' &&
                  p.name.toLowerCase() === entry.modelName.toLowerCase()
              );

            if (!prod) {
              let newProdId = makeId('prd');
              if (entry.productId) {
                const prodIdCollision = await tx
                  .select({ id: products.id })
                  .from(products)
                  .where(eq(products.id, entry.productId))
                  .limit(1);
                if (prodIdCollision.length === 0) newProdId = entry.productId;
              }
              const basePrefix = `MOB-${entry.modelName
                .replace(/[^a-zA-Z0-9]/g, '')
                .toUpperCase()
                .slice(0, 6) || 'PHONE'}`;
              let newSku = `${basePrefix}-${makeId('').replace(/^-/, '').slice(0, 4).toUpperCase()}`;
              while (existingSkuKeys.has(normalizeSkuKey(newSku))) {
                newSku = `${basePrefix}-${makeId('').replace(/^-/, '').slice(0, 6).toUpperCase()}`;
              }
              existingSkuKeys.add(normalizeSkuKey(newSku));

              const insertedProd = await tx
                .insert(products)
                .values({
                  id: newProdId,
                  shopId: ctx.shopId,
                  sku: newSku,
                  barcode: '',
                  name: entry.modelName,
                  brandId: matchedBrand?.id || null,
                  brandName: cleanBrandName,
                  categoryId: mobileCat?.id || null,
                  categoryName: mobileCat?.name || 'Mobile Phones',
                  description: `Serialized ${entry.modelName}`,
                  purchaseCost: roundPKR(entry.purchaseCost),
                  sellingPrice: roundPKR(entry.sellingPrice),
                  minStockLevel: 2,
                  unit: 'Unit',
                  trackingType: 'serialized',
                  status: 'active',
                })
                .returning();
              prod = insertedProd[0];
              shopProducts.push(prod);
            } else if (prod.trackingType === 'serialized') {
              const nextCost = roundPKR(entry.purchaseCost);
              const nextSell = roundPKR(entry.sellingPrice);
              if (
                (nextCost > 0 && nextCost !== Number(prod.purchaseCost || 0)) ||
                (nextSell > 0 && nextSell !== Number(prod.sellingPrice || 0))
              ) {
                const updatedCost = nextCost > 0 ? nextCost : Number(prod.purchaseCost || 0);
                const updatedSell = nextSell > 0 ? nextSell : Number(prod.sellingPrice || 0);
                await tx
                  .update(products)
                  .set({
                    purchaseCost: updatedCost,
                    sellingPrice: updatedSell,
                    updatedAt: new Date(),
                  })
                  .where(and(eq(products.id, prod.id), eq(products.shopId, ctx.shopId)));
                prod.purchaseCost = updatedCost;
                prod.sellingPrice = updatedSell;
              }
            }

            let unitId = makeId('mobu');
            if (entry.id && !existingUnitIds.has(entry.id)) {
              unitId = entry.id;
              existingUnitIds.add(unitId);
            }
            unitsToInsert.push({
              id: unitId,
              shopId: ctx.shopId,
              imei: cleanImei,
              productId: prod.id,
              modelName: entry.modelName,
              brandName: cleanBrandName,
              phoneType: entry.phoneType || 'iphone',
              ram: (entry.ram || '').trim(),
              storage: (entry.storage || '').trim(),
              color: (entry.color || '').trim(),
              batteryHealth:
                entry.batteryHealth === undefined || entry.batteryHealth === null
                  ? null
                  : entry.batteryHealth,
              ptaStatus: entry.ptaStatus,
              lotNumber: entry.lotNumber,
              supplier: entry.supplier?.trim() || null,
              supplierPhone: entry.supplierPhone?.trim() || null,
              supplierDealerId: entry.supplierDealerId?.trim() || null,
              supplierPurchaseId: entry.supplierPurchaseId?.trim() || null,
              shelfId: shelf.id,
              shelfNumber: shelf.shelfNumber,
              purchaseCost: roundPKR(entry.purchaseCost),
              sellingPrice: roundPKR(entry.sellingPrice),
              status: 'available',
              addedAt: timestamp,
              addedBy: authUser.name,
              notes: entry.notes || null,
              idempotencyKey: `${idempotencyKey || unitId}_${cleanImei}`,
              sourceType: entry.sourceType || 'wholesale_lot',
              sellerName: entry.sellerName || null,
              sellerPhone: entry.sellerPhone || null,
              sellerCnic: entry.sellerCnic || null,
              isCplcClear: entry.isCplcClear ?? false,
              cplcStatus: entry.cplcStatus || (entry.isCplcClear ? 'clear' : 'not_applicable'),
            });

            createdUnits.push({
              id: unitId,
              imei: cleanImei,
              productId: prod.id,
              modelName: entry.modelName,
              shelfNumber: shelf.shelfNumber,
            });

            const incKey = `${prod.id}::${shelf.id}`;
            const prev = shelfIncrements.get(incKey);
            if (prev) prev.qty += 1;
            else {
              shelfIncrements.set(incKey, {
                productId: prod.id,
                shelfId: shelf.id,
                shelfNumber: shelf.shelfNumber,
                qty: 1,
              });
            }
          }

          if (unitsToInsert.length > 0) {
            await tx.insert(mobileUnits).values(unitsToInsert);
          }

          // Sync serialized inventoryLocations parity counts in deterministic key order to avoid deadlocks
          const sortedIncrements = Array.from(shelfIncrements.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, val]) => val);
          for (const inc of sortedIncrements) {
            const [loc] = await tx
              .select()
              .from(inventoryLocations)
              .where(
                and(
                  eq(inventoryLocations.shopId, ctx.shopId),
                  eq(inventoryLocations.productId, inc.productId),
                  eq(inventoryLocations.shelfId, inc.shelfId)
                )
              )
              .for('update')
              .limit(1);

            if (loc) {
              await tx
                .update(inventoryLocations)
                .set({ quantity: loc.quantity + inc.qty, updatedAt: now })
                .where(eq(inventoryLocations.id, loc.id));
            } else {
              await tx.insert(inventoryLocations).values({
                id: makeId('inv'),
                shopId: ctx.shopId,
                productId: inc.productId,
                shelfId: inc.shelfId,
                shelfNumber: inc.shelfNumber,
                quantity: inc.qty,
              });
            }
          }

          const lotLabel = parsed.data.units[0]?.lotNumber || 'LOT';
          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: formatServerTimestamp(now, true),
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Created',
            entityType: 'MobileUnit',
            entityId: lotLabel,
            summary: `Registered ${createdUnits.length} IMEI phone(s) under Lot ${lotLabel}`,
          });

          return {
            status: 201,
            body: {
              addedCount: createdUnits.length,
              duplicateImeis: [],
              units: createdUnits,
            },
          };
        },
      });

      return res.status(result.status).json(result.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'Duplicate IMEI detected in this shop.' });
      }
      console.error('Failed to batch-register mobile units:', err);
      return res.status(500).json({ error: 'Unable to register phone lot.' });
    }
  });

mobileUnitsRouter.patch(
  '/mobile-units/:id',
  requireFeature('mobiles.imei_inventory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }

    const parsed = updateMobileUnitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid mobile unit update payload.' });
    }

    try {
      const db = getDb();
      const unitId = String(req.params.id || '').trim();
      const patch = parsed.data;

      const txResult = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(mobileUnits)
          .where(and(eq(mobileUnits.id, unitId), eq(mobileUnits.shopId, ctx.shopId)))
          .for('update')
          .limit(1);

        if (!existing) return { status: 404, body: { error: 'Mobile unit not found.' } };

        if (patch.status === 'sold' && existing.status !== 'sold') {
          return {
            status: 400,
            body: { error: 'Serialized phones can only be marked sold through POS invoicing.' },
          };
        }
        if (existing.status === 'sold' && patch.status && patch.status !== 'sold') {
          return {
            status: 400,
            body: { error: 'Sold phones must be returned to stock by reversing their invoice.' },
          };
        }

        let nextImei = existing.imei;
        if (patch.imei && patch.imei !== existing.imei) {
          const clean = normalizeImeiDigits(patch.imei);
          if (!isValidImeiDigits(clean)) {
            return { status: 400, body: { error: 'IMEI must be 14-16 digits.' } };
          }
          const dup = await tx
            .select({ id: mobileUnits.id })
            .from(mobileUnits)
            .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.imei, clean)))
            .limit(1);
          if (dup[0] && dup[0].id !== unitId) {
            return { status: 409, body: { error: `IMEI ${clean} already belongs to another unit.` } };
          }
          nextImei = clean;
        }

        let nextShelfId = existing.shelfId;
        let nextShelfNumber = existing.shelfNumber;
        if (patch.shelfId && patch.shelfId !== existing.shelfId) {
          const [sh] = await tx
            .select()
            .from(shelves)
            .where(and(eq(shelves.id, patch.shelfId), eq(shelves.shopId, ctx.shopId)))
            .limit(1);
          if (!sh) {
            return { status: 404, body: { error: 'Target shelf not found in this shop.' } };
          }
          nextShelfId = sh.id;
          nextShelfNumber = sh.shelfNumber;
        }

        const nextStatus = patch.status ?? existing.status;
        const nextPurchaseCost =
          canViewProfit(ctx) && patch.purchaseCost !== undefined
            ? roundPKR(patch.purchaseCost)
            : Number(existing.purchaseCost || 0);
        const costDelta = roundPKR(nextPurchaseCost - Number(existing.purchaseCost || 0));
        const now = new Date();

        await tx
          .update(mobileUnits)
          .set({
            imei: nextImei,
            modelName: patch.modelName ?? existing.modelName,
            brandName: patch.brandName !== undefined ? patch.brandName : existing.brandName,
            phoneType: patch.phoneType ?? existing.phoneType,
            ram: patch.ram !== undefined ? patch.ram : existing.ram,
            storage: patch.storage !== undefined ? patch.storage : existing.storage,
            color: patch.color !== undefined ? patch.color : existing.color,
            batteryHealth:
              patch.batteryHealth !== undefined ? patch.batteryHealth : existing.batteryHealth,
            ptaStatus: patch.ptaStatus ?? existing.ptaStatus,
            lotNumber: patch.lotNumber ?? existing.lotNumber,
            supplier: patch.supplier !== undefined ? patch.supplier : existing.supplier,
            supplierPhone:
              patch.supplierPhone !== undefined ? patch.supplierPhone : existing.supplierPhone,
            supplierDealerId:
              patch.supplierDealerId !== undefined
                ? patch.supplierDealerId
                : existing.supplierDealerId,
            supplierPurchaseId:
              patch.supplierPurchaseId !== undefined
                ? patch.supplierPurchaseId
                : existing.supplierPurchaseId,
            shelfId: nextShelfId,
            shelfNumber: nextShelfNumber,
            purchaseCost: nextPurchaseCost,
            sellingPrice:
              patch.sellingPrice !== undefined ? roundPKR(patch.sellingPrice) : existing.sellingPrice,
            status: nextStatus,
            notes: patch.notes !== undefined ? patch.notes : existing.notes,
            sourceType: patch.sourceType ?? existing.sourceType,
            sellerName: patch.sellerName !== undefined ? patch.sellerName : existing.sellerName,
            sellerPhone: patch.sellerPhone !== undefined ? patch.sellerPhone : existing.sellerPhone,
            sellerCnic: patch.sellerCnic !== undefined ? patch.sellerCnic : existing.sellerCnic,
            isCplcClear: patch.isCplcClear !== undefined ? patch.isCplcClear : existing.isCplcClear,
            cplcStatus: patch.cplcStatus ?? existing.cplcStatus,
          })
          .where(eq(mobileUnits.id, unitId));

        // Keep inventoryLocations parity exact whenever an available unit moves shelf or changes status
        const wasAvailable = existing.status === 'available';
        const isAvailable = nextStatus === 'available';

        const adjustShelfCount = async (shelfId: string, shelfNum: string, delta: number) => {
          if (delta === 0) return;
          const [loc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, existing.productId),
                eq(inventoryLocations.shelfId, shelfId)
              )
            )
            .for('update')
            .limit(1);
          if (loc) {
            await tx
              .update(inventoryLocations)
              .set({ quantity: Math.max(0, loc.quantity + delta), updatedAt: now })
              .where(eq(inventoryLocations.id, loc.id));
          } else if (delta > 0) {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId: existing.productId,
              shelfId,
              shelfNumber: shelfNum,
              quantity: delta,
            });
          }
        };

        if (wasAvailable && !isAvailable) {
          await adjustShelfCount(existing.shelfId, existing.shelfNumber, -1);
        } else if (!wasAvailable && isAvailable) {
          await adjustShelfCount(nextShelfId, nextShelfNumber, 1);
        } else if (wasAvailable && isAvailable && existing.shelfId !== nextShelfId) {
          await adjustShelfCount(existing.shelfId, existing.shelfNumber, -1);
          await adjustShelfCount(nextShelfId, nextShelfNumber, 1);
        }

        // Sync parent serialized model's catalog price when unit cost/selling price is edited
        const nextSellingPrice =
          patch.sellingPrice !== undefined
            ? roundPKR(patch.sellingPrice)
            : Number(existing.sellingPrice || 0);
        if (
          (patch.purchaseCost !== undefined && nextPurchaseCost > 0) ||
          (patch.sellingPrice !== undefined && nextSellingPrice > 0)
        ) {
          await tx
            .update(products)
            .set({
              ...(patch.purchaseCost !== undefined && nextPurchaseCost > 0
                ? { purchaseCost: nextPurchaseCost }
                : {}),
              ...(patch.sellingPrice !== undefined && nextSellingPrice > 0
                ? { sellingPrice: nextSellingPrice }
                : {}),
              updatedAt: now,
            })
            .where(
              and(
                eq(products.id, existing.productId),
                eq(products.shopId, ctx.shopId),
                eq(products.trackingType, 'serialized')
              )
            );
        }

        // Sync linked supplier purchase bill total by costDelta when purchaseCost is edited
        if (costDelta !== 0) {
          let linkedPur: typeof supplierPurchases.$inferSelect | undefined;
          if (existing.supplierPurchaseId) {
            const [byId] = await tx
              .select()
              .from(supplierPurchases)
              .where(
                and(
                  eq(supplierPurchases.id, existing.supplierPurchaseId),
                  eq(supplierPurchases.shopId, ctx.shopId),
                  eq(supplierPurchases.isReversed, false)
                )
              )
              .for('update')
              .limit(1);
            linkedPur = byId;
          } else if (existing.supplierDealerId && existing.lotNumber) {
            const [byLot] = await tx
              .select()
              .from(supplierPurchases)
              .where(
                and(
                  eq(supplierPurchases.shopId, ctx.shopId),
                  eq(supplierPurchases.dealerId, existing.supplierDealerId),
                  eq(supplierPurchases.lotNumber, existing.lotNumber),
                  eq(supplierPurchases.isReversed, false)
                )
              )
              .orderBy(desc(supplierPurchases.createdAtTs))
              .for('update')
              .limit(1);
            linkedPur = byLot;
          }

          if (linkedPur) {
            const nextTotal = Math.max(0, roundPKR(Number(linkedPur.totalAmount || 0) + costDelta));
            const paid = Number(linkedPur.amountPaid || 0);
            const nextOwed = Math.max(0, roundPKR(nextTotal - paid));
            const nextPurStatus = nextOwed === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
            await tx
              .update(supplierPurchases)
              .set({
                totalAmount: nextTotal,
                balanceOwed: nextOwed,
                status: nextPurStatus,
              })
              .where(and(eq(supplierPurchases.id, linkedPur.id), eq(supplierPurchases.shopId, ctx.shopId)));
          }
        }

        return { status: 200, body: { success: true } };
      });

      return res.status(txResult.status).json(txResult.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'IMEI already belongs to another unit in this shop.' });
      }
      console.error('Failed to update mobile unit:', err);
      return res.status(500).json({ error: 'Unable to update mobile unit.' });
    }
  });
