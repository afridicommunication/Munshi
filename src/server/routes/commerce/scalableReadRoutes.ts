import { Router } from 'express';
import { and, desc, eq, gte, ilike, inArray, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { ensureRuntimeSchema, getDb } from '../../../db/index.ts';
import {
  auditLogs,
  dailyRegisters,
  dealerLoans,
  expenses,
  inventoryLocations,
  mobileUnits,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  stockAdjustments,
  stockMovements,
  supplierPayments,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canViewFinancials,
  canViewProfit,
  redactCost,
  requireAnyFeature,
  requireFeature,
} from '../../auth.ts';
import type { MobilePhoneType, PtaStatus, SaleItem } from '../../../types/index.ts';

export function parsePaginationParams(query: Record<string, unknown>): {
  page: number;
  limit: number;
  offset: number;
} {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(200, Math.floor(rawLimit)) : 50;
  return { page, limit, offset: (page - 1) * limit };
}

export function parseHistoryWindowDays(raw: unknown): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.max(1, Math.min(3650, Math.floor(num)));
}

function escapeIlikePattern(raw: string): string {
  return raw.replace(/[%_\\]/g, '\\$&');
}

export const scalableReadRouter = Router();

scalableReadRouter.get(
  '/sales/paginated',
  requireFeature('sales.history'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const { page, limit, offset } = parsePaginationParams(req.query as Record<string, unknown>);

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const paymentMethod =
        typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod.trim() : 'all';
      const dealerId = typeof req.query.dealerId === 'string' ? req.query.dealerId.trim() : '';
      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

      const filters: SQL[] = [eq(sales.shopId, ctx.shopId)];
      if (status === 'reversed') {
        filters.push(eq(sales.isReversed, true));
      } else if (status && status !== 'all') {
        filters.push(eq(sales.isReversed, false));
        filters.push(eq(sales.status, status));
      }
      if (paymentMethod && paymentMethod !== 'all' && paymentMethod !== 'ALL') {
        const methodCond =
          paymentMethod === 'Split'
            ? eq(sales.paymentMethod, 'Split')
            : or(
                eq(sales.paymentMethod, paymentMethod),
                sql`${sales.paymentBreakdown} @> ${JSON.stringify([{ paymentMethod }])}::jsonb`
              );
        if (methodCond) filters.push(methodCond);
      }
      if (dealerId) filters.push(eq(sales.dealerId, dealerId));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(sales.createdAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(sales.invoiceNumber, pattern),
          ilike(sales.dealerName, pattern),
          ilike(sales.customerName, pattern),
          ilike(sales.customerPhone, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);

      const [countRes, saleRows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(sales)
          .where(whereClause),
        db
          .select()
          .from(sales)
          .where(whereClause)
          .orderBy(desc(sales.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRes[0]?.count || 0);
      const saleIds = saleRows.map((s) => s.id);
      const itemRows =
        saleIds.length > 0
          ? await db
              .select()
              .from(saleItems)
              .where(and(eq(saleItems.shopId, ctx.shopId), inArray(saleItems.saleId, saleIds)))
          : [];

      const itemsBySale = new Map<string, SaleItem[]>();
      for (const it of itemRows) {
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

      const items = saleRows.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        dealerId: s.dealerId,
        dealerName: s.dealerName,
        customerPhone: s.customerPhone ?? undefined,
        items: itemsBySale.get(s.id) || [],
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        status: s.status,
        paymentMethod: s.paymentMethod,
        paymentBreakdown: s.paymentBreakdown ?? undefined,
        createdAt: s.createdAt,
        notes: s.notes ?? undefined,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        customerName: s.customerName || undefined,
        isReversed: s.isReversed,
        reversedAt: s.reversedAt ?? undefined,
        reversedBy: s.reversedBy ?? undefined,
        reversalReason: s.reversalReason ?? undefined,
        syncStatus: 'synced' as const,
      }));

      return res.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (err) {
      console.error('Failed to fetch paginated sales:', err);
      return res.status(500).json({ error: 'Unable to load paginated sales.' });
    }
  }
);

scalableReadRouter.get(
  '/mobile-units/paginated',
  requireFeature('mobiles.imei_inventory'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const { page, limit, offset } = parsePaginationParams(req.query as Record<string, unknown>);

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
      const brand = typeof req.query.brand === 'string' ? req.query.brand.trim() : '';
      const lotNumber = typeof req.query.lotNumber === 'string' ? req.query.lotNumber.trim() : '';
      const phoneType = typeof req.query.phoneType === 'string' ? req.query.phoneType.trim() : 'all';
      const sourceType =
        typeof req.query.sourceType === 'string' ? req.query.sourceType.trim() : 'all';
      const cplc = typeof req.query.cplc === 'string' ? req.query.cplc.trim() : 'all';
      const ptaStatus = typeof req.query.ptaStatus === 'string' ? req.query.ptaStatus.trim() : 'all';
      const model = typeof req.query.model === 'string' ? req.query.model.trim() : 'all';
      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

      const filters: SQL[] = [eq(mobileUnits.shopId, ctx.shopId)];
      if (status && status !== 'all') filters.push(eq(mobileUnits.status, status));
      if (brand && brand !== 'all') filters.push(ilike(mobileUnits.brandName, brand));
      if (lotNumber && lotNumber !== 'all') filters.push(eq(mobileUnits.lotNumber, lotNumber));
      if (phoneType && phoneType !== 'all') filters.push(eq(mobileUnits.phoneType, phoneType));
      if (sourceType === 'customer_purchase') {
        filters.push(eq(mobileUnits.sourceType, 'customer_purchase'));
      } else if (sourceType === 'wholesale_lot') {
        filters.push(ne(mobileUnits.sourceType, 'customer_purchase'));
      }
      if (cplc === 'clear') filters.push(eq(mobileUnits.isCplcClear, true));
      if (cplc === 'pending') filters.push(eq(mobileUnits.isCplcClear, false));
      if (ptaStatus && ptaStatus !== 'all') filters.push(eq(mobileUnits.ptaStatus, ptaStatus));
      if (model && model !== 'all') filters.push(eq(mobileUnits.modelName, model));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(mobileUnits.addedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(mobileUnits.addedAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(mobileUnits.imei, pattern),
          ilike(mobileUnits.modelName, pattern),
          ilike(mobileUnits.brandName, pattern),
          ilike(mobileUnits.lotNumber, pattern),
          ilike(mobileUnits.supplier, pattern),
          ilike(mobileUnits.soldToDealerName, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRes, rows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(mobileUnits)
          .where(whereClause),
        db
          .select()
          .from(mobileUnits)
          .where(whereClause)
          .orderBy(desc(mobileUnits.createdAt))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRes[0]?.count || 0);
      const items = rows.map((m) =>
        redactCost(
          {
            id: m.id,
            imei: m.imei,
            productId: m.productId,
            modelName: m.modelName,
            brandName: m.brandName ?? undefined,
            phoneType: (m.phoneType as MobilePhoneType | null) ?? undefined,
            ram: m.ram ?? undefined,
            storage: m.storage,
            color: m.color,
            batteryHealth: m.batteryHealth ?? null,
            ptaStatus: m.ptaStatus as PtaStatus,
            lotNumber: m.lotNumber,
            supplier: m.supplier ?? undefined,
            supplierPhone: m.supplierPhone ?? undefined,
            supplierDealerId: m.supplierDealerId ?? undefined,
            supplierPurchaseId: m.supplierPurchaseId ?? undefined,
            sourceType: (m.sourceType as 'wholesale_lot' | 'customer_purchase' | null) ?? undefined,
            sellerName: m.sellerName ?? undefined,
            sellerPhone: m.sellerPhone ?? undefined,
            sellerCnic: m.sellerCnic ?? undefined,
            isCplcClear: m.isCplcClear ?? true,
            cplcStatus: (m.cplcStatus as 'clear' | 'pending' | null) ?? undefined,
            shelfId: m.shelfId,
            shelfNumber: m.shelfNumber,
            purchaseCost: Number(m.purchaseCost),
            sellingPrice: Number(m.sellingPrice),
            status: m.status,
            addedAt: m.addedAt,
            addedBy: m.addedBy,
            soldSaleId: m.soldSaleId ?? undefined,
            soldInvoiceNumber: m.soldInvoiceNumber ?? undefined,
            soldToDealerId: m.soldToDealerId ?? undefined,
            soldToDealerName: m.soldToDealerName ?? undefined,
            soldAt: m.soldAt ?? undefined,
            soldPrice: m.soldPrice !== null ? Number(m.soldPrice) : undefined,
            notes: m.notes ?? undefined,
          },
          ctx
        )
      );

      return res.json({
        items,
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (err) {
      console.error('Failed to fetch paginated mobile units:', err);
      return res.status(500).json({ error: 'Unable to load paginated mobile units.' });
    }
  }
);

scalableReadRouter.get(
  '/reports/summary',
  requireAnyFeature(['reports.sales_summary', 'dashboard.overview']),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: 'Forbidden: Financial reports are restricted to Owner and Managers.',
        });
      }
      const db = getDb();
      const canSeeCost = canViewProfit(ctx);

      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';

      const saleFilters: SQL[] = [eq(sales.shopId, ctx.shopId), ne(sales.isReversed, true)];
      const expenseFilters: SQL[] = [eq(expenses.shopId, ctx.shopId), ne(expenses.isReversed, true)];
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        saleFilters.push(gte(sales.createdAt, dateFrom));
        expenseFilters.push(gte(expenses.expenseDate, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        saleFilters.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
        expenseFilters.push(lte(expenses.expenseDate, dateTo));
      }

      const [salesAgg, mobileAgg, expensesAgg, payablesAgg, supplierPayAgg] = await Promise.all([
        db
          .select({
            billsCount: sql<number>`count(*)::int`,
            grossSales: sql<number>`coalesce(sum(${sales.subtotal}), 0)::bigint`,
            discounts: sql<number>`coalesce(sum(${sales.discount}), 0)::bigint`,
            netSales: sql<number>`coalesce(sum(${sales.total}), 0)::bigint`,
            totalPaid: sql<number>`coalesce(sum(${sales.amountPaid}), 0)::bigint`,
            outstandingReceivables: sql<number>`coalesce(sum(${sales.outstandingAmount}), 0)::bigint`,
          })
          .from(sales)
          .where(and(...saleFilters)),
        db
          .select({
            availableCount: sql<number>`count(*) filter (where ${mobileUnits.status} = 'available')::int`,
            soldCount: sql<number>`count(*) filter (where ${mobileUnits.status} = 'sold')::int`,
            availableCostValue: sql<number>`coalesce(sum(${mobileUnits.purchaseCost}) filter (where ${mobileUnits.status} = 'available'), 0)::bigint`,
            availableSellingValue: sql<number>`coalesce(sum(${mobileUnits.sellingPrice}) filter (where ${mobileUnits.status} = 'available'), 0)::bigint`,
          })
          .from(mobileUnits)
          .where(eq(mobileUnits.shopId, ctx.shopId)),
        db
          .select({
            totalExpenses: sql<number>`coalesce(sum(${expenses.amount}), 0)::bigint`,
            expenseCount: sql<number>`count(*)::int`,
          })
          .from(expenses)
          .where(and(...expenseFilters)),
        db
          .select({
            activePurchasesCount: sql<number>`count(*)::int`,
            totalTaken: sql<number>`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`,
          })
          .from(supplierPurchases)
          .where(
            and(eq(supplierPurchases.shopId, ctx.shopId), ne(supplierPurchases.isReversed, true))
          ),
        db
          .select({
            totalPaidToShop: sql<number>`coalesce(sum(${supplierPayments.amount}), 0)::bigint`,
          })
          .from(supplierPayments)
          .where(
            and(eq(supplierPayments.shopId, ctx.shopId), ne(supplierPayments.isReversed, true))
          ),
      ]);

      const sRow = salesAgg[0];
      const mRow = mobileAgg[0];
      const eRow = expensesAgg[0];
      const pRow = payablesAgg[0];
      const spRow = supplierPayAgg[0];
      const totalTaken = Number(pRow?.totalTaken || 0);
      const totalPaidToShop = Number(spRow?.totalPaidToShop || 0);

      return res.json({
        salesSummary: {
          billsCount: Number(sRow?.billsCount || 0),
          grossSales: Number(sRow?.grossSales || 0),
          discounts: Number(sRow?.discounts || 0),
          netSales: Number(sRow?.netSales || 0),
          totalPaid: Number(sRow?.totalPaid || 0),
          outstandingReceivables: Number(sRow?.outstandingReceivables || 0),
        },
        mobilesSummary: {
          availableCount: Number(mRow?.availableCount || 0),
          soldCount: Number(mRow?.soldCount || 0),
          availableCostValue: canSeeCost ? Number(mRow?.availableCostValue || 0) : 0,
          availableSellingValue: Number(mRow?.availableSellingValue || 0),
        },
        expensesSummary: {
          expenseCount: Number(eRow?.expenseCount || 0),
          totalExpenses: Number(eRow?.totalExpenses || 0),
        },
        payablesSummary: {
          activePurchasesCount: Number(pRow?.activePurchasesCount || 0),
          totalTaken,
          totalOwed: Math.max(0, totalTaken - totalPaidToShop),
        },
      });
    } catch (err) {
      console.error('Failed to compute SQL reports summary:', err);
      return res.status(500).json({ error: 'Unable to compute reports summary.' });
    }
  }
);

scalableReadRouter.get(
  '/dashboard/summary',
  requireFeature('dashboard.overview'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const canSeeCost = canViewProfit(ctx);

      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
      const today =
        typeof req.query.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today.trim())
          ? req.query.today.trim()
          : new Date().toISOString().slice(0, 10);

      const salesWhere: SQL[] = [eq(sales.shopId, ctx.shopId), ne(sales.isReversed, true)];
      const paymentsWhere: SQL[] = [eq(payments.shopId, ctx.shopId), ne(payments.isReversed, true)];
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        salesWhere.push(gte(sales.createdAt, dateFrom));
        paymentsWhere.push(gte(payments.receivedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        salesWhere.push(lte(sales.createdAt, `${dateTo} 23:59:59`));
        paymentsWhere.push(lte(payments.receivedAt, `${dateTo} 23:59:59`));
      }

      const [
        salesAgg,
        paymentsAgg,
        salesByDealerRows,
        loansByDealerRows,
        paymentsByDealerRows,
        payablesTakenByDealerRows,
        payablesPaidByDealerRows,
        mobilesAgg,
        accStockRows,
        recentSaleRows,
        todayRegRows,
      ] = await Promise.all([
        db
          .select({
            salesCount: sql<number>`count(*)::int`,
            salesTotal: sql<number>`coalesce(sum(${sales.total}), 0)::bigint`,
          })
          .from(sales)
          .where(and(...salesWhere)),
        db
          .select({
            cashCollected: sql<number>`coalesce(sum(${payments.amount}), 0)::bigint`,
          })
          .from(payments)
          .where(and(...paymentsWhere)),
        db
          .select({
            dealerId: sales.dealerId,
            totalSales: sql<number>`coalesce(sum(${sales.total}), 0)::bigint`,
          })
          .from(sales)
          .where(and(eq(sales.shopId, ctx.shopId), ne(sales.isReversed, true)))
          .groupBy(sales.dealerId),
        db
          .select({
            dealerId: dealerLoans.dealerId,
            totalLoans: sql<number>`coalesce(sum(${dealerLoans.amount}), 0)::bigint`,
          })
          .from(dealerLoans)
          .where(and(eq(dealerLoans.shopId, ctx.shopId), ne(dealerLoans.isReversed, true)))
          .groupBy(dealerLoans.dealerId),
        db
          .select({
            dealerId: payments.dealerId,
            totalPaid: sql<number>`coalesce(sum(${payments.amount}), 0)::bigint`,
          })
          .from(payments)
          .where(and(eq(payments.shopId, ctx.shopId), ne(payments.isReversed, true)))
          .groupBy(payments.dealerId),
        db
          .select({
            dealerId: supplierPurchases.dealerId,
            taken: sql<number>`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`,
          })
          .from(supplierPurchases)
          .where(and(eq(supplierPurchases.shopId, ctx.shopId), ne(supplierPurchases.isReversed, true)))
          .groupBy(supplierPurchases.dealerId),
        db
          .select({
            dealerId: supplierPayments.dealerId,
            paid: sql<number>`coalesce(sum(${supplierPayments.amount}), 0)::bigint`,
          })
          .from(supplierPayments)
          .where(and(eq(supplierPayments.shopId, ctx.shopId), ne(supplierPayments.isReversed, true)))
          .groupBy(supplierPayments.dealerId),
        db
          .select({
            availableCount: sql<number>`count(*)::int`,
            availableCostValue: sql<number>`coalesce(sum(${mobileUnits.purchaseCost}), 0)::bigint`,
            availableSellingValue: sql<number>`coalesce(sum(${mobileUnits.sellingPrice}), 0)::bigint`,
          })
          .from(mobileUnits)
          .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.status, 'available'))),
        db
          .select({
            id: products.id,
            name: products.name,
            sku: products.sku,
            minStockLevel: products.minStockLevel,
            purchaseCost: products.purchaseCost,
            sellingPrice: products.sellingPrice,
            totalQty: sql<number>`coalesce(sum(${inventoryLocations.quantity}), 0)::int`,
          })
          .from(products)
          .leftJoin(
            inventoryLocations,
            and(
              eq(inventoryLocations.productId, products.id),
              eq(inventoryLocations.shopId, ctx.shopId)
            )
          )
          .where(and(eq(products.shopId, ctx.shopId), ne(products.trackingType, 'serialized')))
          .groupBy(products.id),
        db
          .select()
          .from(sales)
          .where(and(...salesWhere))
          .orderBy(desc(sales.createdAtTs))
          .limit(5),
        db
          .select()
          .from(dailyRegisters)
          .where(and(eq(dailyRegisters.shopId, ctx.shopId), eq(dailyRegisters.businessDate, today)))
          .limit(1),
      ]);

      let accTotalPieces = 0;
      let accCostValue = 0;
      let accSellingValue = 0;
      const lowStockItems: Array<{
        id: string;
        name: string;
        sku: string;
        stock: number;
        minStockLevel: number;
      }> = [];

      for (const row of accStockRows) {
        const qty = Number(row.totalQty || 0);
        accTotalPieces += qty;
        accCostValue += qty * Number(row.purchaseCost || 0);
        accSellingValue += qty * Number(row.sellingPrice || 0);
        if (qty <= Number(row.minStockLevel || 0)) {
          lowStockItems.push({
            id: row.id,
            name: row.name,
            sku: row.sku,
            stock: qty,
            minStockLevel: Number(row.minStockLevel || 0),
          });
        }
      }

      const recentSaleIds = recentSaleRows.map((r) => r.id);
      const recentItemRows =
        recentSaleIds.length > 0
          ? await db
              .select()
              .from(saleItems)
              .where(and(eq(saleItems.shopId, ctx.shopId), inArray(saleItems.saleId, recentSaleIds)))
          : [];
      const itemsBySale = new Map<string, SaleItem[]>();
      for (const it of recentItemRows) {
        const list = itemsBySale.get(it.saleId) || [];
        list.push({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          sku: it.sku,
          shelfId: it.shelfId,
          shelfNumber: it.shelfNumber,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          discount: it.discount,
          lineTotal: it.lineTotal,
          unit: (it.unit as SaleItem['unit']) || undefined,
          unitCount: it.unitCount ?? undefined,
          mobileUnitIds: it.mobileUnitIds ?? undefined,
          imeis: it.imeisSnapshot ?? undefined,
        });
        itemsBySale.set(it.saleId, list);
      }

      const recentSales = recentSaleRows.map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        dealerId: s.dealerId,
        dealerName: s.dealerName,
        customerName: s.customerName ?? undefined,
        customerPhone: s.customerPhone ?? undefined,
        employeeId: s.employeeId,
        employeeName: s.employeeName,
        createdAt: s.createdAt,
        subtotal: s.subtotal,
        discount: s.discount,
        total: s.total,
        amountPaid: s.amountPaid,
        outstandingAmount: s.outstandingAmount,
        paymentMethod: s.paymentMethod,
        paymentBreakdown: s.paymentBreakdown ?? undefined,
        status: s.status,
        notes: s.notes,
        isReversed: s.isReversed,
        items: itemsBySale.get(s.id) || [],
      }));

      // True double-entry per-dealer receivables & payables (matches computeDealerBalance & Reports)
      const receivableDealerIds = new Set<string>();
      const salesByDealer = new Map<string, number>();
      for (const r of salesByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        salesByDealer.set(r.dealerId, Number(r.totalSales || 0));
      }
      const loansByDealer = new Map<string, number>();
      for (const r of loansByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        loansByDealer.set(r.dealerId, Number(r.totalLoans || 0));
      }
      const paidByDealer = new Map<string, number>();
      for (const r of paymentsByDealerRows) {
        receivableDealerIds.add(r.dealerId);
        paidByDealer.set(r.dealerId, Number(r.totalPaid || 0));
      }
      let totalReceivables = 0;
      for (const dealerId of receivableDealerIds) {
        const net =
          (salesByDealer.get(dealerId) || 0) +
          (loansByDealer.get(dealerId) || 0) -
          (paidByDealer.get(dealerId) || 0);
        if (net > 0) totalReceivables += net;
      }

      const payableDealerIds = new Set<string>();
      const takenByDealer = new Map<string, number>();
      for (const r of payablesTakenByDealerRows) {
        payableDealerIds.add(r.dealerId);
        takenByDealer.set(r.dealerId, Number(r.taken || 0));
      }
      const paidToShopByDealer = new Map<string, number>();
      for (const r of payablesPaidByDealerRows) {
        payableDealerIds.add(r.dealerId);
        paidToShopByDealer.set(r.dealerId, Number(r.paid || 0));
      }
      let totalPayables = 0;
      for (const dealerId of payableDealerIds) {
        const net = (takenByDealer.get(dealerId) || 0) - (paidToShopByDealer.get(dealerId) || 0);
        if (net > 0) totalPayables += net;
      }

      const canSeeFinancials = canViewFinancials(ctx);
      return res.json({
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        today,
        kpis: {
          salesTotal: canSeeFinancials ? Number(salesAgg[0]?.salesTotal || 0) : 0,
          salesCount: Number(salesAgg[0]?.salesCount || 0),
          cashCollected: canSeeFinancials ? Number(paymentsAgg[0]?.cashCollected || 0) : 0,
          totalReceivables: canSeeFinancials ? totalReceivables : 0,
          totalPayables: canSeeFinancials ? totalPayables : 0,
          lowStockCount: lowStockItems.length,
        },
        stockValuation: {
          mobilesCount: Number(mobilesAgg[0]?.availableCount || 0),
          mobilesCostValue: canSeeCost ? Number(mobilesAgg[0]?.availableCostValue || 0) : 0,
          mobilesSellingValue: canSeeFinancials ? Number(mobilesAgg[0]?.availableSellingValue || 0) : 0,
          accessoriesSkuCount: accStockRows.length,
          accessoriesPieces: accTotalPieces,
          accessoriesCostValue: canSeeCost ? accCostValue : 0,
          accessoriesSellingValue: canSeeFinancials ? accSellingValue : 0,
        },
        recentSales,
        lowStockItems: lowStockItems.slice(0, 6),
        todayRegister: todayRegRows[0] || null,
      });
    } catch (err) {
      console.error('Failed to load dashboard summary:', err);
      return res.status(500).json({ error: 'Unable to load dashboard summary.' });
    }
  }
);

scalableReadRouter.get(
  '/payments/paginated',
  requireFeature('payments.receipts'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20,
      });

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const method = typeof req.query.method === 'string' ? req.query.method.trim() : 'all';
      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
      const includeReversed = req.query.includeReversed === 'true';

      const filters: SQL[] = [eq(payments.shopId, ctx.shopId)];
      if (!includeReversed) filters.push(ne(payments.isReversed, true));
      if (method && method !== 'all') filters.push(eq(payments.paymentMethod, method));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(payments.receivedAt, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(payments.receivedAt, `${dateTo} 23:59:59`));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(payments.paymentNumber, pattern),
          ilike(payments.dealerName, pattern),
          ilike(payments.referenceNumber, pattern),
          ilike(payments.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(payments).where(whereClause),
        db
          .select()
          .from(payments)
          .where(whereClause)
          .orderBy(desc(payments.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const paymentIds = pageRows.map((p) => p.id);

      const allocRows =
        paymentIds.length > 0
          ? await db
              .select()
              .from(paymentAllocations)
              .where(
                and(
                  eq(paymentAllocations.shopId, ctx.shopId),
                  inArray(paymentAllocations.paymentId, paymentIds)
                )
              )
          : [];

      const allocByPay = new Map<string, Array<{ saleId: string; invoiceNumber: string; amount: number }>>();
      for (const a of allocRows) {
        const list = allocByPay.get(a.paymentId) || [];
        list.push({ saleId: a.saleId, invoiceNumber: a.invoiceNumber, amount: Number(a.amount || 0) });
        allocByPay.set(a.paymentId, list);
      }

      const items = pageRows.map((p) => ({
        ...p,
        amount: Number(p.amount || 0),
        allocations: allocByPay.get(p.id) || [],
      }));

      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error('Failed to load paginated payments:', err);
      return res.status(500).json({ error: 'Unable to load payments.' });
    }
  }
);

scalableReadRouter.get(
  '/expenses/paginated',
  requireFeature('expenses.management'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20,
      });

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
      const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
      const includeReversed = req.query.includeReversed === 'true';

      const filters: SQL[] = [eq(expenses.shopId, ctx.shopId)];
      if (!includeReversed) filters.push(ne(expenses.isReversed, true));
      if (category && category !== 'all') filters.push(eq(expenses.category, category));
      if (dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
        filters.push(gte(expenses.expenseDate, dateFrom));
      }
      if (dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo)) {
        filters.push(lte(expenses.expenseDate, dateTo));
      }
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(expenses.title, pattern),
          ilike(expenses.expenseNumber, pattern),
          ilike(expenses.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, pageRows] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(expenses).where(whereClause),
        db
          .select()
          .from(expenses)
          .where(whereClause)
          .orderBy(desc(expenses.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const items = pageRows.map((e) => ({ ...e, amount: Number(e.amount || 0) }));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error('Failed to load paginated expenses:', err);
      return res.status(500).json({ error: 'Unable to load expenses.' });
    }
  }
);

scalableReadRouter.get(
  '/audit-logs/paginated',
  requireFeature('admin.audit_log'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: 'Forbidden: Audit logs are restricted to Owner and Managers.',
        });
      }
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20,
      });

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const entityType = typeof req.query.entityType === 'string' ? req.query.entityType.trim() : 'all';

      const filters: SQL[] = [eq(auditLogs.shopId, ctx.shopId)];
      if (entityType && entityType !== 'all') filters.push(eq(auditLogs.entityType, entityType));
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(auditLogs.summary, pattern),
          ilike(auditLogs.actorName, pattern),
          ilike(auditLogs.actionVerb, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(auditLogs).where(whereClause),
        db
          .select()
          .from(auditLogs)
          .where(whereClause)
          .orderBy(desc(auditLogs.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error('Failed to load paginated audit logs:', err);
      return res.status(500).json({ error: 'Unable to load audit logs.' });
    }
  }
);

scalableReadRouter.get(
  '/stock/movements/paginated',
  requireFeature('inventory.stock_movements'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20,
      });

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const filters: SQL[] = [eq(stockMovements.shopId, ctx.shopId)];
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(stockMovements.productName, pattern),
          ilike(stockMovements.sku, pattern),
          ilike(stockMovements.notes, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(stockMovements).where(whereClause),
        db
          .select()
          .from(stockMovements)
          .where(whereClause)
          .orderBy(desc(stockMovements.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error('Failed to load paginated stock movements:', err);
      return res.status(500).json({ error: 'Unable to load stock movements.' });
    }
  }
);

scalableReadRouter.get(
  '/stock/adjustments/paginated',
  requireFeature('inventory.stock_adjustments'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({ error: 'Unauthorized: Stock adjustments are restricted to Owner and Manager roles.' });
      }
      const db = getDb();
      const rawLimit = Number(req.query.limit);
      const { page, limit, offset } = parsePaginationParams({
        ...req.query,
        limit: Number.isFinite(rawLimit) && rawLimit >= 1 ? rawLimit : 20,
      });

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const filters: SQL[] = [eq(stockAdjustments.shopId, ctx.shopId)];
      if (q) {
        const pattern = `%${escapeIlikePattern(q)}%`;
        const searchCond = or(
          ilike(stockAdjustments.productName, pattern),
          ilike(stockAdjustments.sku, pattern),
          ilike(stockAdjustments.reason, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, items] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(stockAdjustments).where(whereClause),
        db
          .select()
          .from(stockAdjustments)
          .where(whereClause)
          .orderBy(desc(stockAdjustments.createdAtTs))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      return res.json({ items, page, limit, total, totalPages, hasMore: page < totalPages });
    } catch (err) {
      console.error('Failed to load paginated stock adjustments:', err);
      return res.status(500).json({ error: 'Unable to load stock adjustments.' });
    }
  }
);
