import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  brands,
  categories,
  dailyRegisters,
  dealerLoans,
  dealers,
  expenses,
  idempotencyKeys,
  inventoryLocations,
  mobileUnits,
  notifications,
  ownerCapitalEntries,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  shelves,
  shops,
  stockAdjustments,
  stockMovements,
  supplierPaymentAllocations,
  supplierPayments,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  canManageDealers,
  formatServerDate,
  formatServerTimestamp,
  getFeatureRestriction,
  isPgUniqueViolation,
  isValidSafeLogoUrl,
  makeId,
  requireFeature,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import {
  roundPKR,
  verifyFinancialIntegrity,
} from '../../../lib/financialEngine.ts';
import { normalizePhoneKey } from '../../../lib/hardening.ts';
import type {
  Dealer,
  DealerLoan,
  InventoryLocation,
  MobileUnit,
  Payment,
  Product,
  PtaStatus,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../../../types/index.ts';

import {
  brandCreateSchema,
  categoryCreateSchema,
  dealerSchema,
  shelfCreateSchema,
} from './schemas.ts';

export const shopAdminRouter = Router();

// ---------------------------------------------------------------------------
// Notifications & Settings
// ---------------------------------------------------------------------------
shopAdminRouter.patch(
  '/notifications/:id/read',
  requireFeature('admin.notifications'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const db = getDb();
    const id = String(req.params.id || '').trim();
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.shopId, ctx.shopId)));
    return res.json({ success: true });
  });

shopAdminRouter.post(
  '/notifications/read-all',
  requireFeature('admin.notifications'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const db = getDb();
    await db
      .update(notifications)
      .set({ read: true })
      .where(eq(notifications.shopId, ctx.shopId));
    return res.json({ success: true });
  });

shopAdminRouter.patch(
  '/settings/business',
  requireFeature('settings.business_profile'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can update business settings.' });
    }
    const schema = z.object({
      businessName: z.string().trim().min(1).max(160).optional(),
      tagline: z.string().trim().max(180).optional(),
      logoUrl: z
        .string()
        .nullable()
        .optional()
        .refine((val) => isValidSafeLogoUrl(val), {
          message: 'Logo must be a valid HTTPS URL or PNG/JPEG/WEBP image under 500KB.',
        }),
      address: z.string().trim().max(260).optional(),
      phone: z.string().trim().max(40).optional(),
      email: z.string().trim().max(160).optional(),
      currency: z.string().trim().max(10).optional(),
      invoiceFooterText: z.string().trim().max(300).optional(),
      termsConditions: z.string().trim().max(2000).optional(),
      ntn: z.string().trim().max(60).optional(),
      taxNumber: z.string().trim().max(60).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid business settings.' });
    }

    const db = getDb();
    const d = parsed.data;
    await db
      .update(shops)
      .set({
        ...(d.businessName ? { name: d.businessName } : {}),
        ...(d.tagline !== undefined ? { tagline: d.tagline } : {}),
        ...(d.logoUrl !== undefined
          ? { logoUrl: d.logoUrl && d.logoUrl.trim() ? d.logoUrl.trim() : null }
          : {}),
        ...(d.address !== undefined ? { address: d.address } : {}),
        ...(d.phone !== undefined ? { phone: d.phone } : {}),
        ...(d.email !== undefined ? { email: d.email } : {}),
        ...(d.currency !== undefined ? { currency: d.currency } : {}),
        ...(d.invoiceFooterText !== undefined ? { invoiceFooterText: d.invoiceFooterText } : {}),
        ...(d.termsConditions !== undefined ? { termsConditions: d.termsConditions } : {}),
        ...(d.ntn !== undefined ? { ntn: d.ntn } : {}),
        ...(d.taxNumber !== undefined ? { taxNumber: d.taxNumber } : {}),
        updatedAt: new Date(),
      })
      .where(eq(shops.id, ctx.shopId));

    await db.insert(auditLogs).values({
      id: makeId('aud'),
      shopId: ctx.shopId,
      timestamp: formatServerTimestamp(new Date(), true),
      actorId: authUser.id,
      actorName: authUser.name,
      actorRole: ctx.role,
      actionVerb: 'Updated',
      entityType: 'Settings',
      entityId: ctx.shopId,
      summary: 'Updated business profile settings',
    });

    return res.json({ success: true });
  });

shopAdminRouter.patch(
  '/settings/credit-policy',
  requireFeature('dealers.credit_ledger'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can update credit policy.' });
    }
    const policySchema = z.object({
      defaultCreditLimit: z.number().finite().nonnegative().max(999_999_999).optional(),
      creditExceededBehavior: z.enum(['block', 'manager_approval', 'owner_approval']).optional(),
      allowNegativeInventory: z.boolean().optional(),
      allowExceedWithApproval: z.boolean().optional(),
      requireManagerOverrideReason: z.boolean().optional(),
      maxOverLimitPercentage: z.number().finite().min(0).max(500).optional(),
    });
    const parsed = policySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid credit policy settings payload.' });
    }

    const db = getDb();
    const [shopRow] = await db.select().from(shops).where(eq(shops.id, ctx.shopId)).limit(1);
    if (!shopRow) return res.status(404).json({ error: 'Shop not found.' });

    const d = parsed.data;
    const nextPolicy = {
      ...shopRow.creditPolicy,
      ...(d.defaultCreditLimit !== undefined ? { defaultCreditLimit: roundPKR(d.defaultCreditLimit) } : {}),
      ...(d.creditExceededBehavior !== undefined ? { creditExceededBehavior: d.creditExceededBehavior } : {}),
      ...(d.allowNegativeInventory !== undefined ? { allowNegativeInventory: d.allowNegativeInventory } : {}),
      ...(d.allowExceedWithApproval !== undefined ? { allowExceedWithApproval: d.allowExceedWithApproval } : {}),
      ...(d.requireManagerOverrideReason !== undefined ? { requireManagerOverrideReason: d.requireManagerOverrideReason } : {}),
      ...(d.maxOverLimitPercentage !== undefined ? { maxOverLimitPercentage: d.maxOverLimitPercentage } : {}),
    };

    await db
      .update(shops)
      .set({ creditPolicy: nextPolicy, updatedAt: new Date() })
      .where(eq(shops.id, ctx.shopId));

    await db.insert(auditLogs).values({
      id: makeId('aud'),
      shopId: ctx.shopId,
      timestamp: formatServerTimestamp(new Date(), true),
      actorId: authUser.id,
      actorName: authUser.name,
      actorRole: ctx.role,
      actionVerb: 'Updated',
      entityType: 'Settings',
      entityId: ctx.shopId,
      summary: 'Updated shop credit policy',
    });

    return res.json({ success: true, creditPolicy: nextPolicy });
  });

// ---------------------------------------------------------------------------
// Live Database Integrity Audit & Reports Summary
// ---------------------------------------------------------------------------
shopAdminRouter.get(
  '/integrity-audit',
  requireFeature('platform.integrity_audit'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      if (ctx.role !== 'owner' && ctx.role !== 'manager') {
        return res.status(403).json({ error: 'Unauthorized: Financial integrity audit is restricted to Owner and Manager roles.' });
      }
      const db = getDb();
      const [
        dealerRows,
        saleRows,
        loanRows,
        paymentRows,
        productRows,
        locRows,
        unitRows,
        supPurRows,
        supPayRows,
        expenseRows,
        ownerCapitalRows,
      ] = await Promise.all([
        db.select().from(dealers).where(eq(dealers.shopId, ctx.shopId)),
        db.select().from(sales).where(eq(sales.shopId, ctx.shopId)),
        db.select().from(dealerLoans).where(eq(dealerLoans.shopId, ctx.shopId)),
        db.select().from(payments).where(eq(payments.shopId, ctx.shopId)),
        db.select().from(products).where(eq(products.shopId, ctx.shopId)),
        db.select().from(inventoryLocations).where(eq(inventoryLocations.shopId, ctx.shopId)),
        db.select().from(mobileUnits).where(eq(mobileUnits.shopId, ctx.shopId)),
        db.select().from(supplierPurchases).where(eq(supplierPurchases.shopId, ctx.shopId)),
        db.select().from(supplierPayments).where(eq(supplierPayments.shopId, ctx.shopId)),
        db.select().from(expenses).where(eq(expenses.shopId, ctx.shopId)),
        db.select().from(ownerCapitalEntries).where(eq(ownerCapitalEntries.shopId, ctx.shopId)),
      ]);

      const report = verifyFinancialIntegrity({
        dealers: dealerRows as unknown as Dealer[],
        sales: saleRows.map((s) => ({
          ...s,
          items: [],
          subtotal: Number(s.subtotal),
          discount: Number(s.discount),
          total: Number(s.total),
          amountPaid: Number(s.amountPaid),
          outstandingAmount: Number(s.outstandingAmount),
        })) as unknown as Sale[],
        loans: loanRows.map((l) => ({ ...l, amount: Number(l.amount) })) as unknown as DealerLoan[],
        payments: paymentRows.map((p) => ({
          ...p,
          amount: Number(p.amount),
          allocations: [],
        })) as unknown as Payment[],
        products: productRows as unknown as Product[],
        inventoryLocations: locRows as unknown as InventoryLocation[],
        mobileUnits: unitRows.map((u) => ({
          ...u,
          ptaStatus: u.ptaStatus as PtaStatus,
          purchaseCost: Number(u.purchaseCost),
          sellingPrice: Number(u.sellingPrice),
        })) as unknown as MobileUnit[],
        supplierPurchases: supPurRows.map((p) => ({
          ...p,
          totalAmount: Number(p.totalAmount),
          amountPaid: Number(p.amountPaid),
          balanceOwed: Number(p.balanceOwed),
        })) as unknown as SupplierPurchase[],
        supplierPayments: supPayRows.map((p) => ({
          ...p,
          amount: Number(p.amount),
          allocations: [],
        })) as unknown as SupplierPayment[],
        expenses: expenseRows.map((e) => ({
          ...e,
          amount: Number(e.amount),
        })) as unknown as never[],
        ownerCapitalEntries: ownerCapitalRows.map((e) => ({
          ...e,
          amount: Number(e.amount),
        })) as unknown as never[],
      });

      return res.json(report);
    } catch (err) {
      console.error('Integrity audit failed:', err);
      return res.status(500).json({ error: 'Unable to run financial integrity audit.' });
    }
  });

// GET /reports/summary is served by scalableReadRouter (mounted earlier on commerceRouter).

// ---------------------------------------------------------------------------
// Generic Idempotent Outbox Endpoint for Offline Master Data Ops (RBAC + Validated)
// ---------------------------------------------------------------------------
shopAdminRouter.post(
  '/sync/outbox',
  requireFeature('platform.offline_sync'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const idempotencyKey = extractIdempotencyKey(req);
    const entityType = String(req.body?.entityType || '');
    const action = String(req.body?.action || '');
    const data = (req.body?.data || {}) as Record<string, unknown>;

    // Also enforce the target entity's own feature flag
    const targetFeatureMap: Record<string, Parameters<typeof getFeatureRestriction>[1]> = {
      dealer: 'dealers.directory',
      category: 'catalog.categories_brands',
      brand: 'catalog.categories_brands',
      shelf: 'inventory.racks_shelves',
    };
    const entityFeatureKey = targetFeatureMap[entityType];
    if (entityFeatureKey) {
      const restriction = getFeatureRestriction(ctx.resolvedFeatures, entityFeatureKey);
      if (restriction) {
        return res.status(restriction.status).json(restriction.body);
      }
    }

    try {
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: '/api/v1/sync/outbox',
        requestBody: req.body,
        run: async (tx) => {
          if (entityType === 'dealer' && action === 'create') {
            const parsed = dealerSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: 'Invalid dealer outbox payload.' } };
            const requestedLimit = roundPKR(parsed.data.creditLimit);
            if (!canManageDealers(ctx) && requestedLimit > 0) {
              return { status: 403, body: { error: 'Unauthorized: Cannot assign credit limit.' } };
            }
            const phoneKey = normalizePhoneKey(parsed.data.phone);
            if (phoneKey.length >= 7) {
              const existingDealers = await tx
                .select({ businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn })
                .from(dealers)
                .where(eq(dealers.shopId, ctx.shopId));
              const conflict = existingDealers.find(
                (d) => !d.isWalkIn && normalizePhoneKey(d.phone) === phoneKey
              );
              if (conflict) {
                return {
                  status: 409,
                  body: { error: `Duplicate dealer phone (${parsed.data.phone}) belongs to "${conflict.businessName}".` },
                };
              }
            }
            let id = makeId('dlr');
            if (parsed.data.id) {
              const collision = await tx
                .select({ id: dealers.id })
                .from(dealers)
                .where(eq(dealers.id, parsed.data.id))
                .limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(dealers).values({
              id,
              shopId: ctx.shopId,
              isWalkIn: false,
              accountType: parsed.data.accountType,
              businessName: parsed.data.businessName,
              contactPerson: parsed.data.contactPerson,
              phone: parsed.data.phone,
              whatsapp: parsed.data.whatsapp || parsed.data.phone,
              address: parsed.data.address,
              city: parsed.data.city,
              notes: parsed.data.notes,
              creditLimit: canManageDealers(ctx) ? requestedLimit : 0,
              status: 'active',
              createdAt: formatServerDate(),
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }

          if (entityType === 'category' && action === 'create') {
            if (!canAdjustInventory(ctx)) {
              return { status: 403, body: { error: 'Unauthorized: Manager or Owner privileges required.' } };
            }
            const parsed = categoryCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: 'Invalid category payload.' } };
            const existing = await tx.select().from(categories).where(eq(categories.shopId, ctx.shopId));
            if (existing.some((c) => c.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
              return { status: 409, body: { error: `Category "${parsed.data.name}" already exists.` } };
            }
            let id = makeId('cat');
            if (parsed.data.id) {
              const collision = await tx
                .select({ id: categories.id })
                .from(categories)
                .where(eq(categories.id, parsed.data.id))
                .limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(categories).values({
              id,
              shopId: ctx.shopId,
              name: parsed.data.name,
              description: parsed.data.description,
              status: 'active',
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }

          if (entityType === 'brand' && action === 'create') {
            if (!canAdjustInventory(ctx)) {
              return { status: 403, body: { error: 'Unauthorized: Manager or Owner privileges required.' } };
            }
            const parsed = brandCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: 'Invalid brand payload.' } };
            const existing = await tx.select().from(brands).where(eq(brands.shopId, ctx.shopId));
            if (existing.some((b) => b.name.trim().toLowerCase() === parsed.data.name.toLowerCase())) {
              return { status: 409, body: { error: `Brand "${parsed.data.name}" already exists.` } };
            }
            let id = makeId('brd');
            if (parsed.data.id) {
              const collision = await tx
                .select({ id: brands.id })
                .from(brands)
                .where(eq(brands.id, parsed.data.id))
                .limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(brands).values({ id, shopId: ctx.shopId, name: parsed.data.name, status: 'active' });
            return { status: 201, body: { synced: true, entityType, id } };
          }

          if (entityType === 'shelf' && action === 'create') {
            if (ctx.role !== 'owner' && ctx.role !== 'manager') {
              return { status: 403, body: { error: 'Unauthorized: Manager or Owner privileges required.' } };
            }
            const parsed = shelfCreateSchema.safeParse(data);
            if (!parsed.success) return { status: 400, body: { error: 'Invalid shelf payload.' } };
            const existing = await tx.select().from(shelves).where(eq(shelves.shopId, ctx.shopId));
            if (existing.some((s) => s.shelfNumber.trim().toLowerCase() === parsed.data.shelfNumber.toLowerCase())) {
              return { status: 409, body: { error: `Shelf "${parsed.data.shelfNumber}" already exists.` } };
            }
            let id = makeId('shf');
            if (parsed.data.id) {
              const collision = await tx
                .select({ id: shelves.id })
                .from(shelves)
                .where(eq(shelves.id, parsed.data.id))
                .limit(1);
              if (collision.length === 0) id = parsed.data.id;
            }
            await tx.insert(shelves).values({
              id,
              shopId: ctx.shopId,
              shelfNumber: parsed.data.shelfNumber,
              name: parsed.data.name,
              description: parsed.data.description,
              warehouseId: parsed.data.warehouseId,
              status: parsed.data.status,
            });
            return { status: 201, body: { synced: true, entityType, id } };
          }

          return { status: 400, body: { error: `Unsupported outbox operation: ${entityType}/${action}` } };
        },
      });
      return res.status(result.status).json(result.body);
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'Duplicate record blocked during sync.' });
      }
      console.error('Outbox sync op failed:', err);
      return res.status(500).json({ error: 'Unable to sync outbox operation.' });
    }
  });

// ---------------------------------------------------------------------------
// Owner-Only Shop Workspace Reset to Zero (Requires Explicit Confirmation Token)
// ---------------------------------------------------------------------------
shopAdminRouter.post(
  '/admin/reset-zero',
  requireFeature('platform.data_tools'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner') {
      return res.status(403).json({ error: 'Only the Shop Owner can reset workspace data.' });
    }
    if (req.body?.confirm !== 'RESET_SHOP_ZERO') {
      return res.status(400).json({
        error: 'Explicit confirmation token required to reset shop workspace.',
      });
    }

    try {
      const db = getDb();
      await db.transaction(async (tx) => {
        await tx.delete(paymentAllocations).where(eq(paymentAllocations.shopId, ctx.shopId));
        await tx.delete(supplierPaymentAllocations).where(eq(supplierPaymentAllocations.shopId, ctx.shopId));
        await tx.delete(supplierPayments).where(eq(supplierPayments.shopId, ctx.shopId));
        await tx.delete(supplierPurchases).where(eq(supplierPurchases.shopId, ctx.shopId));
        await tx.delete(expenses).where(eq(expenses.shopId, ctx.shopId));
        await tx.delete(ownerCapitalEntries).where(eq(ownerCapitalEntries.shopId, ctx.shopId));
        await tx.delete(dailyRegisters).where(eq(dailyRegisters.shopId, ctx.shopId));
        await tx.delete(saleItems).where(eq(saleItems.shopId, ctx.shopId));
        await tx.delete(mobileUnits).where(eq(mobileUnits.shopId, ctx.shopId));
        await tx.delete(payments).where(eq(payments.shopId, ctx.shopId));
        await tx.delete(dealerLoans).where(eq(dealerLoans.shopId, ctx.shopId));
        await tx.delete(sales).where(eq(sales.shopId, ctx.shopId));
        await tx.delete(stockMovements).where(eq(stockMovements.shopId, ctx.shopId));
        await tx.delete(stockAdjustments).where(eq(stockAdjustments.shopId, ctx.shopId));
        await tx.delete(inventoryLocations).where(eq(inventoryLocations.shopId, ctx.shopId));
        await tx.delete(products).where(eq(products.shopId, ctx.shopId));
        await tx.delete(notifications).where(eq(notifications.shopId, ctx.shopId));
        await tx.delete(idempotencyKeys).where(eq(idempotencyKeys.shopId, ctx.shopId));
        await tx.delete(dealers).where(and(eq(dealers.shopId, ctx.shopId), eq(dealers.isWalkIn, false)));
        await tx
          .update(shops)
          .set({
            invoiceSeq: 10000,
            paymentSeq: 5000,
            loanSeq: 2000,
            purchaseSeq: 3000,
            supplierPaymentSeq: 6000,
            expenseSeq: 7000,
            ownerEntrySeq: 8000,
            updatedAt: new Date(),
          })
          .where(eq(shops.id, ctx.shopId));

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Deleted',
          entityType: 'Settings',
          entityId: ctx.shopId,
          summary: 'Reset shop workspace records to clean zero state',
        });
      });

      return res.json({ success: true });
    } catch (err) {
      console.error('Failed to reset shop workspace:', err);
      return res.status(500).json({ error: 'Unable to reset workspace data.' });
    }
  });

// GET Audit Logs & Stock Logs
shopAdminRouter.get(
  '/audit-logs',
  requireFeature('admin.audit_log'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (ctx.role !== 'owner' && ctx.role !== 'manager') {
      return res.status(403).json({ error: 'Unauthorized: Audit logs are restricted to Owner and Manager roles.' });
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.shopId, ctx.shopId))
      .orderBy(desc(auditLogs.createdAtTs))
      .limit(500);
    return res.json({ auditLogs: rows });
  });

shopAdminRouter.get(
  '/stock/movements',
  requireFeature('inventory.stock_movements'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const db = getDb();
    const rows = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.shopId, ctx.shopId))
      .orderBy(desc(stockMovements.createdAtTs))
      .limit(300);
    return res.json({ movements: rows });
  });

shopAdminRouter.get(
  '/stock/adjustments',
  requireFeature('inventory.stock_adjustments'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (ctx.role !== 'owner' && ctx.role !== 'manager') {
      return res.status(403).json({ error: 'Unauthorized: Stock adjustments are restricted to Owner and Manager roles.' });
    }
    const db = getDb();
    const rows = await db
      .select()
      .from(stockAdjustments)
      .where(eq(stockAdjustments.shopId, ctx.shopId))
      .orderBy(desc(stockAdjustments.createdAtTs))
      .limit(300);
    return res.json({ adjustments: rows });
  });

shopAdminRouter.get(
  '/notifications',
  requireFeature('admin.notifications'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const db = getDb();
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.shopId, ctx.shopId))
      .orderBy(desc(notifications.createdAtTs))
      .limit(200);
    return res.json({ notifications: rows });
  });
