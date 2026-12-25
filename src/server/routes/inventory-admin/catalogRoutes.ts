import { Router } from 'express';
import { and, asc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  inventoryLocations,
  mobileUnits,
  products,
  shelves,
  stockAdjustments,
  stockMovements,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  canReverseTransactions,
  canViewProfit,
  formatServerTimestamp,
  isPgUniqueViolation,
  isShopFeatureEnabled,
  makeId,
  redactCost,
  requireFeature,
} from '../../auth.ts';
import { purgeHistoryForTokens } from '../../historyCleanup.ts';
import { ensureDefaultShelfTx } from '../commerce/shared.ts';
import { roundPKR } from '../../../lib/financialEngine.ts';
import {
  normalizeBarcodeKey,
  normalizeSkuKey,
} from '../../../lib/hardening.ts';

import {
  brandCreateSchema,
  brandPatchSchema,
  categoryCreateSchema,
  categoryPatchSchema,
  productSchema,
  shelfCreateSchema,
  shelfPatchSchema,
} from './schemas.ts';

export const catalogAdminRouter = Router();

// ---------------------------------------------------------------------------
// Products, Categories, Brands & Shelves
// ---------------------------------------------------------------------------

catalogAdminRouter.get(
  '/meta/catalog-refs',
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const [catRows, brandRows, shelfRows] = await Promise.all([
        db.select().from(categories).where(eq(categories.shopId, ctx.shopId)).orderBy(asc(categories.name)),
        db.select().from(brands).where(eq(brands.shopId, ctx.shopId)).orderBy(asc(brands.name)),
        db.select().from(shelves).where(eq(shelves.shopId, ctx.shopId)).orderBy(asc(shelves.shelfNumber)),
      ]);
      return res.json({
        categories: catRows,
        brands: brandRows,
        shelves: shelfRows,
      });
    } catch (err) {
      console.error('Failed to load catalog refs:', err);
      return res.status(500).json({ error: 'Unable to load catalog references.' });
    }
  }
);

catalogAdminRouter.get(
  '/products/paginated',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const rawPage = Number(req.query.page);
      const rawLimit = Number(req.query.limit);
      const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
      const limit =
        Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : 15;
      const offset = (page - 1) * limit;

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
      const brandId = typeof req.query.brandId === 'string' ? req.query.brandId.trim() : '';
      const includeSerialized = req.query.includeSerialized === 'true';

      const filters: SQL[] = [eq(products.shopId, ctx.shopId)];
      if (!includeSerialized) {
        filters.push(ne(products.trackingType, 'serialized'));
      }
      if (categoryId && categoryId !== 'all') {
        filters.push(eq(products.categoryId, categoryId));
      }
      if (brandId && brandId !== 'all') {
        filters.push(eq(products.brandId, brandId));
      }
      if (q) {
        const escaped = q.replace(/[%_\\]/g, '\\$&');
        const pattern = `%${escaped}%`;
        const searchCond = or(
          ilike(products.name, pattern),
          ilike(products.sku, pattern),
          ilike(products.barcode, pattern),
          ilike(products.brandName, pattern),
          ilike(products.categoryName, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, pageRows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(products)
          .where(whereClause),
        db
          .select()
          .from(products)
          .where(whereClause)
          .orderBy(asc(products.name))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const pageProductIds = pageRows.map((p) => p.id);

      const locRows =
        pageProductIds.length > 0
          ? await db
              .select()
              .from(inventoryLocations)
              .where(
                and(
                  eq(inventoryLocations.shopId, ctx.shopId),
                  inArray(inventoryLocations.productId, pageProductIds)
                )
              )
          : [];

      const qtyByProduct = new Map<string, number>();
      const shelvesByProduct = new Map<string, Array<{ shelfId: string; shelfNumber: string; quantity: number }>>();
      for (const loc of locRows) {
        qtyByProduct.set(loc.productId, (qtyByProduct.get(loc.productId) || 0) + Number(loc.quantity || 0));
        const list = shelvesByProduct.get(loc.productId) || [];
        list.push({
          shelfId: loc.shelfId,
          shelfNumber: loc.shelfNumber,
          quantity: Number(loc.quantity || 0),
        });
        shelvesByProduct.set(loc.productId, list);
      }

      const items = pageRows.map((p) =>
        redactCost(
          {
            ...p,
            totalStock: qtyByProduct.get(p.id) || 0,
            shelves: shelvesByProduct.get(p.id) || [],
          },
          ctx
        )
      );

      return res.json({
        items,
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      });
    } catch (err) {
      console.error('Failed to load paginated products:', err);
      return res.status(500).json({ error: 'Unable to load products.' });
    }
  }
);

catalogAdminRouter.get(
  '/products',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const rows = await db.select().from(products).where(eq(products.shopId, ctx.shopId));
      return res.json({
        products: rows.map((p) =>
          redactCost(
            {
              ...p,
              purchaseCost: Number(p.purchaseCost),
              sellingPrice: Number(p.sellingPrice),
              dozenPrice: p.dozenPrice !== null ? Number(p.dozenPrice) : undefined,
              cartonPrice: p.cartonPrice !== null ? Number(p.cartonPrice) : undefined,
            },
            ctx
          )
        ),
      });
    } catch (err) {
      console.error('Failed to list products:', err);
      return res.status(500).json({ error: 'Unable to load products.' });
    }
  });

catalogAdminRouter.post(
  '/products',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid product payload.' });

    try {
      const db = getDb();
      let id = makeId('prd');
      if (parsed.data.id) {
        const collision = await db
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, parsed.data.id))
          .limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      const data = parsed.data;
      const skuKey = normalizeSkuKey(data.sku);
      const barcodeKey = normalizeBarcodeKey(data.barcode);

      // Strict case-insensitive SKU and non-empty Barcode duplicate checks
      const existingProducts = await db
        .select({ id: products.id, name: products.name, sku: products.sku, barcode: products.barcode })
        .from(products)
        .where(eq(products.shopId, ctx.shopId));

      const skuConflict = existingProducts.find((p) => normalizeSkuKey(p.sku) === skuKey);
      if (skuConflict) {
        return res.status(409).json({
          error: `Duplicate SKU blocked: "${data.sku}" is already used by "${skuConflict.name}".`,
        });
      }
      if (barcodeKey) {
        const barcodeConflict = existingProducts.find(
          (p) => normalizeBarcodeKey(p.barcode) === barcodeKey
        );
        if (barcodeConflict) {
          return res.status(409).json({
            error: `Duplicate barcode blocked: "${data.barcode}" is already used by "${barcodeConflict.name}".`,
          });
        }
      }

      const racksEnabled = isShopFeatureEnabled(ctx, 'inventory.racks_shelves');
      await db.transaction(async (tx) => {
        let resolvedBrandId: string | null = null;
        let resolvedBrandName = data.brandName;
        if (data.brandId) {
          const [brandRow] = await tx
            .select({ id: brands.id, name: brands.name })
            .from(brands)
            .where(and(eq(brands.id, data.brandId), eq(brands.shopId, ctx.shopId)))
            .limit(1);
          if (brandRow) {
            resolvedBrandId = brandRow.id;
            resolvedBrandName = resolvedBrandName || brandRow.name;
          }
        }

        let resolvedCategoryId: string | null = null;
        let resolvedCategoryName = data.categoryName;
        if (data.categoryId) {
          const [catRow] = await tx
            .select({ id: categories.id, name: categories.name })
            .from(categories)
            .where(and(eq(categories.id, data.categoryId), eq(categories.shopId, ctx.shopId)))
            .limit(1);
          if (catRow) {
            resolvedCategoryId = catRow.id;
            resolvedCategoryName = resolvedCategoryName || catRow.name;
          }
        }

        await tx.insert(products).values({
          id,
          shopId: ctx.shopId,
          sku: data.sku.trim(),
          barcode: data.barcode.trim(),
          name: data.name,
          brandId: resolvedBrandId,
          brandName: resolvedBrandName,
          categoryId: resolvedCategoryId,
          categoryName: resolvedCategoryName,
          description: data.description,
          purchaseCost: roundPKR(data.purchaseCost),
          sellingPrice: roundPKR(data.sellingPrice),
          dozenPrice: data.dozenPrice !== undefined ? roundPKR(data.dozenPrice) : null,
          cartonPrice: data.cartonPrice !== undefined ? roundPKR(data.cartonPrice) : null,
          minStockLevel: data.minStockLevel,
          unit: data.unit,
          cartonPackSize: data.cartonPackSize ?? 50,
          trackingType: data.trackingType,
          status: data.status,
        });

        if (data.trackingType !== 'serialized' && data.initialLocations && data.initialLocations.length > 0) {
          const shopShelves = await tx.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
          const fallbackShelf = !racksEnabled ? await ensureDefaultShelfTx(tx, ctx.shopId) : undefined;
          const insertedShelfQty = new Map<string, { shelf: typeof shelves.$inferSelect; quantity: number }>();
          for (const loc of data.initialLocations) {
            const sh = shopShelves.find((s) => s.id === loc.shelfId) || fallbackShelf;
            if (sh) {
              const prev = insertedShelfQty.get(sh.id);
              insertedShelfQty.set(sh.id, {
                shelf: sh,
                quantity: (prev?.quantity || 0) + Math.max(0, loc.quantity),
              });
            }
          }
          for (const { shelf: sh, quantity } of insertedShelfQty.values()) {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId: id,
              shelfId: sh.id,
              shelfNumber: sh.shelfNumber,
              quantity,
            });
          }
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Product',
          entityId: data.sku,
          summary: `Added product ${data.name} (${data.sku})`,
        });
      });

      return res.status(201).json({ product: { ...data, id } });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'Duplicate SKU or barcode already exists in this shop.' });
      }
      console.error('Failed to create product:', err);
      return res.status(500).json({ error: 'Unable to create product.' });
    }
  });

catalogAdminRouter.patch(
  '/products/:id',
  requireFeature('inventory.products_catalog'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid product update payload.' });

    try {
      const db = getDb();
      const id = String(req.params.id || '').trim();
      const [existing] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, ctx.shopId)))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Product not found.' });

      const p = parsed.data;
      const nextSku = p.sku !== undefined ? p.sku.trim() : existing.sku;
      const nextBarcode = p.barcode !== undefined ? p.barcode.trim() : existing.barcode;

      if (p.sku !== undefined || p.barcode !== undefined) {
        const existingProducts = await db
          .select({ id: products.id, name: products.name, sku: products.sku, barcode: products.barcode })
          .from(products)
          .where(eq(products.shopId, ctx.shopId));

        const nextSkuKey = normalizeSkuKey(nextSku);
        const skuConflict = existingProducts.find(
          (row) => row.id !== id && normalizeSkuKey(row.sku) === nextSkuKey
        );
        if (skuConflict) {
          return res.status(409).json({
            error: `Duplicate SKU blocked: "${nextSku}" is already used by "${skuConflict.name}".`,
          });
        }

        const nextBarcodeKey = normalizeBarcodeKey(nextBarcode);
        if (nextBarcodeKey) {
          const barcodeConflict = existingProducts.find(
            (row) => row.id !== id && normalizeBarcodeKey(row.barcode) === nextBarcodeKey
          );
          if (barcodeConflict) {
            return res.status(409).json({
              error: `Duplicate barcode blocked: "${nextBarcode}" is already used by "${barcodeConflict.name}".`,
            });
          }
        }
      }

      const racksEnabled = isShopFeatureEnabled(ctx, 'inventory.racks_shelves');
      await db.transaction(async (tx) => {
        let nextBrandId = existing.brandId;
        if (p.brandId !== undefined) {
          if (!p.brandId) {
            nextBrandId = null;
          } else {
            const [brandRow] = await tx
              .select({ id: brands.id })
              .from(brands)
              .where(and(eq(brands.id, p.brandId), eq(brands.shopId, ctx.shopId)))
              .limit(1);
            nextBrandId = brandRow ? brandRow.id : null;
          }
        }

        let nextCategoryId = existing.categoryId;
        if (p.categoryId !== undefined) {
          if (!p.categoryId) {
            nextCategoryId = null;
          } else {
            const [catRow] = await tx
              .select({ id: categories.id })
              .from(categories)
              .where(and(eq(categories.id, p.categoryId), eq(categories.shopId, ctx.shopId)))
              .limit(1);
            nextCategoryId = catRow ? catRow.id : null;
          }
        }

        await tx
          .update(products)
          .set({
            sku: nextSku,
            barcode: nextBarcode,
            name: p.name ?? existing.name,
            brandId: nextBrandId,
            brandName: p.brandName ?? existing.brandName,
            categoryId: nextCategoryId,
            categoryName: p.categoryName ?? existing.categoryName,
            description: p.description ?? existing.description,
            purchaseCost:
              canViewProfit(ctx) && p.purchaseCost !== undefined
                ? roundPKR(p.purchaseCost)
                : existing.purchaseCost,
            sellingPrice: p.sellingPrice !== undefined ? roundPKR(p.sellingPrice) : existing.sellingPrice,
            dozenPrice: p.dozenPrice !== undefined ? roundPKR(p.dozenPrice) : existing.dozenPrice,
            cartonPrice: p.cartonPrice !== undefined ? roundPKR(p.cartonPrice) : existing.cartonPrice,
            minStockLevel: p.minStockLevel ?? existing.minStockLevel,
            unit: p.unit ?? existing.unit,
            cartonPackSize: p.cartonPackSize ?? existing.cartonPackSize,
            status: p.status ?? existing.status,
            updatedAt: new Date(),
          })
          .where(eq(products.id, id));

        if (existing.trackingType !== 'serialized' && p.initialLocations && Array.isArray(p.initialLocations)) {
          await tx
            .delete(inventoryLocations)
            .where(and(eq(inventoryLocations.productId, id), eq(inventoryLocations.shopId, ctx.shopId)));

          const shopShelves = await tx.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
          const fallbackShelf = !racksEnabled ? await ensureDefaultShelfTx(tx, ctx.shopId) : undefined;
          const insertedShelfQty = new Map<string, { shelf: typeof shelves.$inferSelect; quantity: number }>();
          for (const loc of p.initialLocations) {
            const sh = shopShelves.find((s) => s.id === loc.shelfId) || fallbackShelf;
            if (sh) {
              const prev = insertedShelfQty.get(sh.id);
              insertedShelfQty.set(sh.id, {
                shelf: sh,
                quantity: (prev?.quantity || 0) + Math.max(0, loc.quantity),
              });
            }
          }
          for (const { shelf: sh, quantity } of insertedShelfQty.values()) {
            await tx.insert(inventoryLocations).values({
              id: makeId('inv'),
              shopId: ctx.shopId,
              productId: id,
              shelfId: sh.id,
              shelfNumber: sh.shelfNumber,
              quantity,
            });
          }
        }
      });

      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'Duplicate SKU or barcode already exists in this shop.' });
      }
      console.error('Failed to update product:', err);
      return res.status(500).json({ error: 'Unable to update product.' });
    }
  });

// Categories, Brands & Shelves CRUD (Manager/Owner RBAC + Zod + Case-Insensitive Uniqueness)

catalogAdminRouter.post(
  '/categories',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = categoryCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid category.' });
    try {
      const db = getDb();
      const existing = await db.select().from(categories).where(eq(categories.shopId, ctx.shopId));
      if (existing.some((c) => c.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
        return res.status(409).json({ error: `Category "${parsed.data.name}" already exists.` });
      }
      let id = makeId('cat');
      if (parsed.data.id) {
        const collision = await db
          .select({ id: categories.id })
          .from(categories)
          .where(eq(categories.id, parsed.data.id))
          .limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      await db.insert(categories).values({ id, shopId: ctx.shopId, name: parsed.data.name, description: parsed.data.description, status: parsed.data.status });
      return res.status(201).json({ category: { id, name: parsed.data.name, description: parsed.data.description, status: parsed.data.status } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Category already exists.' });
      return res.status(500).json({ error: 'Unable to create category.' });
    }
  });

catalogAdminRouter.patch(
  '/categories/:id',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = categoryPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid category update payload.' });
    try {
      const db = getDb();
      const id = String(req.params.id || '').trim();
      if (parsed.data.name) {
        const existing = await db.select().from(categories).where(eq(categories.shopId, ctx.shopId));
        if (existing.some((c) => c.id !== id && c.name.trim().toLowerCase() === parsed.data.name!.toLowerCase())) {
          return res.status(409).json({ error: `Category "${parsed.data.name}" already exists.` });
        }
      }
      await db.transaction(async (tx) => {
        await tx
          .update(categories)
          .set({
            ...(parsed.data.name ? { name: parsed.data.name } : {}),
            ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
            ...(parsed.data.status ? { status: parsed.data.status } : {}),
          })
          .where(and(eq(categories.id, id), eq(categories.shopId, ctx.shopId)));

        if (parsed.data.name) {
          await tx
            .update(products)
            .set({ categoryName: parsed.data.name })
            .where(and(eq(products.shopId, ctx.shopId), eq(products.categoryId, id)));
        }
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Category already exists.' });
      return res.status(500).json({ error: 'Unable to update category.' });
    }
  });



catalogAdminRouter.post(
  '/brands',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = brandCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid brand.' });
    try {
      const db = getDb();
      const existing = await db.select().from(brands).where(eq(brands.shopId, ctx.shopId));
      if (existing.some((b) => b.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
        return res.status(409).json({ error: `Brand "${parsed.data.name}" already exists.` });
      }
      let id = makeId('brd');
      if (parsed.data.id) {
        const collision = await db
          .select({ id: brands.id })
          .from(brands)
          .where(eq(brands.id, parsed.data.id))
          .limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      await db.insert(brands).values({ id, shopId: ctx.shopId, name: parsed.data.name, status: parsed.data.status });
      return res.status(201).json({ brand: { id, name: parsed.data.name, status: parsed.data.status } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Brand already exists.' });
      return res.status(500).json({ error: 'Unable to create brand.' });
    }
  });

catalogAdminRouter.patch(
  '/brands/:id',
  requireFeature('catalog.categories_brands'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canAdjustInventory(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = brandPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid brand update payload.' });
    try {
      const db = getDb();
      const id = String(req.params.id || '').trim();
      if (parsed.data.name) {
        const existing = await db.select().from(brands).where(eq(brands.shopId, ctx.shopId));
        if (existing.some((b) => b.id !== id && b.name.trim().toLowerCase() === parsed.data.name!.toLowerCase())) {
          return res.status(409).json({ error: `Brand "${parsed.data.name}" already exists.` });
        }
      }
      await db.transaction(async (tx) => {
        await tx
          .update(brands)
          .set({
            ...(parsed.data.name ? { name: parsed.data.name } : {}),
            ...(parsed.data.status ? { status: parsed.data.status } : {}),
          })
          .where(and(eq(brands.id, id), eq(brands.shopId, ctx.shopId)));

        if (parsed.data.name) {
          await tx
            .update(products)
            .set({ brandName: parsed.data.name })
            .where(and(eq(products.shopId, ctx.shopId), eq(products.brandId, id)));
        }
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Brand already exists.' });
      return res.status(500).json({ error: 'Unable to update brand.' });
    }
  });



catalogAdminRouter.post(
  '/shelves',
  requireFeature('inventory.racks_shelves'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner' && ctx.role !== 'manager') {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = shelfCreateSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid shelf.' });
    try {
      const db = getDb();
      const existing = await db.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
      if (existing.some((s) => s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber.toLowerCase())) {
        return res.status(409).json({ error: `Shelf "${parsed.data.shelfNumber}" already exists in this shop.` });
      }
      let id = makeId('shf');
      if (parsed.data.id) {
        const collision = await db
          .select({ id: shelves.id })
          .from(shelves)
          .where(eq(shelves.id, parsed.data.id))
          .limit(1);
        if (collision.length === 0) {
          id = parsed.data.id;
        }
      }
      await db.transaction(async (tx) => {
        await tx.insert(shelves).values({
          id,
          shopId: ctx.shopId,
          shelfNumber: parsed.data.shelfNumber,
          name: parsed.data.name,
          description: parsed.data.description,
          warehouseId: parsed.data.warehouseId,
          status: parsed.data.status,
        });
        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Shelf',
          entityId: id,
          summary: `Created shelf ${parsed.data.shelfNumber} (${parsed.data.name})`,
        });
      });
      return res.status(201).json({ shelf: { ...parsed.data, id } });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Shelf number already exists in this shop.' });
      return res.status(500).json({ error: 'Unable to create shelf.' });
    }
  });

catalogAdminRouter.patch(
  '/shelves/:id',
  requireFeature('inventory.racks_shelves'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner' && ctx.role !== 'manager') {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const parsed = shelfPatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid shelf update payload.' });
    try {
      const db = getDb();
      const id = String(req.params.id || '').trim();
      const shopShelves = await db.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
      const current = shopShelves.find((s) => s.id === id);
      if (!current) {
        return res.status(404).json({ error: 'Shelf not found in this shop.' });
      }
      if (
        parsed.data.shelfNumber &&
        shopShelves.some(
          (s) => s.id !== id && s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber!.toLowerCase()
        )
      ) {
        return res.status(409).json({ error: `Shelf "${parsed.data.shelfNumber}" already exists in this shop.` });
      }
      await db.transaction(async (tx) => {
        await tx
          .update(shelves)
          .set({
            ...(parsed.data.shelfNumber ? { shelfNumber: parsed.data.shelfNumber } : {}),
            ...(parsed.data.name ? { name: parsed.data.name } : {}),
            ...(parsed.data.description !== undefined ? { description: parsed.data.description } : {}),
            ...(parsed.data.status ? { status: parsed.data.status } : {}),
          })
          .where(and(eq(shelves.id, id), eq(shelves.shopId, ctx.shopId)));

        if (parsed.data.shelfNumber && parsed.data.shelfNumber !== current.shelfNumber) {
          await tx
            .update(inventoryLocations)
            .set({ shelfNumber: parsed.data.shelfNumber })
            .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.shelfId, id)));
          await tx
            .update(mobileUnits)
            .set({ shelfNumber: parsed.data.shelfNumber })
            .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.shelfId, id)));
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Updated',
          entityType: 'Shelf',
          entityId: id,
          summary: `Updated shelf ${parsed.data.shelfNumber || current.shelfNumber} (${parsed.data.name || current.name})`,
        });
      });
      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) return res.status(409).json({ error: 'Shelf number already exists in this shop.' });
      return res.status(500).json({ error: 'Unable to update shelf.' });
    }
  });

catalogAdminRouter.delete(
  '/shelves/:id',
  requireFeature('inventory.racks_shelves'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Invalid shelf ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const shopShelves = await tx.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
        const target = shopShelves.find((s) => s.id === id);
        if (!target) {
          return { status: 404, body: { error: 'Shelf not found in this shop.' } };
        }
        if (shopShelves.length <= 1) {
          return { status: 409, body: { error: 'At least one shelf is required for your shop.' } };
        }

        const historyTokens: string[] = [target.id, target.shelfNumber, target.name];

        const shelfMobileUnits = await tx
          .select({ id: mobileUnits.id, imei: mobileUnits.imei })
          .from(mobileUnits)
          .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.shelfId, id)));
        for (const mu of shelfMobileUnits) {
          historyTokens.push(mu.id, mu.imei);
        }
        if (shelfMobileUnits.length > 0) {
          await tx
            .delete(mobileUnits)
            .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.shelfId, id)));
        }

        await tx
          .delete(stockMovements)
          .where(
            and(
              eq(stockMovements.shopId, ctx.shopId),
              or(eq(stockMovements.fromShelfId, id), eq(stockMovements.toShelfId, id))
            )
          );
        await tx
          .delete(stockAdjustments)
          .where(and(eq(stockAdjustments.shopId, ctx.shopId), eq(stockAdjustments.shelfId, id)));
        await tx
          .delete(inventoryLocations)
          .where(and(eq(inventoryLocations.shopId, ctx.shopId), eq(inventoryLocations.shelfId, id)));

        await tx.delete(shelves).where(and(eq(shelves.id, id), eq(shelves.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete shelf failed:', err);
      return res.status(500).json({ error: 'Unable to delete shelf.' });
    }
  });
