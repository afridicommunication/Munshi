import { Router } from 'express';
import { and, asc, desc, eq, gt, gte, inArray, sql } from 'drizzle-orm';
import { ensureRuntimeSchema, getDb } from '../../../db/index.ts';
import {
  auditLogs,
  dailyRegisters,
  dealerLoans,
  dealers,
  inventoryLocations,
  mobileUnits,
  notifications,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  shelves,
  shops,
  supplierPaymentAllocations,
  supplierPayments,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  canDisburseLoans,
  canOverrideCreditLimit,
  canReceivePayments,
  canReverseTransactions,
  formatServerTimestamp,
  getFeatureRestriction,
  makeId,
  requireFeature,
  resolveBusinessTimestamp,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import {
  adjustPaymentBreakdownToAppliedAmount,
  formatPaymentBreakdownDetail,
  getCashPortionFromPayment,
  normalizePaymentBreakdown,
  resolveEffectivePaymentSelection,
  roundPKR,
  sumPaymentBreakdown,
} from '../../../lib/financialEngine.ts';
import { computeAuthoritativeSaleTotals } from '../../../lib/hardening.ts';
import type {
  MobilePhoneType,
  MobileUnitSpecSnapshot,
  PtaStatus,
  Sale,
  SaleItem,
  SupplierPaymentAllocation,
} from '../../../types/index.ts';

import {
  createSaleSchema,
  createPaymentSchema,
  createLoanSchema,
  createSupplierPurchaseSchema,
  createSupplierPaymentSchema,
  unwrapPayload,
  computeDealerBalanceTx,
  resolveUniqueDocumentNumber,
} from './shared.ts';

export const salesPaymentsRouter = Router();
salesPaymentsRouter.get(
  '/sales',
  requireFeature('sales.history'),
  async (req: AuthenticatedRequest, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx!;
    const db = getDb();
    const saleRows = await db
      .select()
      .from(sales)
      .where(eq(sales.shopId, ctx.shopId))
      .orderBy(desc(sales.createdAtTs))
      .limit(500);
    const saleIds = saleRows.map((s) => s.id);
    const itemRows =
      saleIds.length > 0
        ? await db
            .select()
            .from(saleItems)
            .where(and(eq(saleItems.shopId, ctx.shopId), inArray(saleItems.saleId, saleIds)))
        : [];
    const bySale = new Map<string, typeof itemRows>();
    for (const it of itemRows) {
      const list = bySale.get(it.saleId) || [];
      list.push(it);
      bySale.set(it.saleId, list);
    }
    return res.json({
      sales: saleRows.map((s) => ({
        ...s,
        customerName: s.customerName || undefined,
        customerPhone: s.customerPhone || undefined,
        paymentBreakdown: s.paymentBreakdown ?? undefined,
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        items: (bySale.get(s.id) || []).map((it) => ({
          ...it,
          unitPrice: Number(it.unitPrice),
          discount: Number(it.discount),
          lineTotal: Number(it.lineTotal),
          imeis: it.imeisSnapshot ?? undefined,
        })),
      })),
    });
  } catch (err) {
    console.error('Failed to list sales:', err);
    return res.status(500).json({ error: 'Unable to load sales.' });
  }
});

salesPaymentsRouter.post(
  '/sales',
  requireFeature('pos.checkout'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;
  const idempotencyKey = extractIdempotencyKey(req);
  const rawEnvelope =
    req.body && typeof req.body === 'object'
      ? ((req.body as Record<string, unknown>).data &&
        typeof (req.body as Record<string, unknown>).data === 'object'
          ? ((req.body as Record<string, unknown>).data as Record<string, unknown>)
          : (req.body as Record<string, unknown>))
      : {};
  const unwrapped = unwrapPayload<Record<string, unknown>>(req.body, 'sale');
  const rawPayload =
    rawEnvelope.upfrontPayment && !unwrapped.upfrontPayment
      ? { ...unwrapped, upfrontPayment: rawEnvelope.upfrontPayment }
      : unwrapped;
  const parsed = createSaleSchema.safeParse(rawPayload);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid sale payload.',
      details: parsed.error.issues[0]?.message,
    });
  }

  try {
    await ensureRuntimeSchema();
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/sales',
      requestBody: parsed.data,
      run: async (tx) => {
        const input = parsed.data;

        const [shopRow] = await tx
          .select()
          .from(shops)
          .where(eq(shops.id, ctx.shopId))
          .for('update')
          .limit(1);
        if (!shopRow) throw new Error('Shop workspace not found.');

        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, input.dealerId), eq(dealers.shopId, ctx.shopId)))
          .limit(1);
        if (!dealerRow) {
          return { status: 400, body: { error: 'Selected dealer does not exist in this shop.' } };
        }

        // Sub-feature enforcement for POS checkout options (module independence)
        if (!dealerRow.isWalkIn) {
          const dealerGuard = getFeatureRestriction(ctx.resolvedFeatures, 'dealers.directory');
          if (dealerGuard) return dealerGuard;
        } else if (input.customerName?.trim() || input.customerPhone?.trim()) {
          const walkinGuard = getFeatureRestriction(
            ctx.resolvedFeatures,
            'pos.walkin_customer_capture'
          );
          if (walkinGuard) return walkinGuard;
        }

        if (input.discount > 0 || input.items.some((item) => item.discount > 0)) {
          const discountGuard = getFeatureRestriction(ctx.resolvedFeatures, 'pos.invoice_discounts');
          if (discountGuard) return discountGuard;
        }

        if (input.items.some((item) => item.unit === 'dozen' || item.unit === 'carton')) {
          const pkgGuard = getFeatureRestriction(
            ctx.resolvedFeatures,
            'inventory.wholesale_packaging'
          );
          if (pkgGuard) return pkgGuard;
        }

        const rawBreakdownParts = normalizePaymentBreakdown(input.paymentBreakdown);
        const tenderedAmount =
          rawBreakdownParts.length > 0
            ? Math.max(Number(input.amountPaid || 0), sumPaymentBreakdown(rawBreakdownParts))
            : input.amountPaid;

        // Authoritative server-side financial math (recomputes line totals, clamps discounts & cash change)
        const authoritative = computeAuthoritativeSaleTotals(
          input.items.map((item) => ({
            quantity: item.quantity,
            unitCount: item.unitCount,
            unitPrice: item.unitPrice,
            discount: item.discount,
            mobileUnitIds: item.mobileUnitIds,
          })),
          input.discount,
          tenderedAmount
        );
        const recomputedSubtotal = authoritative.subtotal;
        const cleanDiscount = authoritative.discount;
        const cleanTotal = authoritative.total;
        const cleanAmountPaid = authoritative.amountPaid;
        const changeDue = authoritative.changeDue;
        const cleanOutstanding = authoritative.outstandingAmount;

        if (cleanAmountPaid > 0 && (input.paymentMethod === 'Split' || rawBreakdownParts.length > 0)) {
          if (rawBreakdownParts.length === 0) {
            return {
              status: 400,
              body: { error: 'Split payment requires at least one non-zero payment mode entry.' },
            };
          }
          if (sumPaymentBreakdown(rawBreakdownParts) < cleanAmountPaid) {
            return {
              status: 400,
              body: { error: 'Split payment breakdown total cannot be less than amount paid.' },
            };
          }
        }

        const adjustedBreakdown =
          cleanAmountPaid > 0 && rawBreakdownParts.length > 0
            ? adjustPaymentBreakdownToAppliedAmount(rawBreakdownParts, cleanAmountPaid)
            : [];
        const resolvedSaleTender =
          cleanAmountPaid > 0
            ? resolveEffectivePaymentSelection(input.paymentMethod, adjustedBreakdown)
            : {
                paymentMethod: input.paymentMethod === 'Split' ? ('Credit' as const) : input.paymentMethod,
                paymentBreakdown: undefined,
                referenceNumber: '',
              };
        const effectiveSalePaymentMethod = resolvedSaleTender.paymentMethod;
        const effectiveSaleBreakdown = resolvedSaleTender.paymentBreakdown;

        if (cleanOutstanding > 0 || effectiveSalePaymentMethod === 'Credit') {
          const creditGuard = getFeatureRestriction(ctx.resolvedFeatures, 'dealers.credit_ledger');
          if (creditGuard) return creditGuard;
        }

        // Verify all referenced products exist in this shop & enforce serialized tracking rules
        const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId)));
        const shopProductRows = await tx
          .select()
          .from(products)
          .where(and(eq(products.shopId, ctx.shopId), inArray(products.id, uniqueProductIds)));
        const productById = new Map(shopProductRows.map((p) => [p.id, p]));

        // Lock & validate serialized IMEI units and accessory shelf stock
        const requestedUnitIds = new Set<string>();
        const lockedMobileMap = new Map<string, typeof mobileUnits.$inferSelect>();

        for (const item of input.items) {
          const prod = productById.get(item.productId);
          if (!prod) {
            return { status: 400, body: { error: `Product ${item.productName} does not exist in this shop.` } };
          }
          const unitIds = item.mobileUnitIds || [];
          if (prod.trackingType === 'serialized') {
            const mobileGuard = getFeatureRestriction(
              ctx.resolvedFeatures,
              'mobiles.imei_inventory'
            );
            if (mobileGuard) return mobileGuard;
          } else {
            const catalogGuard = getFeatureRestriction(
              ctx.resolvedFeatures,
              'inventory.products_catalog'
            );
            if (catalogGuard) return catalogGuard;
          }
          if (prod.trackingType === 'serialized') {
            if (unitIds.length === 0) {
              return {
                status: 400,
                body: { error: `Serialized phone "${prod.name}" requires exact IMEI unit selection.` },
              };
            }
            if (item.quantity !== unitIds.length) {
              return {
                status: 400,
                body: {
                  error: `Quantity mismatch for "${prod.name}": quantity (${item.quantity}) must match selected IMEI count (${unitIds.length}).`,
                },
              };
            }
          } else if (unitIds.length > 0) {
            return {
              status: 400,
              body: { error: `Quantity-tracked accessory "${prod.name}" cannot attach serialized IMEI IDs.` },
            };
          }

          for (const uid of unitIds) {
            if (requestedUnitIds.has(uid)) {
              return { status: 400, body: { error: 'Duplicate serialized IMEI in cart.' } };
            }
            requestedUnitIds.add(uid);
          }
        }

        if (requestedUnitIds.size > 0) {
          const lockedUnits = await tx
            .select()
            .from(mobileUnits)
            .where(
              and(
                eq(mobileUnits.shopId, ctx.shopId),
                inArray(mobileUnits.id, Array.from(requestedUnitIds))
              )
            )
            .for('update');

          for (const u of lockedUnits) lockedMobileMap.set(u.id, u);

          for (const item of input.items) {
            for (const uid of item.mobileUnitIds || []) {
              const unit = lockedMobileMap.get(uid);
              if (!unit) {
                return { status: 400, body: { error: `Serialized phone unit ${uid} was not found.` } };
              }
              if (unit.productId !== item.productId) {
                return {
                  status: 400,
                  body: { error: `IMEI ${unit.imei} does not belong to product "${item.productName}".` },
                };
              }
              if (unit.status !== 'available') {
                return {
                  status: 409,
                  body: {
                    error: `IMEI ${unit.imei} (${unit.modelName}) is already ${unit.status.toUpperCase()}.`,
                  },
                };
              }
            }
          }
        }

        // Aggregate exact shelf deductions across all lines (using each serialized unit's actual shelfId!)
        const shelfDeductions = new Map<
          string,
          { productId: string; shelfId: string; productName: string; shelfNumber: string; qty: number; isSerialized: boolean }
        >();
        for (let idx = 0; idx < input.items.length; idx++) {
          const item = input.items[idx];
          const authLine = authoritative.lines[idx];
          if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
            for (const uid of item.mobileUnitIds) {
              const unit = lockedMobileMap.get(uid)!;
              const k = `${unit.productId}::${unit.shelfId}`;
              const prev = shelfDeductions.get(k);
              if (prev) prev.qty += 1;
              else {
                shelfDeductions.set(k, {
                  productId: unit.productId,
                  shelfId: unit.shelfId,
                  productName: item.productName,
                  shelfNumber: unit.shelfNumber,
                  qty: 1,
                  isSerialized: true,
                });
              }
            }
          } else {
            const k = `${item.productId}::${item.shelfId}`;
            const prev = shelfDeductions.get(k);
            if (prev) prev.qty += authLine.stockQuantity;
            else {
              shelfDeductions.set(k, {
                productId: item.productId,
                shelfId: item.shelfId,
                productName: item.productName,
                shelfNumber: item.shelfNumber,
                qty: authLine.stockQuantity,
                isSerialized: false,
              });
            }
          }
        }

        const allowNeg = Boolean(shopRow.creditPolicy?.allowNegativeInventory);
        // Lock shelf rows in deterministic key order to prevent deadlocks under concurrent POS checkouts
        const sortedShelfDeductions = Array.from(shelfDeductions.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, val]) => val);
        for (const ded of sortedShelfDeductions) {
          const [loc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, ded.productId),
                eq(inventoryLocations.shelfId, ded.shelfId)
              )
            )
            .for('update')
            .limit(1);

          if (!ded.isSerialized && !allowNeg) {
            const available = loc ? loc.quantity : 0;
            if (available < ded.qty) {
              return {
                status: 400,
                body: {
                  error: `Insufficient stock for ${ded.productName} on ${ded.shelfNumber}. Available: ${available}, Requested: ${ded.qty}.`,
                },
              };
            }
          }
        }

        // Enforce dealer credit limit guardrail (skip all-time balance queries for Walk-in or fully-paid cash bills)
        const limit = Number(dealerRow.creditLimit || 0);
        let currentBalance = 0;
        let projectedBalance = cleanOutstanding;
        if (!dealerRow.isWalkIn && cleanOutstanding > 0 && limit > 0) {
          currentBalance = await computeDealerBalanceTx(tx, ctx.shopId, dealerRow.id);
          projectedBalance = currentBalance + cleanOutstanding;
          if (projectedBalance > limit) {
            if (
              shopRow.creditPolicy?.creditExceededBehavior === 'block' &&
              !canOverrideCreditLimit(ctx)
            ) {
              return {
                status: 403,
                body: {
                  error: `Credit limit exceeded (Rs. ${projectedBalance.toLocaleString()} / Rs. ${limit.toLocaleString()}). Manager or Owner approval required.`,
                },
              };
            }
          }
        }

        // Atomic sequence increment for Invoice Number (and Payment Number if upfront paid)
        const nextInvoiceSeq = shopRow.invoiceSeq + 1;
        const nextPaymentSeq = cleanAmountPaid > 0 ? shopRow.paymentSeq + 1 : shopRow.paymentSeq;
        await tx
          .update(shops)
          .set({ invoiceSeq: nextInvoiceSeq, paymentSeq: nextPaymentSeq, updatedAt: new Date() })
          .where(eq(shops.id, ctx.shopId));

        const now = new Date();
        const timestamp = resolveBusinessTimestamp(input.createdAt, now);
        const timestampFull = formatServerTimestamp(now, true);
        let saleId = makeId('sal');
        if (input.id) {
          const existingSaleId = await tx
            .select({ id: sales.id })
            .from(sales)
            .where(eq(sales.id, input.id))
            .limit(1);
          if (existingSaleId.length === 0) saleId = input.id;
        }
        const invoiceNumber = `INV-${nextInvoiceSeq}`;
        const saleStatus: Sale['status'] =
          cleanAmountPaid >= cleanTotal ? 'paid' : cleanAmountPaid > 0 ? 'partial' : 'outstanding';

        const cleanCustomerName = input.customerName?.trim() || null;
        const cleanCustomerPhone = input.customerPhone?.trim() || null;
        const buyerDisplay = cleanCustomerName
          ? cleanCustomerPhone
            ? `${cleanCustomerName} (${cleanCustomerPhone})`
            : cleanCustomerName
          : cleanCustomerPhone
          ? `${dealerRow.businessName} (${cleanCustomerPhone})`
          : dealerRow.businessName;

        await tx.insert(sales).values({
          id: saleId,
          shopId: ctx.shopId,
          invoiceNumber,
          dealerId: dealerRow.id,
          dealerName: dealerRow.businessName,
          customerName: cleanCustomerName,
          customerPhone: cleanCustomerPhone,
          employeeId: authUser.id,
          employeeName: authUser.name,
          createdAt: timestamp,
          subtotal: recomputedSubtotal,
          discount: cleanDiscount,
          total: cleanTotal,
          amountPaid: cleanAmountPaid,
          outstandingAmount: cleanOutstanding,
          paymentMethod: effectiveSalePaymentMethod,
          paymentBreakdown: effectiveSaleBreakdown ?? null,
          status: saleStatus,
          notes: input.notes || null,
          idempotencyKey: idempotencyKey || makeId('idem'),
          isReversed: false,
        });

        const insertedItems: SaleItem[] = [];
        const saleItemRowsToInsert: Array<typeof saleItems.$inferInsert> = [];
        const mobileUnitUpdates: Array<{ unitIds: string[]; perUnitPrice: number }> = [];

        for (let idx = 0; idx < input.items.length; idx++) {
          const item = input.items[idx];
          const authLine = authoritative.lines[idx];
          const itemId = makeId('sli');
          const imeiSnapshots: MobileUnitSpecSnapshot[] | undefined =
            item.mobileUnitIds && item.mobileUnitIds.length > 0
              ? item.mobileUnitIds
                  .map((uid) => lockedMobileMap.get(uid))
                  .filter((u): u is NonNullable<typeof u> => Boolean(u))
                  .map((u) => ({
                    unitId: u.id,
                    imei: u.imei,
                    phoneType: (u.phoneType || 'iphone') as MobilePhoneType,
                    brandName: u.brandName,
                    ram: u.ram,
                    storage: u.storage,
                    color: u.color,
                    batteryHealth: u.batteryHealth,
                    ptaStatus: u.ptaStatus as PtaStatus,
                    lotNumber: u.lotNumber,
                  }))
              : undefined;

          saleItemRowsToInsert.push({
            id: itemId,
            shopId: ctx.shopId,
            saleId,
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            shelfId: item.shelfId,
            shelfNumber: item.shelfNumber,
            quantity: authLine.stockQuantity,
            unit: item.unit || null,
            unitCount: authLine.billingCount,
            unitPrice: authLine.unitPrice,
            discount: authLine.discount,
            lineTotal: authLine.lineTotal,
            mobileUnitIds: item.mobileUnitIds || null,
            imeisSnapshot: imeiSnapshots || null,
          });

          insertedItems.push({
            id: itemId,
            productId: item.productId,
            productName: item.productName,
            sku: item.sku,
            shelfId: item.shelfId,
            shelfNumber: item.shelfNumber,
            quantity: authLine.stockQuantity,
            unit: item.unit,
            unitCount: authLine.billingCount,
            unitPrice: authLine.unitPrice,
            discount: authLine.discount,
            lineTotal: authLine.lineTotal,
            mobileUnitIds: item.mobileUnitIds,
            imeis: imeiSnapshots,
          });

          if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
            const perUnitPrice = roundPKR(authLine.lineTotal / Math.max(1, item.mobileUnitIds.length));
            mobileUnitUpdates.push({ unitIds: item.mobileUnitIds, perUnitPrice });
          }
        }

        if (saleItemRowsToInsert.length > 0) {
          await tx.insert(saleItems).values(saleItemRowsToInsert);
        }

        for (const upd of mobileUnitUpdates) {
          await tx
            .update(mobileUnits)
            .set({
              status: 'sold',
              soldSaleId: saleId,
              soldInvoiceNumber: invoiceNumber,
              soldToDealerId: dealerRow.id,
              soldToDealerName: buyerDisplay,
              soldAt: timestamp,
              soldPrice: upd.perUnitPrice,
            })
            .where(
              and(
                eq(mobileUnits.shopId, ctx.shopId),
                inArray(mobileUnits.id, upd.unitIds)
              )
            );
        }

        // Deduct exact aggregated shelf quantities (including serialized units' true shelves)
        for (const ded of sortedShelfDeductions) {
          await tx
            .update(inventoryLocations)
            .set({
              quantity: sql`greatest(0, ${inventoryLocations.quantity} - ${ded.qty})`,
              updatedAt: now,
            })
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, ded.productId),
                eq(inventoryLocations.shelfId, ded.shelfId)
              )
            );
        }

        // Low stock alert check per unique product
        for (const prod of productById.values()) {
          const [remAgg] = await tx
            .select({ total: sql<number>`coalesce(sum(${inventoryLocations.quantity}), 0)` })
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, prod.id)
              )
            );
          const remaining = Number(remAgg?.total || 0);
          if (remaining <= prod.minStockLevel) {
            await tx.insert(notifications).values({
              id: makeId('ntf'),
              shopId: ctx.shopId,
              type: 'low_stock',
              title: 'Low Stock Alert',
              message: `${prod.name} is low on stock (${remaining} remaining, Min: ${prod.minStockLevel})`,
              linkUrl: prod.trackingType === 'serialized' ? '/inventory/mobiles' : '/products',
              timestamp,
              read: false,
              severity: 'warning',
            });
          }
        }

        // Auto-create upfront payment record when amountPaid > 0 (preserving client ID if unused)
        let upfrontPayment: Record<string, unknown> | null = null;
        if (cleanAmountPaid > 0) {
          const candidatePayId = input.upfrontPayment?.id || input.upfrontPaymentId;
          let paymentId = makeId('pay');
          if (candidatePayId) {
            const dupPay = await tx
              .select({ id: payments.id })
              .from(payments)
              .where(eq(payments.id, candidatePayId))
              .limit(1);
            if (dupPay.length === 0) paymentId = candidatePayId;
          }
          const paymentNumber = `PAY-${nextPaymentSeq}`;
          const method = effectiveSalePaymentMethod === 'Credit' ? 'Cash' : effectiveSalePaymentMethod;
          await tx.insert(payments).values({
            id: paymentId,
            shopId: ctx.shopId,
            paymentNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanAmountPaid,
            paymentMethod: method,
            paymentBreakdown: effectiveSaleBreakdown ?? null,
            referenceNumber: `INV-DEPOSIT-${invoiceNumber}`,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp,
            notes: `Upfront payment for ${invoiceNumber}`,
            idempotencyKey: `${idempotencyKey || saleId}_pay`,
            isReversed: false,
          });
          await tx.insert(paymentAllocations).values({
            id: makeId('pal'),
            shopId: ctx.shopId,
            paymentId,
            saleId,
            invoiceNumber,
            amount: cleanAmountPaid,
          });
          upfrontPayment = {
            id: paymentId,
            paymentNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanAmountPaid,
            paymentMethod: method,
            paymentBreakdown: effectiveSaleBreakdown,
            referenceNumber: `INV-DEPOSIT-${invoiceNumber}`,
            receivedAt: timestamp,
          };
        }

        if (limit > 0 && projectedBalance > limit) {
          await tx.insert(notifications).values({
            id: makeId('ntf'),
            shopId: ctx.shopId,
            type: 'credit_limit',
            title: 'Credit Limit Alert',
            message: `${dealerRow.businessName} exceeded credit limit (Rs. ${projectedBalance.toLocaleString()} / Rs. ${limit.toLocaleString()})`,
            linkUrl: `/dealers/${dealerRow.id}`,
            timestamp,
            read: false,
            severity: 'danger',
          });
        }

        const imeiNote =
          requestedUnitIds.size > 0 ? ` [${requestedUnitIds.size} IMEI unit(s) sold]` : '';
        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Sale',
          entityId: invoiceNumber,
          summary: `Created Sale #${invoiceNumber} for ${buyerDisplay}, Total: Rs. ${cleanTotal.toLocaleString()}, Paid: Rs. ${cleanAmountPaid.toLocaleString()}${imeiNote}`,
          beforeState: `Outstanding: Rs. ${currentBalance.toLocaleString()}`,
          afterState: `New Outstanding: Rs. ${projectedBalance.toLocaleString()}`,
        });

        return {
          status: 201,
          body: {
            sale: {
              id: saleId,
              invoiceNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              customerName: cleanCustomerName || undefined,
              customerPhone: cleanCustomerPhone || undefined,
              employeeId: authUser.id,
              employeeName: authUser.name,
              createdAt: timestamp,
              items: insertedItems,
              subtotal: recomputedSubtotal,
              discount: cleanDiscount,
              total: cleanTotal,
              amountPaid: cleanAmountPaid,
              outstandingAmount: cleanOutstanding,
              paymentMethod: effectiveSalePaymentMethod,
              paymentBreakdown: effectiveSaleBreakdown,
              status: saleStatus,
              notes: input.notes,
              syncStatus: 'synced',
            },
            changeDue,
            upfrontPayment,
          },
        };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to create sale:', err);
    return res.status(500).json({ error: 'Unable to save sale invoice.' });
  }
});

// ---------------------------------------------------------------------------
// Payments: GET /api/v1/payments & POST /api/v1/payments
// ---------------------------------------------------------------------------
salesPaymentsRouter.get(
  '/payments',
  requireFeature('payments.receipts'),
  async (req: AuthenticatedRequest, res) => {
  try {
    const ctx = req.shopCtx!;
    const db = getDb();
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.shopId, ctx.shopId))
      .orderBy(desc(payments.createdAtTs))
      .limit(500);
    return res.json({
      payments: rows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        paymentBreakdown: p.paymentBreakdown ?? undefined,
      })),
    });
  } catch (err) {
    console.error('Failed to list payments:', err);
    return res.status(500).json({ error: 'Unable to load payments.' });
  }
});

salesPaymentsRouter.post(
  '/payments',
  requireFeature('payments.receipts'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;

  if (!canReceivePayments(ctx)) {
    return res.status(403).json({ error: 'Permission denied: Cannot record dealer payments.' });
  }

  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body, 'payment');
  const parsed = createPaymentSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid payment payload.' });
  }

  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/payments',
      requestBody: parsed.data,
      run: async (tx) => {
        const input = parsed.data;
        const cleanAmount = roundPKR(input.amount);
        if (cleanAmount <= 0) {
          return { status: 400, body: { error: 'Payment amount must be greater than zero.' } };
        }
        const rawPayBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
        if (input.paymentMethod === 'Split' || rawPayBreakdown.length > 0) {
          if (rawPayBreakdown.length === 0) {
            return {
              status: 400,
              body: { error: 'Split payment requires at least one payment mode amount.' },
            };
          }
          if (sumPaymentBreakdown(rawPayBreakdown) !== cleanAmount) {
            return {
              status: 400,
              body: {
                error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawPayBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
              },
            };
          }
        }
        const resolvedPay = resolveEffectivePaymentSelection(
          input.paymentMethod,
          rawPayBreakdown,
          input.referenceNumber
        );

        const [shopRow] = await tx
          .select()
          .from(shops)
          .where(eq(shops.id, ctx.shopId))
          .for('update')
          .limit(1);
        if (!shopRow) throw new Error('Shop workspace not found.');

        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, input.dealerId), eq(dealers.shopId, ctx.shopId)))
          .limit(1);
        if (!dealerRow) {
          return { status: 400, body: { error: 'Selected dealer does not exist.' } };
        }

        // Strictly validate all invoice allocations BEFORE writing payment or updating invoices
        const seenSaleIds = new Set<string>();
        let allocatedSum = 0;
        const lockedAllocSales: Array<{ saleRow: typeof sales.$inferSelect; allocAmt: number }> = [];

        for (const alloc of input.allocations) {
          const allocAmt = roundPKR(alloc.amount);
          if (allocAmt <= 0) {
            return { status: 400, body: { error: 'Each invoice allocation must be greater than zero.' } };
          }
          if (seenSaleIds.has(alloc.saleId)) {
            return { status: 400, body: { error: `Duplicate allocation for invoice ${alloc.invoiceNumber}.` } };
          }
          seenSaleIds.add(alloc.saleId);
          allocatedSum += allocAmt;

          const [saleRow] = await tx
            .select()
            .from(sales)
            .where(and(eq(sales.id, alloc.saleId), eq(sales.shopId, ctx.shopId)))
            .for('update')
            .limit(1);

          if (!saleRow) {
            return { status: 404, body: { error: `Allocated invoice ${alloc.invoiceNumber} was not found.` } };
          }
          if (saleRow.dealerId !== dealerRow.id) {
            return {
              status: 400,
              body: { error: `Invoice ${saleRow.invoiceNumber} does not belong to ${dealerRow.businessName}.` },
            };
          }
          if (saleRow.isReversed) {
            return {
              status: 409,
              body: { error: `Cannot allocate payment to reversed invoice ${saleRow.invoiceNumber}.` },
            };
          }
          if (allocAmt > Number(saleRow.outstandingAmount)) {
            return {
              status: 400,
              body: {
                error: `Allocation for ${saleRow.invoiceNumber} (Rs. ${allocAmt.toLocaleString()}) exceeds its remaining balance (Rs. ${Number(saleRow.outstandingAmount).toLocaleString()}).`,
              },
            };
          }
          lockedAllocSales.push({ saleRow, allocAmt });
        }

        if (allocatedSum > cleanAmount) {
          return {
            status: 400,
            body: {
              error: `Total invoice allocations (Rs. ${allocatedSum.toLocaleString()}) exceed payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
            },
          };
        }

        const nextPaymentSeq = shopRow.paymentSeq + 1;
        await tx
          .update(shops)
          .set({ paymentSeq: nextPaymentSeq, updatedAt: new Date() })
          .where(eq(shops.id, ctx.shopId));

        const now = new Date();
        const timestamp = resolveBusinessTimestamp(input.receivedAt, now);
        let paymentId = makeId('pay');
        if (input.id) {
          const existingPayId = await tx
            .select({ id: payments.id })
            .from(payments)
            .where(eq(payments.id, input.id))
            .limit(1);
          if (existingPayId.length === 0) paymentId = input.id;
        }
        const paymentNumber = `PAY-${nextPaymentSeq}`;

        await tx.insert(payments).values({
          id: paymentId,
          shopId: ctx.shopId,
          paymentNumber,
          dealerId: dealerRow.id,
          dealerName: dealerRow.businessName,
          amount: cleanAmount,
          paymentMethod: resolvedPay.paymentMethod,
          paymentBreakdown: resolvedPay.paymentBreakdown ?? null,
          referenceNumber: resolvedPay.referenceNumber,
          receivedById: authUser.id,
          receivedByName: authUser.name,
          receivedAt: timestamp,
          notes: input.notes,
          idempotencyKey: idempotencyKey || makeId('idem'),
          isReversed: false,
        });

        // Apply verified invoice allocations and update target invoice statuses
        for (const { saleRow, allocAmt } of lockedAllocSales) {
          await tx.insert(paymentAllocations).values({
            id: makeId('pal'),
            shopId: ctx.shopId,
            paymentId,
            saleId: saleRow.id,
            invoiceNumber: saleRow.invoiceNumber,
            amount: allocAmt,
          });

          const newPaid = Math.min(Number(saleRow.total), Number(saleRow.amountPaid) + allocAmt);
          const newOut = Math.max(0, Number(saleRow.total) - newPaid);
          const nextStatus = newOut === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'outstanding';
          await tx
            .update(sales)
            .set({ amountPaid: newPaid, outstandingAmount: newOut, status: nextStatus })
            .where(eq(sales.id, saleRow.id));
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Payment',
          entityId: paymentNumber,
          summary: `Recorded Payment #${paymentNumber} of Rs. ${cleanAmount.toLocaleString()} from ${dealerRow.businessName} via ${formatPaymentBreakdownDetail(resolvedPay.paymentMethod, resolvedPay.paymentBreakdown)}`,
        });

        return {
          status: 201,
          body: {
            payment: {
              id: paymentId,
              paymentNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanAmount,
              paymentMethod: resolvedPay.paymentMethod,
              paymentBreakdown: resolvedPay.paymentBreakdown,
              referenceNumber: resolvedPay.referenceNumber,
              receivedById: authUser.id,
              receivedByName: authUser.name,
              receivedAt: timestamp,
              notes: input.notes,
              allocations: input.allocations,
              syncStatus: 'synced',
            },
          },
        };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to record payment:', err);
    return res.status(500).json({ error: 'Unable to record payment.' });
  }
});

// ---------------------------------------------------------------------------
// Dealer Cash Loans: GET /api/v1/loans & POST /api/v1/loans
// ---------------------------------------------------------------------------
salesPaymentsRouter.get(
  '/loans',
  requireFeature('dealers.cash_loans'),
  async (req: AuthenticatedRequest, res) => {
  try {
    const ctx = req.shopCtx!;
    const db = getDb();
    const rows = await db
      .select()
      .from(dealerLoans)
      .where(eq(dealerLoans.shopId, ctx.shopId))
      .orderBy(desc(dealerLoans.createdAtTs))
      .limit(500);
    return res.json({
      loans: rows.map((l) => ({ ...l, amount: Number(l.amount) })),
    });
  } catch (err) {
    console.error('Failed to list loans:', err);
    return res.status(500).json({ error: 'Unable to load dealer cash loans.' });
  }
});

salesPaymentsRouter.post(
  '/loans',
  requireFeature('dealers.cash_loans'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;

  if (!canDisburseLoans(ctx)) {
    return res
      .status(403)
      .json({ error: 'Unauthorized: Disbursing dealer cash loans requires Manager or Owner privileges.' });
  }

  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body, 'loan');
  const parsed = createLoanSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid cash loan payload.' });
  }

  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/loans',
      requestBody: parsed.data,
      run: async (tx) => {
        const input = parsed.data;
        const cleanAmount = roundPKR(input.amount);

        const [shopRow] = await tx
          .select()
          .from(shops)
          .where(eq(shops.id, ctx.shopId))
          .for('update')
          .limit(1);
        if (!shopRow) throw new Error('Shop workspace not found.');

        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, input.dealerId), eq(dealers.shopId, ctx.shopId)))
          .limit(1);
        if (!dealerRow || dealerRow.isWalkIn) {
          return { status: 400, body: { error: 'Cash loans can only be given to registered dealers.' } };
        }

        const balanceBefore = await computeDealerBalanceTx(tx, ctx.shopId, dealerRow.id);
        const balanceAfter = balanceBefore + cleanAmount;
        const limit = Number(dealerRow.creditLimit || 0);
        if (
          limit > 0 &&
          balanceAfter > limit &&
          shopRow.creditPolicy?.creditExceededBehavior === 'block' &&
          !canOverrideCreditLimit(ctx)
        ) {
          return {
            status: 403,
            body: {
              error: `Cash loan would exceed credit limit (Rs. ${balanceAfter.toLocaleString()} / Rs. ${limit.toLocaleString()}).`,
            },
          };
        }

        const nextLoanSeq = shopRow.loanSeq + 1;
        await tx
          .update(shops)
          .set({ loanSeq: nextLoanSeq, updatedAt: new Date() })
          .where(eq(shops.id, ctx.shopId));

        const now = new Date();
        const timestamp = resolveBusinessTimestamp(input.givenAt, now);
        let loanId = makeId('ln');
        if (input.id) {
          const existingLoanId = await tx
            .select({ id: dealerLoans.id })
            .from(dealerLoans)
            .where(eq(dealerLoans.id, input.id))
            .limit(1);
          if (existingLoanId.length === 0) loanId = input.id;
        }
        const loanNumber = `LN-${nextLoanSeq}`;
        const loanKey = idempotencyKey || makeId('idem');

        await tx.insert(dealerLoans).values({
          id: loanId,
          shopId: ctx.shopId,
          loanNumber,
          dealerId: dealerRow.id,
          dealerName: dealerRow.businessName,
          amount: cleanAmount,
          paymentMethod: input.paymentMethod,
          referenceNumber: input.referenceNumber,
          dueDate: input.dueDate || null,
          notes: input.notes,
          givenById: authUser.id,
          givenByName: authUser.name,
          givenAt: timestamp,
          idempotencyKey: loanKey,
          isReversed: false,
        });

        if (limit > 0 && balanceAfter > limit) {
          await tx.insert(notifications).values({
            id: makeId('ntf'),
            shopId: ctx.shopId,
            type: 'credit_limit',
            title: 'Credit Limit Alert',
            message: `${dealerRow.businessName} balance reached Rs. ${balanceAfter.toLocaleString()} after Loan ${loanNumber} (Limit: Rs. ${limit.toLocaleString()})`,
            linkUrl: `/dealers/${dealerRow.id}`,
            timestamp,
            read: false,
            severity: 'danger',
          });
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Loan',
          entityId: loanNumber,
          summary: `Disbursed Cash Loan #${loanNumber} of Rs. ${cleanAmount.toLocaleString()} to ${dealerRow.businessName} via ${input.paymentMethod}`,
          beforeState: `Balance: Rs. ${balanceBefore.toLocaleString()}`,
          afterState: `New Balance: Rs. ${balanceAfter.toLocaleString()}`,
        });

        return {
          status: 201,
          body: {
            loan: {
              id: loanId,
              loanNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanAmount,
              paymentMethod: input.paymentMethod,
              referenceNumber: input.referenceNumber,
              dueDate: input.dueDate,
              notes: input.notes,
              givenById: authUser.id,
              givenByName: authUser.name,
              givenAt: timestamp,
              idempotencyKey: loanKey,
              syncStatus: 'synced',
            },
          },
        };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to disburse dealer loan:', err);
    return res.status(500).json({ error: 'Unable to record dealer cash loan.' });
  }
});

// ---------------------------------------------------------------------------
// Supplier / Shop Accounts Payable: POST /supplier-purchases & /supplier-payments
// ---------------------------------------------------------------------------
salesPaymentsRouter.post(
  '/supplier-purchases',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;

  if (ctx.role !== 'owner' && ctx.role !== 'manager') {
    return res
      .status(403)
      .json({ error: 'Unauthorized: Recording wholesale supplier purchases requires Owner or Manager privileges.' });
  }

  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body, 'supplierPurchase');
  const parsed = createSupplierPurchaseSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid supplier purchase payload.' });
  }

  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/supplier-purchases',
      requestBody: parsed.data,
      run: async (tx) => {
        const input = parsed.data;
        const cleanTotal = roundPKR(input.totalAmount);
        const cleanInitialPaid = Math.min(cleanTotal, Math.max(0, roundPKR(input.initialPaid || 0)));
        const cleanOwed = Math.max(0, cleanTotal - cleanInitialPaid);
        if (cleanTotal <= 0) {
          return { status: 400, body: { error: 'Purchase amount must be greater than zero.' } };
        }
        const rawSupPurBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
        if (cleanInitialPaid > 0 && (input.paymentMethod === 'Split' || rawSupPurBreakdown.length > 0)) {
          if (rawSupPurBreakdown.length === 0) {
            return {
              status: 400,
              body: { error: 'Split payment requires at least one payment mode amount.' },
            };
          }
          if (sumPaymentBreakdown(rawSupPurBreakdown) !== cleanInitialPaid) {
            return {
              status: 400,
              body: {
                error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPurBreakdown).toLocaleString()}) must equal initial paid amount (Rs. ${cleanInitialPaid.toLocaleString()}).`,
              },
            };
          }
        }
        const resolvedSupPur =
          cleanInitialPaid > 0
            ? resolveEffectivePaymentSelection(
                input.paymentMethod,
                rawSupPurBreakdown,
                input.referenceNumber
              )
            : {
                paymentMethod:
                  input.paymentMethod === 'Split' ? ('Credit' as const) : input.paymentMethod,
                paymentBreakdown: undefined,
                referenceNumber: input.referenceNumber || '',
              };

        const [shopRow] = await tx
          .select()
          .from(shops)
          .where(eq(shops.id, ctx.shopId))
          .for('update')
          .limit(1);
        if (!shopRow) return { status: 404, body: { error: 'Shop not found.' } };

        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, input.dealerId), eq(dealers.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!dealerRow) return { status: 404, body: { error: 'Supplier/shop account not found.' } };

        const now = new Date();
        const timestamp = resolveBusinessTimestamp(input.purchasedAt, now);
        const timestampFull = formatServerTimestamp(now, true);

        const { docNumber: purchaseNumber, nextSeq: nextPurchaseSeq } =
          await resolveUniqueDocumentNumber({
            tx,
            table: supplierPurchases,
            shopIdCol: supplierPurchases.shopId,
            numberCol: supplierPurchases.purchaseNumber,
            shopId: ctx.shopId,
            prefix: 'PUR',
            baseSeq: Number(shopRow.purchaseSeq || 3000),
            candidateNumber: input.purchaseNumber,
          });

        let spayNumber = '';
        let nextSupplierPaySeq = Number(shopRow.supplierPaymentSeq || 6000);
        if (cleanInitialPaid > 0) {
          const resolvedSpayNum = await resolveUniqueDocumentNumber({
            tx,
            table: supplierPayments,
            shopIdCol: supplierPayments.shopId,
            numberCol: supplierPayments.paymentNumber,
            shopId: ctx.shopId,
            prefix: 'SPAY',
            baseSeq: nextSupplierPaySeq,
            candidateNumber: input.upfrontPayment?.paymentNumber || input.upfrontPaymentNumber,
          });
          spayNumber = resolvedSpayNum.docNumber;
          nextSupplierPaySeq = resolvedSpayNum.nextSeq;
        }

        let purchaseId = makeId('spur');
        if (input.id) {
          const dup = await tx
            .select({ id: supplierPurchases.id })
            .from(supplierPurchases)
            .where(eq(supplierPurchases.id, input.id))
            .limit(1);
          if (dup.length === 0) purchaseId = input.id;
        }
        const status: 'paid' | 'partial' | 'unpaid' =
          cleanOwed === 0 ? 'paid' : cleanInitialPaid > 0 ? 'partial' : 'unpaid';
        const effectiveCashSource: 'drawer' | 'external' =
          input.cashSource === 'external' ? 'external' : 'drawer';

        await tx
          .update(shops)
          .set({
            purchaseSeq: nextPurchaseSeq,
            supplierPaymentSeq: nextSupplierPaySeq,
            updatedAt: now,
          })
          .where(eq(shops.id, ctx.shopId));

        if (dealerRow.accountType === 'customer') {
          await tx
            .update(dealers)
            .set({ accountType: 'both', updatedAt: now })
            .where(eq(dealers.id, dealerRow.id));
        }

        await tx.insert(supplierPurchases).values({
          id: purchaseId,
          shopId: ctx.shopId,
          purchaseNumber,
          dealerId: dealerRow.id,
          dealerName: dealerRow.businessName,
          totalAmount: cleanTotal,
          amountPaid: cleanInitialPaid,
          balanceOwed: cleanOwed,
          status,
          paymentMethod: resolvedSupPur.paymentMethod,
          paymentBreakdown: resolvedSupPur.paymentBreakdown ?? null,
          cashSource: effectiveCashSource,
          referenceNumber: resolvedSupPur.referenceNumber,
          lotNumber: input.lotNumber || null,
          itemsSummary: input.itemsSummary || null,
          notes: input.notes || '',
          recordedById: authUser.id,
          recordedByName: authUser.name,
          purchasedAt: timestamp,
          idempotencyKey: idempotencyKey || purchaseId,
          isReversed: false,
        });

        let createdPayment: Record<string, unknown> | undefined;
        if (cleanInitialPaid > 0) {
          const candidateSpayId = input.upfrontPayment?.id || input.upfrontPaymentId;
          let spayId = makeId('spay');
          if (candidateSpayId) {
            const dupSpay = await tx
              .select({ id: supplierPayments.id })
              .from(supplierPayments)
              .where(eq(supplierPayments.id, candidateSpayId))
              .limit(1);
            if (dupSpay.length === 0) spayId = candidateSpayId;
          }
          const method =
            resolvedSupPur.paymentMethod === 'Credit' ? 'Cash' : resolvedSupPur.paymentMethod;
          await tx.insert(supplierPayments).values({
            id: spayId,
            shopId: ctx.shopId,
            paymentNumber: spayNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanInitialPaid,
            paymentMethod: method,
            paymentBreakdown: resolvedSupPur.paymentBreakdown ?? null,
            cashSource: effectiveCashSource,
            referenceNumber: resolvedSupPur.referenceNumber || `PUR-PAID-${purchaseNumber}`,
            paidById: authUser.id,
            paidByName: authUser.name,
            paidAt: timestamp,
            notes: `Initial payment for ${purchaseNumber}${input.notes ? ` · ${input.notes}` : ''}`,
            purchaseId,
            idempotencyKey: `${idempotencyKey || purchaseId}_upfront`,
            isReversed: false,
          });
          await tx.insert(supplierPaymentAllocations).values({
            id: makeId('spal'),
            shopId: ctx.shopId,
            supplierPaymentId: spayId,
            purchaseId,
            purchaseNumber,
            amount: cleanInitialPaid,
          });
          createdPayment = {
            id: spayId,
            paymentNumber: spayNumber,
            dealerId: dealerRow.id,
            dealerName: dealerRow.businessName,
            amount: cleanInitialPaid,
            paymentMethod: method,
            paymentBreakdown: resolvedSupPur.paymentBreakdown,
            cashSource: effectiveCashSource,
            referenceNumber: resolvedSupPur.referenceNumber || `PUR-PAID-${purchaseNumber}`,
            paidById: authUser.id,
            paidByName: authUser.name,
            paidAt: timestamp,
            notes: `Initial payment for ${purchaseNumber}`,
            purchaseId,
            allocations: [{ purchaseId, purchaseNumber, amount: cleanInitialPaid }],
          };
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'SupplierPurchase',
          entityId: purchaseNumber,
          summary: `Recorded stock taken ${purchaseNumber} from ${dealerRow.businessName} (Total: Rs. ${cleanTotal.toLocaleString()}, Paid: Rs. ${cleanInitialPaid.toLocaleString()}, Owed: Rs. ${cleanOwed.toLocaleString()})`,
        });

        return {
          status: 201,
          body: {
            supplierPurchase: {
              id: purchaseId,
              purchaseNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              totalAmount: cleanTotal,
              amountPaid: cleanInitialPaid,
              balanceOwed: cleanOwed,
              status,
              paymentMethod: resolvedSupPur.paymentMethod,
              paymentBreakdown: resolvedSupPur.paymentBreakdown,
              cashSource: effectiveCashSource,
              referenceNumber: resolvedSupPur.referenceNumber,
              lotNumber: input.lotNumber || undefined,
              itemsSummary: input.itemsSummary || undefined,
              notes: input.notes || '',
              recordedById: authUser.id,
              recordedByName: authUser.name,
              purchasedAt: timestamp,
              syncStatus: 'synced',
            },
            ...(createdPayment ? { supplierPayment: createdPayment } : {}),
          },
        };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to record supplier purchase:', err);
    return res.status(500).json({ error: 'Unable to record supplier purchase.' });
  }
});

salesPaymentsRouter.post(
  '/supplier-payments',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;

  if (ctx.role !== 'owner' && ctx.role !== 'manager') {
    return res
      .status(403)
      .json({ error: 'Unauthorized: Paying wholesale supplier balances requires Owner or Manager privileges.' });
  }

  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body, 'supplierPayment');
  const parsed = createSupplierPaymentSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid supplier payment payload.' });
  }

  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/supplier-payments',
      requestBody: parsed.data,
      run: async (tx) => {
        const input = parsed.data;
        const cleanAmount = roundPKR(input.amount);
        if (cleanAmount <= 0) {
          return { status: 400, body: { error: 'Payment amount must be greater than zero.' } };
        }
        const rawSupPayBreakdown = normalizePaymentBreakdown(input.paymentBreakdown);
        if (input.paymentMethod === 'Split' || rawSupPayBreakdown.length > 0) {
          if (rawSupPayBreakdown.length === 0) {
            return {
              status: 400,
              body: { error: 'Split payment requires at least one payment mode amount.' },
            };
          }
          if (sumPaymentBreakdown(rawSupPayBreakdown) !== cleanAmount) {
            return {
              status: 400,
              body: {
                error: `Split payment breakdown (Rs. ${sumPaymentBreakdown(rawSupPayBreakdown).toLocaleString()}) must equal payment amount (Rs. ${cleanAmount.toLocaleString()}).`,
              },
            };
          }
        }
        const resolvedSupPay = resolveEffectivePaymentSelection(
          input.paymentMethod,
          rawSupPayBreakdown,
          input.referenceNumber
        );

        const [shopRow] = await tx
          .select()
          .from(shops)
          .where(eq(shops.id, ctx.shopId))
          .for('update')
          .limit(1);
        if (!shopRow) return { status: 404, body: { error: 'Shop not found.' } };

        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, input.dealerId), eq(dealers.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!dealerRow) return { status: 404, body: { error: 'Supplier/shop account not found.' } };

        const explicitAllocIds =
          input.allocations && input.allocations.length > 0
            ? Array.from(new Set(input.allocations.map((a) => a.purchaseId)))
            : [];

        const openPurchases = await tx
          .select()
          .from(supplierPurchases)
          .where(
            explicitAllocIds.length > 0
              ? and(
                  eq(supplierPurchases.shopId, ctx.shopId),
                  eq(supplierPurchases.dealerId, dealerRow.id),
                  eq(supplierPurchases.isReversed, false),
                  inArray(supplierPurchases.id, explicitAllocIds)
                )
              : and(
                  eq(supplierPurchases.shopId, ctx.shopId),
                  eq(supplierPurchases.dealerId, dealerRow.id),
                  eq(supplierPurchases.isReversed, false),
                  gt(supplierPurchases.balanceOwed, 0)
                )
          )
          .for('update');

        const allocList: Array<{ purchaseRow: typeof supplierPurchases.$inferSelect; amount: number }> = [];
        if (input.allocations && input.allocations.length > 0) {
          let totalAllocated = 0;
          for (const alloc of input.allocations) {
            const found = openPurchases.find((p) => p.id === alloc.purchaseId);
            if (!found) {
              return { status: 404, body: { error: `Purchase ${alloc.purchaseNumber} not found.` } };
            }
            const amt = roundPKR(alloc.amount);
            totalAllocated += amt;
            allocList.push({ purchaseRow: found, amount: amt });
          }
          if (totalAllocated > cleanAmount) {
            return {
              status: 400,
              body: { error: 'Allocated amounts exceed payment amount.' },
            };
          }
        } else {
          // FIFO allocate across oldest open purchase bills
          let remaining = cleanAmount;
          const sortedOpen = [...openPurchases]
            .filter((p) => Number(p.balanceOwed) > 0)
            .sort((a, b) => a.purchasedAt.localeCompare(b.purchasedAt));
          for (const p of sortedOpen) {
            if (remaining <= 0) break;
            const owed = Number(p.balanceOwed);
            const applied = Math.min(remaining, owed);
            if (applied > 0) {
              allocList.push({ purchaseRow: p, amount: applied });
              remaining -= applied;
            }
          }
        }

        const now = new Date();
        const timestamp = resolveBusinessTimestamp(input.paidAt, now);
        const timestampFull = formatServerTimestamp(now, true);
        const effectiveCashSource: 'drawer' | 'external' =
          input.cashSource === 'external' ? 'external' : 'drawer';
        let paymentId = makeId('spay');
        if (input.id) {
          const dup = await tx
            .select({ id: supplierPayments.id })
            .from(supplierPayments)
            .where(eq(supplierPayments.id, input.id))
            .limit(1);
          if (dup.length === 0) paymentId = input.id;
        }
        const { docNumber: paymentNumber, nextSeq } = await resolveUniqueDocumentNumber({
          tx,
          table: supplierPayments,
          shopIdCol: supplierPayments.shopId,
          numberCol: supplierPayments.paymentNumber,
          shopId: ctx.shopId,
          prefix: 'SPAY',
          baseSeq: Number(shopRow.supplierPaymentSeq || 6000),
          candidateNumber: input.paymentNumber,
        });

        await tx
          .update(shops)
          .set({ supplierPaymentSeq: nextSeq, updatedAt: now })
          .where(eq(shops.id, ctx.shopId));

        if (dealerRow.accountType === 'customer') {
          await tx
            .update(dealers)
            .set({ accountType: 'both', updatedAt: now })
            .where(eq(dealers.id, dealerRow.id));
        }

        await tx.insert(supplierPayments).values({
          id: paymentId,
          shopId: ctx.shopId,
          paymentNumber,
          dealerId: dealerRow.id,
          dealerName: dealerRow.businessName,
          amount: cleanAmount,
          paymentMethod: resolvedSupPay.paymentMethod,
          paymentBreakdown: resolvedSupPay.paymentBreakdown ?? null,
          cashSource: effectiveCashSource,
          referenceNumber: resolvedSupPay.referenceNumber,
          paidById: authUser.id,
          paidByName: authUser.name,
          paidAt: timestamp,
          notes: input.notes || '',
          idempotencyKey: idempotencyKey || paymentId,
          isReversed: false,
        });

        const responseAllocations: SupplierPaymentAllocation[] = [];
        for (const item of allocList) {
          const newPaid = Math.min(
            Number(item.purchaseRow.totalAmount),
            Number(item.purchaseRow.amountPaid) + item.amount
          );
          const newOwed = Math.max(0, Number(item.purchaseRow.totalAmount) - newPaid);
          const nextStatus = newOwed === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
          await tx
            .update(supplierPurchases)
            .set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus })
            .where(eq(supplierPurchases.id, item.purchaseRow.id));
          await tx.insert(supplierPaymentAllocations).values({
            id: makeId('spal'),
            shopId: ctx.shopId,
            supplierPaymentId: paymentId,
            purchaseId: item.purchaseRow.id,
            purchaseNumber: item.purchaseRow.purchaseNumber,
            amount: item.amount,
          });
          responseAllocations.push({
            purchaseId: item.purchaseRow.id,
            purchaseNumber: item.purchaseRow.purchaseNumber,
            amount: item.amount,
          });
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'SupplierPayment',
          entityId: paymentNumber,
          summary: `Paid Rs. ${cleanAmount.toLocaleString()} (${paymentNumber}) to ${dealerRow.businessName} via ${formatPaymentBreakdownDetail(resolvedSupPay.paymentMethod, resolvedSupPay.paymentBreakdown)}${getCashPortionFromPayment(resolvedSupPay.paymentMethod, cleanAmount, resolvedSupPay.paymentBreakdown) > 0 ? ` (${effectiveCashSource === 'external' ? 'Safe/Bank' : 'Counter Drawer'})` : ''}`,
        });

        return {
          status: 201,
          body: {
            supplierPayment: {
              id: paymentId,
              paymentNumber,
              dealerId: dealerRow.id,
              dealerName: dealerRow.businessName,
              amount: cleanAmount,
              paymentMethod: resolvedSupPay.paymentMethod,
              paymentBreakdown: resolvedSupPay.paymentBreakdown,
              cashSource: effectiveCashSource,
              referenceNumber: resolvedSupPay.referenceNumber,
              paidById: authUser.id,
              paidByName: authUser.name,
              paidAt: timestamp,
              notes: input.notes || '',
              allocations: responseAllocations,
              syncStatus: 'synced',
            },
          },
        };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to record supplier payment:', err);
    return res.status(500).json({ error: 'Unable to record supplier payment.' });
  }
});

const EDITABLE_PAYMENT_METHODS = [
  'Cash',
  'Bank Transfer',
  'Easypaisa',
  'JazzCash',
  'Cheque',
] as const;
type EditablePaymentMethod = (typeof EDITABLE_PAYMENT_METHODS)[number];

const isEditablePaymentMethod = (val: unknown): val is EditablePaymentMethod =>
  typeof val === 'string' &&
  (EDITABLE_PAYMENT_METHODS as readonly string[]).includes(val);

async function applyRegisterCashDeltaInTx(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  shopId: string,
  txDate: string,
  cashDelta: number,
  bucket: 'sale' | 'payment'
) {
  if (!txDate || cashDelta === 0) return [];
  const regs = await tx
    .select()
    .from(dailyRegisters)
    .where(and(eq(dailyRegisters.shopId, shopId), gte(dailyRegisters.businessDate, txDate)))
    .orderBy(asc(dailyRegisters.businessDate))
    .for('update');

  const updated: Array<{
    id: string;
    businessDate: string;
    openingCash: number;
    cashSalesTotal: number;
    cashPaymentsReceived: number;
    expectedClosingCash: number;
    actualClosingCash: number | null;
  }> = [];

  for (const reg of regs) {
    if (reg.businessDate === txDate) {
      const nextCashSales =
        bucket === 'sale'
          ? Math.max(0, Number(reg.cashSalesTotal || 0) + cashDelta)
          : Number(reg.cashSalesTotal || 0);
      const nextCashPayments =
        bucket === 'payment'
          ? Math.max(0, Number(reg.cashPaymentsReceived || 0) + cashDelta)
          : Number(reg.cashPaymentsReceived || 0);
      const nextExpected = Math.max(0, Number(reg.expectedClosingCash || 0) + cashDelta);
      const nextActual =
        reg.status === 'closed' && reg.actualClosingCash !== null
          ? Math.max(0, Number(reg.actualClosingCash) + cashDelta)
          : reg.actualClosingCash;

      await tx
        .update(dailyRegisters)
        .set({
          cashSalesTotal: nextCashSales,
          cashPaymentsReceived: nextCashPayments,
          expectedClosingCash: nextExpected,
          actualClosingCash: nextActual,
        })
        .where(and(eq(dailyRegisters.id, reg.id), eq(dailyRegisters.shopId, shopId)));

      updated.push({
        id: reg.id,
        businessDate: reg.businessDate,
        openingCash: Number(reg.openingCash || 0),
        cashSalesTotal: nextCashSales,
        cashPaymentsReceived: nextCashPayments,
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual === null ? null : Number(nextActual),
      });
    } else {
      // Carry forward the cash correction to subsequent days' opening & closing cash
      const nextOpening = Math.max(0, Number(reg.openingCash || 0) + cashDelta);
      const nextExpected = Math.max(0, Number(reg.expectedClosingCash || 0) + cashDelta);
      const nextActual =
        reg.status === 'closed' && reg.actualClosingCash !== null
          ? Math.max(0, Number(reg.actualClosingCash) + cashDelta)
          : reg.actualClosingCash;

      await tx
        .update(dailyRegisters)
        .set({
          openingCash: nextOpening,
          expectedClosingCash: nextExpected,
          actualClosingCash: nextActual,
        })
        .where(and(eq(dailyRegisters.id, reg.id), eq(dailyRegisters.shopId, shopId)));

      updated.push({
        id: reg.id,
        businessDate: reg.businessDate,
        openingCash: nextOpening,
        cashSalesTotal: Number(reg.cashSalesTotal || 0),
        cashPaymentsReceived: Number(reg.cashPaymentsReceived || 0),
        expectedClosingCash: nextExpected,
        actualClosingCash: nextActual === null ? null : Number(nextActual),
      });
    }
  }
  return updated;
}

salesPaymentsRouter.patch('/payments/:id/payment-method', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;
  if (!canReverseTransactions(ctx)) {
    return res
      .status(403)
      .json({ error: 'Only Owner or authorized Manager can change payment mode.' });
  }

  const paymentId = String(req.params.id || '').trim();
  const newMethod = req.body?.paymentMethod;
  const referenceNumber =
    typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim() : undefined;

  if (!paymentId || !isEditablePaymentMethod(newMethod)) {
    return res.status(400).json({ error: 'Invalid payment mode selected.' });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const timestampFull = formatServerTimestamp(new Date(), true);

    const outcome = await db.transaction(async (tx) => {
      const [payRow] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.shopId, ctx.shopId)))
        .for('update');

      if (!payRow) return { status: 404 as const, body: { error: 'Payment not found.' } };
      if (payRow.isReversed) {
        return {
          status: 400 as const,
          body: { error: 'Cannot change payment mode of a reversed receipt.' },
        };
      }

      const amount = Number(payRow.amount || 0);
      const oldMethod = payRow.paymentMethod;
      const oldCash = getCashPortionFromPayment(oldMethod, amount, payRow.paymentBreakdown || undefined);
      const newCash = newMethod === 'Cash' ? amount : 0;
      const cashDelta = roundPKR(newCash - oldCash);
      const nextRef = referenceNumber !== undefined ? referenceNumber : payRow.referenceNumber || '';
      const nextBreakdown = [
        { paymentMethod: newMethod, amount, ...(nextRef ? { referenceNumber: nextRef } : {}) },
      ];

      await tx
        .update(payments)
        .set({
          paymentMethod: newMethod,
          paymentBreakdown: nextBreakdown,
          referenceNumber: nextRef,
        })
        .where(and(eq(payments.id, payRow.id), eq(payments.shopId, ctx.shopId)));

      // Sync linked upfront sale if this payment settled it on the same day
      const allocs = await tx
        .select()
        .from(paymentAllocations)
        .where(and(eq(paymentAllocations.paymentId, payRow.id), eq(paymentAllocations.shopId, ctx.shopId)));

      const payDate = String(payRow.receivedAt || '').slice(0, 10);
      const updatedSaleIds: string[] = [];
      let isUpfrontPosPayment = false;

      for (const al of allocs) {
        const [saleRow] = await tx
          .select()
          .from(sales)
          .where(and(eq(sales.id, al.saleId), eq(sales.shopId, ctx.shopId)))
          .for('update');
        if (!saleRow || saleRow.isReversed) continue;
        const saleDate = String(saleRow.createdAt || '').slice(0, 10);
        if (saleDate === payDate && Number(saleRow.amountPaid || 0) === amount) {
          isUpfrontPosPayment = true;
          await tx
            .update(sales)
            .set({
              paymentMethod: newMethod,
              paymentBreakdown: nextBreakdown,
            })
            .where(and(eq(sales.id, saleRow.id), eq(sales.shopId, ctx.shopId)));
          updatedSaleIds.push(saleRow.id);
        }
      }

      const updatedRegisters = await applyRegisterCashDeltaInTx(
        tx,
        ctx.shopId,
        payDate,
        cashDelta,
        isUpfrontPosPayment ? 'sale' : 'payment'
      );

      await tx.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: ctx.shopId,
        timestamp: timestampFull,
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: 'Updated',
        entityType: 'Payment',
        entityId: payRow.paymentNumber,
        summary: `Changed payment mode for ${payRow.paymentNumber} (${payRow.dealerName}) from ${oldMethod} to ${newMethod} (Rs. ${amount.toLocaleString()})`,
      });

      return {
        status: 200 as const,
        body: {
          success: true,
          payment: {
            id: payRow.id,
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown,
            referenceNumber: nextRef,
          },
          updatedSaleIds,
          updatedRegisters,
          cashDelta,
        },
      };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Failed to update payment method:', err);
    return res.status(500).json({ error: 'Unable to update payment mode.' });
  }
});

salesPaymentsRouter.patch('/sales/:id/payment-method', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;
  if (!canReverseTransactions(ctx)) {
    return res
      .status(403)
      .json({ error: 'Only Owner or authorized Manager can change payment mode.' });
  }

  const saleId = String(req.params.id || '').trim();
  const newMethod = req.body?.paymentMethod;
  const referenceNumber =
    typeof req.body?.referenceNumber === 'string' ? req.body.referenceNumber.trim() : undefined;

  if (!saleId || !isEditablePaymentMethod(newMethod)) {
    return res.status(400).json({ error: 'Invalid payment mode selected.' });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const timestampFull = formatServerTimestamp(new Date(), true);

    const outcome = await db.transaction(async (tx) => {
      const [saleRow] = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, saleId), eq(sales.shopId, ctx.shopId)))
        .for('update');

      if (!saleRow) return { status: 404 as const, body: { error: 'Sale not found.' } };
      if (saleRow.isReversed) {
        return {
          status: 400 as const,
          body: { error: 'Cannot change payment mode of a cancelled bill.' },
        };
      }

      const paidAmount = Number(saleRow.amountPaid || 0);
      if (paidAmount <= 0) {
        return {
          status: 400 as const,
          body: { error: 'Unpaid credit bill has no collected payment to switch.' },
        };
      }

      const oldMethod = saleRow.paymentMethod;
      const oldCash = getCashPortionFromPayment(
        oldMethod,
        paidAmount,
        saleRow.paymentBreakdown || undefined
      );
      const newCash = newMethod === 'Cash' ? paidAmount : 0;
      const cashDelta = roundPKR(newCash - oldCash);
      const nextBreakdown = [
        {
          paymentMethod: newMethod,
          amount: paidAmount,
          ...(referenceNumber ? { referenceNumber } : {}),
        },
      ];

      await tx
        .update(sales)
        .set({
          paymentMethod: newMethod,
          paymentBreakdown: nextBreakdown,
        })
        .where(and(eq(sales.id, saleRow.id), eq(sales.shopId, ctx.shopId)));

      // Also update linked upfront payment record (same day, active) if present
      const saleDate = String(saleRow.createdAt || '').slice(0, 10);
      const allocs = await tx
        .select()
        .from(paymentAllocations)
        .where(and(eq(paymentAllocations.saleId, saleRow.id), eq(paymentAllocations.shopId, ctx.shopId)));

      const updatedPaymentIds: string[] = [];
      for (const al of allocs) {
        const [payRow] = await tx
          .select()
          .from(payments)
          .where(and(eq(payments.id, al.paymentId), eq(payments.shopId, ctx.shopId)))
          .for('update');
        if (!payRow || payRow.isReversed) continue;
        const payDate = String(payRow.receivedAt || '').slice(0, 10);
        if (payDate === saleDate && Number(payRow.amount || 0) === paidAmount) {
          await tx
            .update(payments)
            .set({
              paymentMethod: newMethod,
              paymentBreakdown: nextBreakdown,
              ...(referenceNumber !== undefined ? { referenceNumber } : {}),
            })
            .where(and(eq(payments.id, payRow.id), eq(payments.shopId, ctx.shopId)));
          updatedPaymentIds.push(payRow.id);
        }
      }

      const updatedRegisters = await applyRegisterCashDeltaInTx(
        tx,
        ctx.shopId,
        saleDate,
        cashDelta,
        'sale'
      );

      await tx.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: ctx.shopId,
        timestamp: timestampFull,
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: 'Updated',
        entityType: 'Sale',
        entityId: saleRow.invoiceNumber,
        summary: `Changed payment mode for ${saleRow.invoiceNumber} (${saleRow.dealerName}) from ${oldMethod} to ${newMethod} (Rs. ${paidAmount.toLocaleString()})`,
      });

      return {
        status: 200 as const,
        body: {
          success: true,
          sale: {
            id: saleRow.id,
            paymentMethod: newMethod,
            paymentBreakdown: nextBreakdown,
          },
          updatedPaymentIds,
          updatedRegisters,
          cashDelta,
        },
      };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Failed to update sale payment method:', err);
    return res.status(500).json({ error: 'Unable to update bill payment mode.' });
  }
});

salesPaymentsRouter.patch(
  '/sales/:id/return-items',
  requireFeature('sales.reversals'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (!canReverseTransactions(ctx)) {
      return res
        .status(403)
        .json({ error: 'Only Owner or authorized Manager can process item returns.' });
    }

    const saleId = String(req.params.id || '').trim();
    const rawReturns = Array.isArray(req.body?.returns) ? req.body.returns : [];
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim()
        : 'Partial item return';
    const refundMethod: EditablePaymentMethod = isEditablePaymentMethod(req.body?.refundMethod)
      ? req.body.refundMethod
      : 'Cash';
    const refundReference =
      typeof req.body?.refundReference === 'string' ? req.body.refundReference.trim() : '';

    const returnMap = new Map<string, number>();
    for (const r of rawReturns) {
      const itemId = typeof r?.saleItemId === 'string' ? r.saleItemId.trim() : '';
      const qty = Math.floor(Number(r?.returnQuantity) || 0);
      if (itemId && qty > 0) {
        returnMap.set(itemId, (returnMap.get(itemId) || 0) + qty);
      }
    }

    if (!saleId || returnMap.size === 0) {
      return res.status(400).json({ error: 'Select at least one item quantity to return.' });
    }

    try {
      await ensureRuntimeSchema();
      const db = getDb();
      const now = new Date();
      const timestamp = formatServerTimestamp(now, false);
      const timestampFull = formatServerTimestamp(now, true);

      const outcome = await db.transaction(async (tx) => {
        const [saleRow] = await tx
          .select()
          .from(sales)
          .where(and(eq(sales.id, saleId), eq(sales.shopId, ctx.shopId)))
          .for('update')
          .limit(1);

        if (!saleRow) return { status: 404 as const, body: { error: 'Bill not found.' } };
        if (saleRow.isReversed) {
          return {
            status: 400 as const,
            body: { error: 'Cannot return items from a cancelled bill.' },
          };
        }

        const itemRows = await tx
          .select()
          .from(saleItems)
          .where(and(eq(saleItems.saleId, saleRow.id), eq(saleItems.shopId, ctx.shopId)))
          .for('update');

        if (itemRows.length === 0) {
          return { status: 400 as const, body: { error: 'This bill has no items.' } };
        }

        // Validate requested return quantities
        let totalUnitsReturned = 0;
        let totalUnitsRemaining = 0;
        for (const item of itemRows) {
          const reqQty = returnMap.get(item.id) || 0;
          if (reqQty > item.quantity) {
            return {
              status: 400 as const,
              body: {
                error: `Return quantity (${reqQty}) exceeds sold quantity (${item.quantity}) for ${item.productName}.`,
              },
            };
          }
          totalUnitsReturned += reqQty;
          totalUnitsRemaining += item.quantity - reqQty;
        }

        if (totalUnitsReturned === 0) {
          return { status: 400 as const, body: { error: 'No matching items selected for return.' } };
        }
        if (totalUnitsRemaining === 0) {
          return {
            status: 400 as const,
            body: { error: 'Returning all items requires Cancel Bill (Full Reversal).' },
          };
        }

        // Load fallback shelf in case an item's original shelf was deleted
        const [fallbackShelf] = await tx
          .select()
          .from(shelves)
          .where(eq(shelves.shopId, ctx.shopId))
          .limit(1);

        const returnedSummaryParts: string[] = [];
        const updatedItemsResponse: SaleItem[] = [];
        const restoredMobileUnitIds: string[] = [];
        let newSubtotal = 0;

        for (const item of itemRows) {
          const retQty = returnMap.get(item.id) || 0;
          if (retQty === 0) {
            newSubtotal += Number(item.lineTotal || 0);
            updatedItemsResponse.push({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: item.quantity,
              unit: (item.unit as SaleItem['unit']) || 'piece',
              unitCount: item.unitCount ?? item.quantity,
              unitPrice: Number(item.unitPrice || 0),
              discount: Number(item.discount || 0),
              lineTotal: Number(item.lineTotal || 0),
              mobileUnitIds: item.mobileUnitIds ?? undefined,
              imeis: item.imeisSnapshot ?? undefined,
            });
            continue;
          }

          returnedSummaryParts.push(`${retQty}x ${item.productName}`);
          const remQty = item.quantity - retQty;

          // Restore stock to original shelf (or fallback shelf if original was removed)
          const [shelfExists] = item.shelfId
            ? await tx
                .select()
                .from(shelves)
                .where(and(eq(shelves.id, item.shelfId), eq(shelves.shopId, ctx.shopId)))
                .limit(1)
            : [];
          const restoreShelfId = shelfExists?.id || fallbackShelf?.id || '';
          const restoreShelfNumber = shelfExists?.shelfNumber || fallbackShelf?.shelfNumber || item.shelfNumber;

          if (restoreShelfId) {
            const [loc] = await tx
              .select()
              .from(inventoryLocations)
              .where(
                and(
                  eq(inventoryLocations.shopId, ctx.shopId),
                  eq(inventoryLocations.productId, item.productId),
                  eq(inventoryLocations.shelfId, restoreShelfId)
                )
              )
              .for('update')
              .limit(1);

            if (loc) {
              await tx
                .update(inventoryLocations)
                .set({ quantity: loc.quantity + retQty, updatedAt: now })
                .where(eq(inventoryLocations.id, loc.id));
            } else {
              await tx.insert(inventoryLocations).values({
                id: makeId('inv'),
                shopId: ctx.shopId,
                productId: item.productId,
                shelfId: restoreShelfId,
                shelfNumber: restoreShelfNumber,
                quantity: retQty,
              });
            }
          }

          // Restore serialized mobile unit(s) if applicable
          const itemMobileIds = Array.isArray(item.mobileUnitIds) ? item.mobileUnitIds : [];
          const itemImeis = Array.isArray(item.imeisSnapshot) ? item.imeisSnapshot : [];
          const returnedUnitIds = itemMobileIds.slice(remQty);
          const remainingUnitIds = itemMobileIds.slice(0, remQty);
          const remainingImeis = itemImeis.slice(0, remQty);

          if (returnedUnitIds.length > 0) {
            await tx
              .update(mobileUnits)
              .set({
                status: 'available',
                soldAt: null,
                soldPrice: null,
                soldToDealerId: null,
                soldToDealerName: null,
                soldInvoiceNumber: null,
              })
              .where(and(eq(mobileUnits.shopId, ctx.shopId), inArray(mobileUnits.id, returnedUnitIds)));
            restoredMobileUnitIds.push(...returnedUnitIds);
          }

          if (remQty === 0) {
            await tx
              .delete(saleItems)
              .where(and(eq(saleItems.id, item.id), eq(saleItems.shopId, ctx.shopId)));
          } else {
            const oldLineTotal = Number(item.lineTotal || 0);
            const oldDiscount = Number(item.discount || 0);
            const ratio = remQty / item.quantity;
            const nextLineTotal = roundPKR(oldLineTotal * ratio);
            const nextItemDiscount = roundPKR(oldDiscount * ratio);
            const nextUnitCount =
              item.unitCount && item.quantity > 0
                ? Math.max(1, Math.round(item.unitCount * ratio))
                : remQty;

            await tx
              .update(saleItems)
              .set({
                quantity: remQty,
                unitCount: nextUnitCount,
                discount: nextItemDiscount,
                lineTotal: nextLineTotal,
                mobileUnitIds: remainingUnitIds.length > 0 ? remainingUnitIds : null,
                imeisSnapshot: remainingImeis.length > 0 ? remainingImeis : null,
              })
              .where(and(eq(saleItems.id, item.id), eq(saleItems.shopId, ctx.shopId)));

            newSubtotal += nextLineTotal;
            updatedItemsResponse.push({
              id: item.id,
              productId: item.productId,
              productName: item.productName,
              sku: item.sku,
              shelfId: item.shelfId,
              shelfNumber: item.shelfNumber,
              quantity: remQty,
              unit: (item.unit as SaleItem['unit']) || 'piece',
              unitCount: nextUnitCount,
              unitPrice: Number(item.unitPrice || 0),
              discount: nextItemDiscount,
              lineTotal: nextLineTotal,
              mobileUnitIds: remainingUnitIds.length > 0 ? remainingUnitIds : undefined,
              imeis: remainingImeis.length > 0 ? remainingImeis : undefined,
            });
          }
        }

        const oldTotal = Number(saleRow.total || 0);
        const oldDiscount = Number(saleRow.discount || 0);
        const oldAmountPaid = Number(saleRow.amountPaid || 0);
        const nextDiscount = Math.min(oldDiscount, newSubtotal);
        const nextTotal = Math.max(0, roundPKR(newSubtotal - nextDiscount));
        const returnCredit = Math.max(0, roundPKR(oldTotal - nextTotal));
        const refundAmount = Math.max(0, roundPKR(oldAmountPaid - nextTotal));
        const nextAmountPaid = Math.min(oldAmountPaid, nextTotal);
        const nextOutstanding = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
        const nextStatus: Sale['status'] =
          nextOutstanding === 0 ? 'paid' : nextAmountPaid > 0 ? 'partial' : 'outstanding';

        const nextSaleBreakdown =
          refundAmount > 0 && saleRow.paymentBreakdown
            ? adjustPaymentBreakdownToAppliedAmount(
                saleRow.paymentBreakdown,
                nextAmountPaid
              )
            : saleRow.paymentBreakdown;

        const returnNote = `[Return: ${returnedSummaryParts.join(', ')} (-Rs. ${returnCredit.toLocaleString()}) · ${reason}]`;
        const nextNotes = saleRow.notes ? `${saleRow.notes} | ${returnNote}` : returnNote;

        await tx
          .update(sales)
          .set({
            subtotal: newSubtotal,
            discount: nextDiscount,
            total: nextTotal,
            amountPaid: nextAmountPaid,
            outstandingAmount: nextOutstanding,
            status: nextStatus,
            paymentBreakdown: nextSaleBreakdown ?? null,
            notes: nextNotes,
          })
          .where(and(eq(sales.id, saleRow.id), eq(sales.shopId, ctx.shopId)));

        // Record today-dated refund voucher when customer had paid more than new bill total.
        // Historical / closed registers and original receipts remain 100% locked & intact.
        let refundPaymentRecord: Record<string, unknown> | null = null;
        if (refundAmount > 0) {
          const refundPayId = makeId('pay');
          const refundNumber = `REF-${String(Date.now()).slice(-6)}`;
          const refText = refundReference || `REFUND-${saleRow.invoiceNumber}`;
          const refundNotes = `Refund for return on ${saleRow.invoiceNumber}: ${returnedSummaryParts.join(', ')} (${reason})`;

          await tx.insert(payments).values({
            id: refundPayId,
            shopId: ctx.shopId,
            paymentNumber: refundNumber,
            dealerId: saleRow.dealerId,
            dealerName: saleRow.dealerName,
            amount: -refundAmount,
            paymentMethod: refundMethod,
            paymentBreakdown: null,
            referenceNumber: refText,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp,
            notes: refundNotes,
            idempotencyKey: refundPayId,
            isReversed: false,
          });

          refundPaymentRecord = {
            id: refundPayId,
            paymentNumber: refundNumber,
            dealerId: saleRow.dealerId,
            dealerName: saleRow.dealerName,
            amount: -refundAmount,
            paymentMethod: refundMethod,
            referenceNumber: refText,
            receivedById: authUser.id,
            receivedByName: authUser.name,
            receivedAt: timestamp,
            notes: refundNotes,
            allocations: [],
            syncStatus: 'synced',
          };
        }

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Updated',
          entityType: 'Sale',
          entityId: saleRow.invoiceNumber,
          summary: `Returned ${returnedSummaryParts.join(', ')} from ${saleRow.invoiceNumber} (${saleRow.dealerName}). Bill: Rs. ${oldTotal.toLocaleString()} -> Rs. ${nextTotal.toLocaleString()}${refundAmount > 0 ? ` (Refund: Rs. ${refundAmount.toLocaleString()} via ${refundMethod})` : ''}. Reason: ${reason}`,
        });

        return {
          status: 200 as const,
          body: {
            success: true,
            sale: {
              id: saleRow.id,
              subtotal: newSubtotal,
              discount: nextDiscount,
              total: nextTotal,
              amountPaid: nextAmountPaid,
              outstandingAmount: nextOutstanding,
              status: nextStatus,
              paymentBreakdown: nextSaleBreakdown ?? undefined,
              notes: nextNotes,
              items: updatedItemsResponse,
            },
            returnCredit,
            refundAmount,
            refundPayment: refundPaymentRecord,
            restoredMobileUnitIds,
          },
        };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Failed to process partial sale return:', err);
      return res.status(500).json({ error: 'Unable to process item return.' });
    }
  }
);
