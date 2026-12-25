import { Router } from 'express';
import { and, desc, eq, gte, inArray, or } from 'drizzle-orm';
import { ensureRuntimeSchema, getDb } from '../../../db/index.ts';
import { parseHistoryWindowDays } from './scalableReadRoutes.ts';
import {
  auditLogs,
  brands,
  categories,
  dailyRegisters,
  dealerLoans,
  dealers,
  expenses,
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
  shopInvitations,
  shopMemberships,
  shops,
  stockAdjustments,
  stockMovements,
  supplierPaymentAllocations,
  supplierPayments,
  supplierPurchases,
  users,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canViewFinancials,
  canViewProfit,
  formatServerDate,
  isRequestPlatformAdmin,
  isShopFeatureEnabled,
  makeInitials,
  redactCost,
} from '../../auth.ts';
import type {
  MobilePhoneType,
  PaymentAllocation,
  PtaStatus,
  Sale,
  SaleItem,
  SupplierPaymentAllocation,
  UserRole,
} from '../../../types/index.ts';

function chunkIds(ids: string[], size = 500): string[][] {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

export const bootstrapRouter = Router();
bootstrapRouter.get('/bootstrap', async (req: AuthenticatedRequest, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx!;
    const db = getDb();
    const requestedDays = parseHistoryWindowDays(req.query.historyDays);
    // Default to today's 24h operational window (1 day) and cap at 90 days; older history loads 20-per-page via server pagination
    const historyDays = Math.min(90, requestedDays ?? 1);
    const cutoffTs = new Date(Date.now() - historyDays * 24 * 60 * 60 * 1000);

    const showFinancials = canViewFinancials(ctx);
    const mobilesEnabled = isShopFeatureEnabled(ctx, 'mobiles.imei_inventory');
    const dailyRegisterEnabled = isShopFeatureEnabled(ctx, 'sales.history') || isShopFeatureEnabled(ctx, 'dashboard.overview');
    const expensesEnabled = isShopFeatureEnabled(ctx, 'expenses.management');
    const supplierPayablesEnabled = isShopFeatureEnabled(ctx, 'dealers.credit_ledger') || isShopFeatureEnabled(ctx, 'dealers.directory');
    const dealerLoansEnabled = isShopFeatureEnabled(ctx, 'dealers.cash_loans') || isShopFeatureEnabled(ctx, 'dealers.credit_ledger');
    const ownerCapitalEnabled = isShopFeatureEnabled(ctx, 'cash.owner_drawings');

    const [
      shopRowList,
      dealerRows,
      categoryRows,
      brandRows,
      shelfRows,
      productRows,
      invLocRows,
      mobileRows,
      saleRows,
      paymentRows,
      loanRows,
      supplierPurchaseRows,
      supplierPaymentRows,
      movementRows,
      adjustmentRows,
      auditRows,
      notifRows,
      memberRows,
      inviteRows,
      dailyRegisterRows,
      expenseRows,
      ownerCapitalRows,
    ] = await Promise.all([
      db.select().from(shops).where(eq(shops.id, ctx.shopId)).limit(1),
      db.select().from(dealers).where(eq(dealers.shopId, ctx.shopId)),
      db.select().from(categories).where(eq(categories.shopId, ctx.shopId)),
      db.select().from(brands).where(eq(brands.shopId, ctx.shopId)),
      db.select().from(shelves).where(eq(shelves.shopId, ctx.shopId)),
      db.select().from(products).where(eq(products.shopId, ctx.shopId)),
      db.select().from(inventoryLocations).where(eq(inventoryLocations.shopId, ctx.shopId)),
      mobilesEnabled
        ? db
            .select()
            .from(mobileUnits)
            .where(
              and(
                eq(mobileUnits.shopId, ctx.shopId),
                or(eq(mobileUnits.status, 'available'), gte(mobileUnits.createdAt, cutoffTs))
              )
            )
            .orderBy(desc(mobileUnits.createdAt))
            .limit(1500)
        : Promise.resolve([]),
      db
        .select()
        .from(sales)
        .where(and(eq(sales.shopId, ctx.shopId), gte(sales.createdAtTs, cutoffTs)))
        .orderBy(desc(sales.createdAtTs))
        .limit(500),
      db
        .select()
        .from(payments)
        .where(and(eq(payments.shopId, ctx.shopId), gte(payments.createdAtTs, cutoffTs)))
        .orderBy(desc(payments.createdAtTs))
        .limit(500),
      dealerLoansEnabled
        ? db
            .select()
            .from(dealerLoans)
            .where(and(eq(dealerLoans.shopId, ctx.shopId), gte(dealerLoans.createdAtTs, cutoffTs)))
            .orderBy(desc(dealerLoans.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
      supplierPayablesEnabled && showFinancials
        ? db
            .select()
            .from(supplierPurchases)
            .where(
              and(
                eq(supplierPurchases.shopId, ctx.shopId),
                gte(supplierPurchases.createdAtTs, cutoffTs)
              )
            )
            .orderBy(desc(supplierPurchases.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
      supplierPayablesEnabled && showFinancials
        ? db
            .select()
            .from(supplierPayments)
            .where(
              and(
                eq(supplierPayments.shopId, ctx.shopId),
                gte(supplierPayments.createdAtTs, cutoffTs)
              )
            )
            .orderBy(desc(supplierPayments.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
      db
        .select()
        .from(stockMovements)
        .where(and(eq(stockMovements.shopId, ctx.shopId), gte(stockMovements.createdAtTs, cutoffTs)))
        .orderBy(desc(stockMovements.createdAtTs))
        .limit(300),
      showFinancials
        ? db
            .select()
            .from(stockAdjustments)
            .where(
              and(
                eq(stockAdjustments.shopId, ctx.shopId),
                gte(stockAdjustments.createdAtTs, cutoffTs)
              )
            )
            .orderBy(desc(stockAdjustments.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
      showFinancials
        ? db
            .select()
            .from(auditLogs)
            .where(eq(auditLogs.shopId, ctx.shopId))
            .orderBy(desc(auditLogs.createdAtTs))
            .limit(20)
        : Promise.resolve([]),
      db
        .select()
        .from(notifications)
        .where(eq(notifications.shopId, ctx.shopId))
        .orderBy(desc(notifications.createdAtTs))
        .limit(20),
      db
        .select({
          id: shopMemberships.id,
          userId: users.id,
          name: users.name,
          displayName: shopMemberships.displayName,
          username: users.username,
          email: users.email,
          phone: users.phone,
          displayPhone: shopMemberships.displayPhone,
          role: shopMemberships.role,
          status: shopMemberships.status,
          joinedAt: shopMemberships.joinedAt,
          avatarInitials: users.avatarInitials,
          permissionOverrides: shopMemberships.permissionOverrides,
        })
        .from(shopMemberships)
        .innerJoin(users, eq(shopMemberships.userId, users.id))
        .where(eq(shopMemberships.shopId, ctx.shopId)),
      showFinancials
        ? db
            .select()
            .from(shopInvitations)
            .where(and(eq(shopInvitations.shopId, ctx.shopId), eq(shopInvitations.status, 'pending')))
        : Promise.resolve([]),
      dailyRegisterEnabled
        ? db
            .select()
            .from(dailyRegisters)
            .where(eq(dailyRegisters.shopId, ctx.shopId))
            .orderBy(desc(dailyRegisters.businessDate))
            .limit(30)
        : Promise.resolve([]),
      expensesEnabled
        ? db
            .select()
            .from(expenses)
            .where(and(eq(expenses.shopId, ctx.shopId), gte(expenses.createdAtTs, cutoffTs)))
            .orderBy(desc(expenses.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
      ownerCapitalEnabled && showFinancials
        ? db
            .select()
            .from(ownerCapitalEntries)
            .where(
              and(
                eq(ownerCapitalEntries.shopId, ctx.shopId),
                gte(ownerCapitalEntries.createdAtTs, cutoffTs)
              )
            )
            .orderBy(desc(ownerCapitalEntries.createdAtTs))
            .limit(300)
        : Promise.resolve([]),
    ]);

    const [saleItemRows, allocationRows, supplierAllocationRows] = await Promise.all([
      saleRows.length > 0
        ? Promise.all(
            chunkIds(saleRows.map((s) => s.id)).map((chunk) =>
              db
                .select()
                .from(saleItems)
                .where(and(eq(saleItems.shopId, ctx.shopId), inArray(saleItems.saleId, chunk)))
            )
          ).then((parts) => parts.flat())
        : Promise.resolve([]),
      paymentRows.length > 0
        ? Promise.all(
            chunkIds(paymentRows.map((p) => p.id)).map((chunk) =>
              db
                .select()
                .from(paymentAllocations)
                .where(
                  and(
                    eq(paymentAllocations.shopId, ctx.shopId),
                    inArray(paymentAllocations.paymentId, chunk)
                  )
                )
            )
          ).then((parts) => parts.flat())
        : Promise.resolve([]),
      supplierPaymentRows.length > 0
        ? Promise.all(
            chunkIds(supplierPaymentRows.map((p) => p.id)).map((chunk) =>
              db
                .select()
                .from(supplierPaymentAllocations)
                .where(
                  and(
                    eq(supplierPaymentAllocations.shopId, ctx.shopId),
                    inArray(supplierPaymentAllocations.supplierPaymentId, chunk)
                  )
                )
            )
          ).then((parts) => parts.flat())
        : Promise.resolve([]),
    ]);

    const shopRow = shopRowList[0];
    if (!shopRow) {
      return res.status(404).json({ error: 'Shop workspace not found.' });
    }

    const itemsBySale = new Map<string, SaleItem[]>();
    for (const it of saleItemRows) {
      const list = itemsBySale.get(it.saleId) || [];
      list.push({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        sku: it.sku,
        shelfId: it.shelfId,
        shelfNumber: it.shelfNumber,
        quantity: it.quantity,
        unit: (it.unit as SaleItem['unit']) || undefined,
        unitCount: it.unitCount ?? undefined,
        unitPrice: Number(it.unitPrice),
        discount: Number(it.discount),
        lineTotal: Number(it.lineTotal),
        mobileUnitIds: it.mobileUnitIds ?? undefined,
        imeis: it.imeisSnapshot ?? undefined,
      });
      itemsBySale.set(it.saleId, list);
    }

    const allocsByPayment = new Map<string, PaymentAllocation[]>();
    for (const al of allocationRows) {
      const list = allocsByPayment.get(al.paymentId) || [];
      list.push({
        saleId: al.saleId,
        invoiceNumber: al.invoiceNumber,
        amount: Number(al.amount),
      });
      allocsByPayment.set(al.paymentId, list);
    }

    const allocsBySupplierPayment = new Map<string, SupplierPaymentAllocation[]>();
    for (const al of supplierAllocationRows) {
      const list = allocsBySupplierPayment.get(al.supplierPaymentId) || [];
      list.push({
        purchaseId: al.purchaseId,
        purchaseNumber: al.purchaseNumber,
        amount: Number(al.amount),
      });
      allocsBySupplierPayment.set(al.supplierPaymentId, list);
    }

    const dealersEnabled = isShopFeatureEnabled(ctx, 'dealers.directory');
    const productsEnabled = isShopFeatureEnabled(ctx, 'inventory.products_catalog');
    const movementsEnabled = isShopFeatureEnabled(ctx, 'inventory.stock_movements');
    const adjustmentsEnabled = isShopFeatureEnabled(ctx, 'inventory.stock_adjustments');
    const loansEnabled =
      isShopFeatureEnabled(ctx, 'dealers.cash_loans') ||
      isShopFeatureEnabled(ctx, 'dealers.credit_ledger');
    const auditEnabled = isShopFeatureEnabled(ctx, 'admin.audit_log');
    const notificationsEnabled = isShopFeatureEnabled(ctx, 'admin.notifications');
    const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, 'cash.owner_drawings');
    const salesReadable =
      isShopFeatureEnabled(ctx, 'sales.history') ||
      isShopFeatureEnabled(ctx, 'dashboard.overview') ||
      isShopFeatureEnabled(ctx, 'reports.sales_summary') ||
      isShopFeatureEnabled(ctx, 'dealers.credit_ledger');
    const paymentsReadable =
      isShopFeatureEnabled(ctx, 'payments.receipts') ||
      isShopFeatureEnabled(ctx, 'dashboard.overview') ||
      isShopFeatureEnabled(ctx, 'reports.sales_summary') ||
      isShopFeatureEnabled(ctx, 'dealers.credit_ledger');

    return res.json({
      shopId: ctx.shopId,
      featureConfig: ctx.featureConfig,
      resolvedFeatures: ctx.resolvedFeatures,
      isPlatformAdmin: isRequestPlatformAdmin(req),
      businessSettings: {
        businessName: shopRow.name,
        logoUrl: shopRow.logoUrl || undefined,
        address: shopRow.address,
        phone: shopRow.phone,
        email: shopRow.email,
        currency: shopRow.currency,
        invoiceFooterText: shopRow.invoiceFooterText,
        termsConditions: shopRow.termsConditions,
        tagline: shopRow.tagline || undefined,
        ntn: shopRow.ntn || undefined,
        taxNumber: shopRow.taxNumber || undefined,
      },
      creditPolicy: shopRow.creditPolicy,
      dealers: dealerRows
        .filter((d) => dealersEnabled || d.isWalkIn)
        .map((d) => ({
          id: d.id,
          businessName: d.businessName,
          accountType: (d.accountType || 'customer') as 'customer' | 'supplier' | 'both',
          contactPerson: d.contactPerson,
          phone: d.phone,
          whatsapp: d.whatsapp,
          address: d.address,
          city: d.city,
          notes: d.notes,
          creditLimit: Number(d.creditLimit),
          status: d.status as 'active' | 'inactive',
          createdAt: d.createdAt,
          isWalkIn: d.isWalkIn,
        })),
      categories: categoryRows.map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        status: c.status as 'active' | 'inactive',
      })),
      brands: brandRows.map((b) => ({
        id: b.id,
        name: b.name,
        status: b.status as 'active' | 'inactive',
      })),
      shelves: shelfRows.map((s) => ({
        id: s.id,
        shelfNumber: s.shelfNumber,
        name: s.name,
        description: s.description,
        warehouseId: s.warehouseId,
        status: s.status as 'active' | 'inactive',
      })),
      products: productRows
        .filter((p) => (p.trackingType === 'serialized' ? mobilesEnabled : productsEnabled))
        .map((p) =>
          redactCost(
            {
              id: p.id,
              sku: p.sku,
              barcode: p.barcode,
              name: p.name,
              brandId: p.brandId || '',
              brandName: p.brandName,
              categoryId: p.categoryId || '',
              categoryName: p.categoryName,
              description: p.description,
              purchaseCost: Number(p.purchaseCost),
              sellingPrice: Number(p.sellingPrice),
              dozenPrice: p.dozenPrice !== null ? Number(p.dozenPrice) : undefined,
              cartonPrice: p.cartonPrice !== null ? Number(p.cartonPrice) : undefined,
              minStockLevel: p.minStockLevel,
              unit: p.unit,
              cartonPackSize: p.cartonPackSize ?? undefined,
              trackingType: p.trackingType as 'quantity' | 'serialized',
              status: p.status as 'active' | 'inactive',
              createdAt: formatServerDate(p.createdAt),
              updatedAt: formatServerDate(p.updatedAt),
            },
            ctx
          )
        ),
      inventoryLocations: invLocRows.map((l) => ({
        id: l.id,
        productId: l.productId,
        shelfId: l.shelfId,
        shelfNumber: l.shelfNumber,
        quantity: l.quantity,
      })),
      mobileUnits: mobilesEnabled
        ? mobileRows.map((u) =>
            redactCost(
              {
                id: u.id,
                imei: u.imei,
                productId: u.productId,
                modelName: u.modelName,
                brandName: u.brandName,
                phoneType: (u.phoneType || 'iphone') as MobilePhoneType,
                ram: u.ram,
                storage: u.storage,
                color: u.color,
                batteryHealth: u.batteryHealth ?? null,
                ptaStatus: u.ptaStatus as PtaStatus,
                lotNumber: u.lotNumber,
                supplier: u.supplier || undefined,
                supplierPhone: u.supplierPhone || undefined,
                supplierDealerId: u.supplierDealerId || undefined,
                supplierPurchaseId: u.supplierPurchaseId || undefined,
                shelfId: u.shelfId,
                shelfNumber: u.shelfNumber,
                purchaseCost: Number(u.purchaseCost),
                sellingPrice: Number(u.sellingPrice),
                status: u.status as 'available' | 'sold' | 'returned',
                addedAt: u.addedAt,
                addedBy: u.addedBy,
                soldSaleId: u.soldSaleId || undefined,
                soldInvoiceNumber: u.soldInvoiceNumber || undefined,
                soldToDealerId: u.soldToDealerId || undefined,
                soldToDealerName: u.soldToDealerName || undefined,
                soldAt: u.soldAt || undefined,
                soldPrice: u.soldPrice !== null ? Number(u.soldPrice) : undefined,
                notes: u.notes || undefined,
                idempotencyKey: u.idempotencyKey || undefined,
                sourceType: (u.sourceType || 'wholesale_lot') as 'wholesale_lot' | 'customer_purchase',
                sellerName: u.sellerName || undefined,
                sellerPhone: u.sellerPhone || undefined,
                sellerCnic: u.sellerCnic || undefined,
                isCplcClear: u.isCplcClear ?? false,
                cplcStatus: (u.cplcStatus || 'not_applicable') as
                  | 'clear'
                  | 'pending'
                  | 'blocked'
                  | 'not_applicable',
              },
              ctx
            )
          )
        : [],
      sales: salesReadable
        ? saleRows.map((s) => ({
            id: s.id,
            invoiceNumber: s.invoiceNumber,
            dealerId: s.dealerId,
            dealerName: s.dealerName,
            customerName: s.customerName || undefined,
            customerPhone: s.customerPhone || undefined,
            employeeId: s.employeeId,
            employeeName: s.employeeName,
            createdAt: s.createdAt,
            items: itemsBySale.get(s.id) || [],
            subtotal: Number(s.subtotal),
            discount: Number(s.discount),
            total: Number(s.total),
            amountPaid: Number(s.amountPaid),
            outstandingAmount: Number(s.outstandingAmount),
            paymentMethod: s.paymentMethod as Sale['paymentMethod'],
            paymentBreakdown: s.paymentBreakdown ?? undefined,
            status: s.status as Sale['status'],
            notes: s.notes || undefined,
            idempotencyKey: s.idempotencyKey || undefined,
            syncStatus: 'synced' as const,
            isReversed: s.isReversed,
            reversedAt: s.reversedAt || undefined,
            reversedBy: s.reversedBy || undefined,
            reversalReason: s.reversalReason || undefined,
          }))
        : [],
      payments: paymentsReadable
        ? paymentRows.map((p) => ({
            id: p.id,
            paymentNumber: p.paymentNumber,
            dealerId: p.dealerId,
            dealerName: p.dealerName,
            amount: Number(p.amount),
            paymentMethod: p.paymentMethod,
            paymentBreakdown: p.paymentBreakdown ?? undefined,
            referenceNumber: p.referenceNumber,
            receivedById: p.receivedById,
            receivedByName: p.receivedByName,
            receivedAt: p.receivedAt,
            notes: p.notes,
            allocations: allocsByPayment.get(p.id) || [],
            idempotencyKey: p.idempotencyKey || undefined,
            syncStatus: 'synced' as const,
            isReversed: p.isReversed,
            reversedAt: p.reversedAt || undefined,
            reversedBy: p.reversedBy || undefined,
            reversalReason: p.reversalReason || undefined,
          }))
        : [],
      dealerLoans: loansEnabled
        ? loanRows.map((l) => ({
            id: l.id,
            loanNumber: l.loanNumber,
            dealerId: l.dealerId,
            dealerName: l.dealerName,
            amount: Number(l.amount),
            paymentMethod: l.paymentMethod,
            referenceNumber: l.referenceNumber,
            dueDate: l.dueDate || undefined,
            notes: l.notes,
            givenById: l.givenById,
            givenByName: l.givenByName,
            givenAt: l.givenAt,
            idempotencyKey: l.idempotencyKey,
            syncStatus: 'synced' as const,
            isReversed: l.isReversed,
            reversedAt: l.reversedAt || undefined,
            reversedBy: l.reversedBy || undefined,
            reversalReason: l.reversalReason || undefined,
          }))
        : [],
      supplierPurchases: dealersEnabled && canViewFinancials(ctx)
        ? supplierPurchaseRows.map((p) => ({
            id: p.id,
            purchaseNumber: p.purchaseNumber,
            dealerId: p.dealerId,
            dealerName: p.dealerName,
            totalAmount: Number(p.totalAmount),
            amountPaid: Number(p.amountPaid),
            balanceOwed: Number(p.balanceOwed),
            status: p.status as 'paid' | 'partial' | 'unpaid',
            paymentMethod: p.paymentMethod,
            paymentBreakdown: p.paymentBreakdown ?? undefined,
            cashSource: (p.cashSource || 'drawer') as 'drawer' | 'external',
            referenceNumber: p.referenceNumber || '',
            lotNumber: p.lotNumber || undefined,
            itemsSummary: p.itemsSummary || undefined,
            notes: p.notes || '',
            recordedById: p.recordedById,
            recordedByName: p.recordedByName,
            purchasedAt: p.purchasedAt,
            idempotencyKey: p.idempotencyKey || undefined,
            syncStatus: 'synced' as const,
            isReversed: p.isReversed,
            reversedAt: p.reversedAt || undefined,
            reversedBy: p.reversedBy || undefined,
            reversalReason: p.reversalReason || undefined,
          }))
        : [],
      supplierPayments: dealersEnabled && canViewFinancials(ctx)
        ? supplierPaymentRows.map((p) => ({
            id: p.id,
            paymentNumber: p.paymentNumber,
            dealerId: p.dealerId,
            dealerName: p.dealerName,
            amount: Number(p.amount),
            paymentMethod: p.paymentMethod,
            paymentBreakdown: p.paymentBreakdown ?? undefined,
            cashSource: (p.cashSource || 'drawer') as 'drawer' | 'external',
            referenceNumber: p.referenceNumber || '',
            paidById: p.paidById,
            paidByName: p.paidByName,
            paidAt: p.paidAt,
            notes: p.notes || '',
            purchaseId: p.purchaseId || undefined,
            allocations: allocsBySupplierPayment.get(p.id) || [],
            idempotencyKey: p.idempotencyKey || undefined,
            syncStatus: 'synced' as const,
            isReversed: p.isReversed,
            reversedAt: p.reversedAt || undefined,
            reversedBy: p.reversedBy || undefined,
            reversalReason: p.reversalReason || undefined,
          }))
        : [],
      stockMovements: movementsEnabled
        ? movementRows.map((m) => ({
            id: m.id,
            productId: m.productId,
            productName: m.productName,
            sku: m.sku,
            fromShelfId: m.fromShelfId,
            fromShelfNumber: m.fromShelfNumber,
            toShelfId: m.toShelfId,
            toShelfNumber: m.toShelfNumber,
            quantity: m.quantity,
            performedById: m.performedById,
            performedByName: m.performedByName,
            createdAt: m.createdAt,
            notes: m.notes || undefined,
          }))
        : [],
      stockAdjustments: adjustmentsEnabled && canViewFinancials(ctx)
        ? adjustmentRows.map((a) => ({
            id: a.id,
            productId: a.productId,
            productName: a.productName,
            sku: a.sku,
            shelfId: a.shelfId,
            shelfNumber: a.shelfNumber,
            previousQuantity: a.previousQuantity,
            newQuantity: a.newQuantity,
            difference: a.difference,
            reason: a.reason,
            performedById: a.performedById,
            performedByName: a.performedByName,
            createdAt: a.createdAt,
            approvalStatus: a.approvalStatus,
            approvedBy: a.approvedBy || undefined,
            notes: a.notes || undefined,
          }))
        : [],
      auditLogs: auditEnabled && canViewFinancials(ctx)
        ? auditRows.map((a) => ({
            id: a.id,
            timestamp: a.timestamp,
            actorId: a.actorId,
            actorName: a.actorName,
            actorRole: a.actorRole as UserRole,
            actionVerb: a.actionVerb,
            entityType: a.entityType,
            entityId: a.entityId,
            summary: a.summary,
            beforeState: a.beforeState || undefined,
            afterState: a.afterState || undefined,
          }))
        : [],
      notifications: notificationsEnabled
        ? notifRows.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            message: n.message,
            linkUrl: n.linkUrl,
            timestamp: n.timestamp,
            read: n.read,
            severity: n.severity,
          }))
        : [],
      users: memberRows
        .filter((m) => canViewFinancials(ctx) || m.userId === req.authUser?.id)
        .map((m) => {
        const resolvedName = (m.displayName || '').trim() || m.name;
        const resolvedPhone = m.displayPhone !== null && m.displayPhone !== undefined ? m.displayPhone : m.phone;
        return {
          id: m.id,
          userId: m.userId,
          name: resolvedName,
          username: m.username,
          email: m.email,
          phone: resolvedPhone,
          role: m.role as UserRole,
          status: m.status as 'active' | 'inactive',
          joinedDate: formatServerDate(m.joinedAt),
          avatarInitials: m.displayName ? makeInitials(resolvedName) : m.avatarInitials,
          permissionOverrides: m.permissionOverrides || {},
        };
      }),
      invitations: isShopFeatureEnabled(ctx, 'admin.staff_management') && canViewFinancials(ctx)
        ? inviteRows.map((inv) => ({
            id: inv.id,
            shopId: inv.shopId,
            email: inv.email,
            name: inv.name,
            phone: inv.phone,
            role: inv.role as UserRole,
            status: inv.status,
            expiresAt: inv.expiresAt.toISOString(),
            createdAt: inv.createdAt.toISOString(),
          }))
        : [],
      dailyRegisters: dailyRegisterRows.map((r) => ({
        id: r.id,
        businessDate: r.businessDate,
        status: r.status as 'open' | 'closed',
        openingCash: Number(r.openingCash),
        openedById: r.openedById,
        openedByName: r.openedByName,
        openedAt: r.openedAt,
        openingNotes: r.openingNotes,
        cashSalesTotal: Number(r.cashSalesTotal),
        cashPaymentsReceived: Number(r.cashPaymentsReceived),
        cashLoansGiven: Number(r.cashLoansGiven),
        cashSupplierPayments: Number(r.cashSupplierPayments ?? 0),
        cashExpenses: expensesEnabled ? Number(r.cashExpenses) : 0,
        ownerCashAdded: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerCashAdded ?? 0) : 0,
        ownerDrawingsCash: ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerDrawingsCash ?? 0) : 0,
        expectedClosingCash: Number(r.expectedClosingCash),
        actualClosingCash: r.actualClosingCash !== null && r.actualClosingCash !== undefined ? Number(r.actualClosingCash) : null,
        variance: r.variance !== null && r.variance !== undefined ? Number(r.variance) : null,
        closedById: r.closedById || null,
        closedByName: r.closedByName || null,
        closedAt: r.closedAt || null,
        closingNotes: r.closingNotes,
      })),
      expenses: expensesEnabled
        ? expenseRows.map((e) => ({
            id: e.id,
            expenseNumber: e.expenseNumber,
            category: e.category,
            title: e.title,
            amount: Number(e.amount),
            paymentMethod: e.paymentMethod,
            expenseDate: e.expenseDate,
            recordedAt: e.recordedAt,
            recordedById: e.recordedById,
            recordedByName: e.recordedByName,
            referenceNumber: e.referenceNumber || '',
            notes: e.notes || '',
            idempotencyKey: e.idempotencyKey,
            syncStatus: 'synced' as const,
            isReversed: e.isReversed,
            reversedAt: e.reversedAt || undefined,
            reversedBy: e.reversedBy || undefined,
            reversalReason: e.reversalReason || undefined,
          }))
        : [],
      ownerCapitalEntries: ownerDrawingsEnabled && canViewFinancials(ctx)
        ? ownerCapitalRows.map((o) => ({
            id: o.id,
            entryNumber: o.entryNumber,
            entryType: o.entryType as 'withdrawal' | 'deposit',
            amount: Number(o.amount),
            paymentMethod: o.paymentMethod,
            entryDate: o.entryDate,
            recordedAt: o.recordedAt,
            recordedById: o.recordedById,
            recordedByName: o.recordedByName,
            notes: o.notes || '',
            idempotencyKey: o.idempotencyKey,
            syncStatus: 'synced' as const,
            isReversed: o.isReversed,
            reversedAt: o.reversedAt || undefined,
            reversedBy: o.reversedBy || undefined,
            reversalReason: o.reversalReason || undefined,
          }))
        : [],
      canViewProfit: canViewProfit(ctx),
      ...(historyDays !== null
        ? { bootstrapMeta: { historyDays, truncated: true } }
        : {}),
    });
  } catch (err) {
    console.error('Bootstrap snapshot failed:', err);
    return res.status(500).json({ error: 'Unable to load shop workspace data.' });
  }
});

/**
 * Lightweight active POS catalog pack for instant POS checkout & Offline POS IndexedDB cache.
 * Contains ONLY available serialized mobile units, active products + shelf stock, active shelves,
 * and active dealer stubs (zero historical sales, audit logs, or reversed rows).
 */
bootstrapRouter.get('/pos/catalog-pack', async (req: AuthenticatedRequest, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx!;
    const db = getDb();

    const [
      categoryRows,
      brandRows,
      shelfRows,
      productRows,
      invRows,
      availableUnitRows,
      dealerRows,
    ] = await Promise.all([
      db.select().from(categories).where(eq(categories.shopId, ctx.shopId)),
      db.select().from(brands).where(eq(brands.shopId, ctx.shopId)),
      db.select().from(shelves).where(eq(shelves.shopId, ctx.shopId)),
      db.select().from(products).where(eq(products.shopId, ctx.shopId)),
      db.select().from(inventoryLocations).where(eq(inventoryLocations.shopId, ctx.shopId)),
      db
        .select()
        .from(mobileUnits)
        .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.status, 'available'))),
      db.select().from(dealers).where(eq(dealers.shopId, ctx.shopId)),
    ]);

    return res.json({
      generatedAt: new Date().toISOString(),
      categories: categoryRows,
      brands: brandRows,
      shelves: shelfRows,
      products: productRows.map((p) => redactCost(p, ctx)),
      inventoryLocations: invRows,
      mobileUnits: availableUnitRows.map((u) => redactCost(u, ctx)),
      dealers: dealerRows.map((d) => ({
        ...d,
        creditLimit: Number(d.creditLimit || 0),
      })),
    });
  } catch (err) {
    console.error('Failed to build POS catalog pack:', err);
    return res.status(500).json({ error: 'Unable to load POS catalog pack.' });
  }
});
