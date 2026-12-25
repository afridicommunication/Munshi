import { Router } from 'express';
import { and, asc, eq, ilike, inArray, ne, or, sql, type SQL } from 'drizzle-orm';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  dealerLoans,
  dealers,
  payments,
  saleItems,
  sales,
  supplierPayments,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canManageDealers,
  formatServerDate,
  formatServerTimestamp,
  isPgUniqueViolation,
  makeId,
  requireFeature,
} from '../../auth.ts';
import {
  computeDealerBalance,
  computeDealerLedger,
  computeDealerPayableBalance,
  computeDealerTotalLoans,
  computeDealerTotalPaid,
  computeDealerTotalPaidToShop,
  computeDealerTotalSales,
  computeDealerTotalTakenFromShop,
  computeSupplierPayableLedger,
  roundPKR,
} from '../../../lib/financialEngine.ts';
import { normalizePhoneKey } from '../../../lib/hardening.ts';
import type {
  DealerLoan,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../../../types/index.ts';

import { dealerSchema } from './schemas.ts';

export const dealersAdminRouter = Router();

dealersAdminRouter.get(
  '/dealers/paginated',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const rawPage = Number(req.query.page);
      const rawLimit = Number(req.query.limit);
      const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
      const limit =
        Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(100, Math.floor(rawLimit)) : 20;
      const offset = (page - 1) * limit;

      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      const accountType = typeof req.query.accountType === 'string' ? req.query.accountType.trim() : 'all';
      const city = typeof req.query.city === 'string' ? req.query.city.trim() : 'all';
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';

      const filters: SQL[] = [eq(dealers.shopId, ctx.shopId)];
      if (accountType && accountType !== 'all') {
        if (accountType === 'customer') {
          const cond = or(eq(dealers.accountType, 'customer'), eq(dealers.accountType, 'both'));
          if (cond) filters.push(cond);
        } else if (accountType === 'supplier') {
          const cond = or(eq(dealers.accountType, 'supplier'), eq(dealers.accountType, 'both'));
          if (cond) filters.push(cond);
        } else {
          filters.push(eq(dealers.accountType, accountType));
        }
      }
      if (city && city !== 'all') filters.push(eq(dealers.city, city));
      if (status && status !== 'all') filters.push(eq(dealers.status, status));
      if (q) {
        const escaped = q.replace(/[%_\\]/g, '\\$&');
        const pattern = `%${escaped}%`;
        const searchCond = or(
          ilike(dealers.businessName, pattern),
          ilike(dealers.contactPerson, pattern),
          ilike(dealers.phone, pattern),
          ilike(dealers.city, pattern)
        );
        if (searchCond) filters.push(searchCond);
      }

      const whereClause = and(...filters);
      const [countRows, pageRows] = await Promise.all([
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(dealers)
          .where(whereClause),
        db
          .select()
          .from(dealers)
          .where(whereClause)
          .orderBy(asc(dealers.businessName))
          .limit(limit)
          .offset(offset),
      ]);

      const total = Number(countRows[0]?.count || 0);
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const dealerIds = pageRows.map((d) => d.id);

      const [salesAgg, loansAgg, paysAgg, supPurAgg, supPayAgg] =
        dealerIds.length > 0
          ? await Promise.all([
              db
                .select({
                  dealerId: sales.dealerId,
                  totalSales: sql<number>`coalesce(sum(${sales.total}), 0)::bigint`,
                })
                .from(sales)
                .where(
                  and(
                    eq(sales.shopId, ctx.shopId),
                    ne(sales.isReversed, true),
                    inArray(sales.dealerId, dealerIds)
                  )
                )
                .groupBy(sales.dealerId),
              db
                .select({
                  dealerId: dealerLoans.dealerId,
                  totalLoans: sql<number>`coalesce(sum(${dealerLoans.amount}), 0)::bigint`,
                })
                .from(dealerLoans)
                .where(
                  and(
                    eq(dealerLoans.shopId, ctx.shopId),
                    ne(dealerLoans.isReversed, true),
                    inArray(dealerLoans.dealerId, dealerIds)
                  )
                )
                .groupBy(dealerLoans.dealerId),
              db
                .select({
                  dealerId: payments.dealerId,
                  totalPaid: sql<number>`coalesce(sum(${payments.amount}), 0)::bigint`,
                })
                .from(payments)
                .where(
                  and(
                    eq(payments.shopId, ctx.shopId),
                    ne(payments.isReversed, true),
                    inArray(payments.dealerId, dealerIds)
                  )
                )
                .groupBy(payments.dealerId),
              db
                .select({
                  dealerId: supplierPurchases.dealerId,
                  totalTaken: sql<number>`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`,
                })
                .from(supplierPurchases)
                .where(
                  and(
                    eq(supplierPurchases.shopId, ctx.shopId),
                    ne(supplierPurchases.isReversed, true),
                    inArray(supplierPurchases.dealerId, dealerIds)
                  )
                )
                .groupBy(supplierPurchases.dealerId),
              db
                .select({
                  dealerId: supplierPayments.dealerId,
                  totalPaidToShop: sql<number>`coalesce(sum(${supplierPayments.amount}), 0)::bigint`,
                })
                .from(supplierPayments)
                .where(
                  and(
                    eq(supplierPayments.shopId, ctx.shopId),
                    ne(supplierPayments.isReversed, true),
                    inArray(supplierPayments.dealerId, dealerIds)
                  )
                )
                .groupBy(supplierPayments.dealerId),
            ])
          : [[], [], [], [], []];

      const salesMap = new Map(salesAgg.map((r) => [r.dealerId, Number(r.totalSales || 0)]));
      const loansMap = new Map(loansAgg.map((r) => [r.dealerId, Number(r.totalLoans || 0)]));
      const paysMap = new Map(paysAgg.map((r) => [r.dealerId, Number(r.totalPaid || 0)]));
      const supPurMap = new Map(supPurAgg.map((r) => [r.dealerId, Number(r.totalTaken || 0)]));
      const supPayMap = new Map(supPayAgg.map((r) => [r.dealerId, Number(r.totalPaidToShop || 0)]));

      const showFinancials = ctx.role === 'owner' || ctx.role === 'manager';
      const items = pageRows.map((d) => {
        const totalSales = salesMap.get(d.id) || 0;
        const totalLoans = loansMap.get(d.id) || 0;
        const totalPaid = paysMap.get(d.id) || 0;
        const balance = Math.max(0, totalSales + totalLoans - totalPaid);
        const totalTaken = showFinancials ? supPurMap.get(d.id) || 0 : 0;
        const totalPaidToShop = showFinancials ? supPayMap.get(d.id) || 0 : 0;
        const payableBalance = showFinancials ? Math.max(0, totalTaken - totalPaidToShop) : 0;

        return {
          ...d,
          creditLimit: Number(d.creditLimit || 0),
          balance,
          totalSales: showFinancials ? totalSales : 0,
          totalLoans: showFinancials ? totalLoans : 0,
          totalPaid: showFinancials ? totalPaid : 0,
          totalTaken,
          totalPaidToShop,
          payableBalance,
        };
      });

      return res.json({
        items,
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      });
    } catch (err) {
      console.error('Failed to load paginated dealers:', err);
      return res.status(500).json({ error: 'Unable to load dealers.' });
    }
  }
);

dealersAdminRouter.get(
  '/dealers/:id/summary',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const dealerId = String(req.params.id || '').trim();
      const db = getDb();

      const [dealerRow] = await db
        .select()
        .from(dealers)
        .where(and(eq(dealers.id, dealerId), eq(dealers.shopId, ctx.shopId)))
        .limit(1);
      if (!dealerRow) return res.status(404).json({ error: 'Dealer not found.' });

      const [salesAgg, loansAgg, paysAgg, supPurAgg, supPayAgg] = await Promise.all([
        db
          .select({
            billsCount: sql<number>`count(*)::int`,
            totalSales: sql<number>`coalesce(sum(${sales.total}), 0)::bigint`,
          })
          .from(sales)
          .where(
            and(eq(sales.shopId, ctx.shopId), eq(sales.dealerId, dealerId), ne(sales.isReversed, true))
          ),
        db
          .select({
            loansCount: sql<number>`count(*)::int`,
            totalLoans: sql<number>`coalesce(sum(${dealerLoans.amount}), 0)::bigint`,
          })
          .from(dealerLoans)
          .where(
            and(
              eq(dealerLoans.shopId, ctx.shopId),
              eq(dealerLoans.dealerId, dealerId),
              ne(dealerLoans.isReversed, true)
            )
          ),
        db
          .select({
            paymentsCount: sql<number>`count(*)::int`,
            totalPaid: sql<number>`coalesce(sum(${payments.amount}), 0)::bigint`,
          })
          .from(payments)
          .where(
            and(
              eq(payments.shopId, ctx.shopId),
              eq(payments.dealerId, dealerId),
              ne(payments.isReversed, true)
            )
          ),
        db
          .select({
            purchasesCount: sql<number>`count(*)::int`,
            totalTaken: sql<number>`coalesce(sum(${supplierPurchases.totalAmount}), 0)::bigint`,
          })
          .from(supplierPurchases)
          .where(
            and(
              eq(supplierPurchases.shopId, ctx.shopId),
              eq(supplierPurchases.dealerId, dealerId),
              ne(supplierPurchases.isReversed, true)
            )
          ),
        db
          .select({
            supplierPaymentsCount: sql<number>`count(*)::int`,
            totalPaidToShop: sql<number>`coalesce(sum(${supplierPayments.amount}), 0)::bigint`,
          })
          .from(supplierPayments)
          .where(
            and(
              eq(supplierPayments.shopId, ctx.shopId),
              eq(supplierPayments.dealerId, dealerId),
              ne(supplierPayments.isReversed, true)
            )
          ),
      ]);

      const showFinancials = ctx.role === 'owner' || ctx.role === 'manager';
      const totalSales = Number(salesAgg[0]?.totalSales || 0);
      const totalLoans = Number(loansAgg[0]?.totalLoans || 0);
      const totalPaid = Number(paysAgg[0]?.totalPaid || 0);
      const balance = Math.max(0, totalSales + totalLoans - totalPaid);
      const totalTaken = showFinancials ? Number(supPurAgg[0]?.totalTaken || 0) : 0;
      const totalPaidToShop = showFinancials ? Number(supPayAgg[0]?.totalPaidToShop || 0) : 0;
      const payableBalance = showFinancials ? Math.max(0, totalTaken - totalPaidToShop) : 0;

      return res.json({
        dealer: {
          ...dealerRow,
          creditLimit: Number(dealerRow.creditLimit || 0),
        },
        receivable: {
          billsCount: Number(salesAgg[0]?.billsCount || 0),
          loansCount: showFinancials ? Number(loansAgg[0]?.loansCount || 0) : 0,
          paymentsCount: Number(paysAgg[0]?.paymentsCount || 0),
          totalSales: showFinancials ? totalSales : 0,
          totalLoans: showFinancials ? totalLoans : 0,
          totalPaid: showFinancials ? totalPaid : 0,
          balance,
        },
        payable: {
          purchasesCount: showFinancials ? Number(supPurAgg[0]?.purchasesCount || 0) : 0,
          supplierPaymentsCount: showFinancials ? Number(supPayAgg[0]?.supplierPaymentsCount || 0) : 0,
          totalTaken,
          totalPaidToShop,
          payableBalance,
        },
      });
    } catch (err) {
      console.error('Failed to load dealer summary:', err);
      return res.status(500).json({ error: 'Unable to load dealer summary.' });
    }
  }
);

dealersAdminRouter.get(
  '/dealers',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const db = getDb();
      const [dealerRows, saleRows, loanRows, paymentRows, supPurRows, supPayRows] = await Promise.all([
        db.select().from(dealers).where(eq(dealers.shopId, ctx.shopId)).limit(1000),
        db
          .select({
            id: sales.id,
            dealerId: sales.dealerId,
            total: sales.total,
            isReversed: sales.isReversed,
          })
          .from(sales)
          .where(eq(sales.shopId, ctx.shopId)),
        db
          .select({
            id: dealerLoans.id,
            dealerId: dealerLoans.dealerId,
            amount: dealerLoans.amount,
            isReversed: dealerLoans.isReversed,
          })
          .from(dealerLoans)
          .where(eq(dealerLoans.shopId, ctx.shopId)),
        db
          .select({
            id: payments.id,
            dealerId: payments.dealerId,
            amount: payments.amount,
            isReversed: payments.isReversed,
          })
          .from(payments)
          .where(eq(payments.shopId, ctx.shopId)),
        db
          .select({
            id: supplierPurchases.id,
            dealerId: supplierPurchases.dealerId,
            totalAmount: supplierPurchases.totalAmount,
            isReversed: supplierPurchases.isReversed,
          })
          .from(supplierPurchases)
          .where(eq(supplierPurchases.shopId, ctx.shopId)),
        db
          .select({
            id: supplierPayments.id,
            dealerId: supplierPayments.dealerId,
            amount: supplierPayments.amount,
            isReversed: supplierPayments.isReversed,
          })
          .from(supplierPayments)
          .where(eq(supplierPayments.shopId, ctx.shopId)),
      ]);

      const mappedSales = saleRows.map((s) => ({
        ...s,
        items: [],
        subtotal: Number(s.total),
        discount: 0,
        total: Number(s.total),
        amountPaid: 0,
        outstandingAmount: 0,
      })) as unknown as Sale[];
      const mappedLoans = loanRows.map((l) => ({
        ...l,
        amount: Number(l.amount),
      })) as unknown as DealerLoan[];
      const mappedPayments = paymentRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: [],
      })) as unknown as Payment[];
      const mappedSupPurchases = supPurRows.map((p) => ({
        ...p,
        totalAmount: Number(p.totalAmount),
        amountPaid: 0,
        balanceOwed: 0,
      })) as unknown as SupplierPurchase[];
      const mappedSupPayments = supPayRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: [],
      })) as unknown as SupplierPayment[];

      const showFinancials = ctx.role === 'owner' || ctx.role === 'manager';
      return res.json({
        dealers: dealerRows.map((d) => ({
          id: d.id,
          businessName: d.businessName,
          accountType: d.accountType || 'customer',
          contactPerson: d.contactPerson,
          phone: d.phone,
          whatsapp: d.whatsapp,
          address: d.address,
          city: d.city,
          notes: d.notes,
          creditLimit: Number(d.creditLimit),
          status: d.status,
          createdAt: d.createdAt,
          isWalkIn: d.isWalkIn,
          currentBalance: computeDealerBalance(mappedSales, mappedLoans, mappedPayments, d.id),
          totalSales: showFinancials ? computeDealerTotalSales(mappedSales, d.id) : 0,
          totalLoans: showFinancials ? computeDealerTotalLoans(mappedLoans, d.id) : 0,
          totalPaid: showFinancials ? computeDealerTotalPaid(mappedPayments, d.id) : 0,
          payableBalance: showFinancials ? computeDealerPayableBalance(mappedSupPurchases, mappedSupPayments, d.id) : 0,
          totalTaken: showFinancials ? computeDealerTotalTakenFromShop(mappedSupPurchases, d.id) : 0,
          totalPaidToShop: showFinancials ? computeDealerTotalPaidToShop(mappedSupPayments, d.id) : 0,
        })),
      });
    } catch (err) {
      console.error('Failed to list dealers:', err);
      return res.status(500).json({ error: 'Unable to load dealers.' });
    }
  });

dealersAdminRouter.post(
  '/dealers',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    const parsed = dealerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Please enter a valid dealer name.' });
    }

    // Sales workers cannot assign credit limits or create inactive accounts
    const requestedLimit = roundPKR(parsed.data.creditLimit);
    if (!canManageDealers(ctx) && requestedLimit > 0) {
      return res
        .status(403)
        .json({ error: 'Unauthorized: Only Managers or Owners can assign dealer credit limits.' });
    }

    try {
      const db = getDb();
      let id = makeId('dlr');
      if (parsed.data.id) {
        const collision = await db
          .select({ id: dealers.id })
          .from(dealers)
          .where(eq(dealers.id, parsed.data.id))
          .limit(1);
        if (collision.length === 0) id = parsed.data.id;
      }
      const createdAt = formatServerDate();
      const incomingPhoneKey = normalizePhoneKey(parsed.data.phone);

      // Strict duplicate check on normalized dealer phone within shop
      if (incomingPhoneKey.length >= 7) {
        const existingDealers = await db
          .select({ id: dealers.id, businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn })
          .from(dealers)
          .where(eq(dealers.shopId, ctx.shopId));
        const phoneConflict = existingDealers.find(
          (d) => !d.isWalkIn && normalizePhoneKey(d.phone) === incomingPhoneKey
        );
        if (phoneConflict) {
          return res.status(409).json({
            error: `Duplicate phone blocked: ${parsed.data.phone} already belongs to dealer "${phoneConflict.businessName}".`,
          });
        }
      }

      await db.transaction(async (tx) => {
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
          status: canManageDealers(ctx) ? parsed.data.status : 'active',
          createdAt,
        });

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(new Date(), true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Created',
          entityType: 'Dealer',
          entityId: id,
          summary: `Added dealer ${parsed.data.businessName} (Limit: Rs. ${(canManageDealers(ctx) ? requestedLimit : 0).toLocaleString()})`,
        });
      });

      return res.status(201).json({
        dealer: {
          ...parsed.data,
          id,
          creditLimit: canManageDealers(ctx) ? requestedLimit : 0,
          createdAt,
        },
      });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'A dealer with this phone number already exists in this shop.' });
      }
      console.error('Failed to create dealer:', err);
      return res.status(500).json({ error: 'Unable to create dealer.' });
    }
  });

dealersAdminRouter.patch(
  '/dealers/:id',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (!canManageDealers(ctx)) {
      return res
        .status(403)
        .json({ error: 'Unauthorized: Updating dealer profiles and credit limits requires Manager or Owner privileges.' });
    }

    const parsed = dealerSchema.partial().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid dealer update payload.' });

    try {
      const db = getDb();
      const id = String(req.params.id || '').trim();
      const [existing] = await db
        .select()
        .from(dealers)
        .where(and(eq(dealers.id, id), eq(dealers.shopId, ctx.shopId)))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Dealer not found.' });

      if (parsed.data.phone !== undefined && !existing.isWalkIn) {
        const incomingPhoneKey = normalizePhoneKey(parsed.data.phone);
        if (incomingPhoneKey.length >= 7) {
          const existingDealers = await db
            .select({ id: dealers.id, businessName: dealers.businessName, phone: dealers.phone, isWalkIn: dealers.isWalkIn })
            .from(dealers)
            .where(eq(dealers.shopId, ctx.shopId));
          const phoneConflict = existingDealers.find(
            (d) => d.id !== id && !d.isWalkIn && normalizePhoneKey(d.phone) === incomingPhoneKey
          );
          if (phoneConflict) {
            return res.status(409).json({
              error: `Duplicate phone blocked: ${parsed.data.phone} already belongs to dealer "${phoneConflict.businessName}".`,
            });
          }
        }
      }

      await db
        .update(dealers)
        .set({
          businessName: parsed.data.businessName ?? existing.businessName,
          accountType: parsed.data.accountType ?? existing.accountType,
          contactPerson: parsed.data.contactPerson ?? existing.contactPerson,
          phone: parsed.data.phone ?? existing.phone,
          whatsapp: parsed.data.whatsapp ?? existing.whatsapp,
          address: parsed.data.address ?? existing.address,
          city: parsed.data.city ?? existing.city,
          notes: parsed.data.notes ?? existing.notes,
          creditLimit:
            parsed.data.creditLimit !== undefined
              ? roundPKR(parsed.data.creditLimit)
              : existing.creditLimit,
          status: parsed.data.status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(dealers.id, id));

      await db.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(new Date(), true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: 'Updated',
        entityType: 'Dealer',
        entityId: id,
        summary: `Updated dealer ${parsed.data.businessName ?? existing.businessName}`,
      });

      return res.json({ success: true });
    } catch (err) {
      if (isPgUniqueViolation(err)) {
        return res.status(409).json({ error: 'A dealer with this phone number already exists in this shop.' });
      }
      console.error('Failed to update dealer:', err);
      return res.status(500).json({ error: 'Unable to update dealer.' });
    }
  });

dealersAdminRouter.get(
  '/dealers/:id/ledger',
  requireFeature('dealers.credit_ledger'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const ctx = req.shopCtx!;
      const dealerId = String(req.params.id || '').trim();
      const db = getDb();

      const [dealerRow] = await db
        .select()
        .from(dealers)
        .where(and(eq(dealers.id, dealerId), eq(dealers.shopId, ctx.shopId)))
        .limit(1);
      if (!dealerRow) return res.status(404).json({ error: 'Dealer not found.' });

      const [saleRows, loanRows, paymentRows, supPurRows, supPayRows] = await Promise.all([
        db
          .select()
          .from(sales)
          .where(and(eq(sales.shopId, ctx.shopId), eq(sales.dealerId, dealerId))),
        db
          .select()
          .from(dealerLoans)
          .where(and(eq(dealerLoans.shopId, ctx.shopId), eq(dealerLoans.dealerId, dealerId))),
        db
          .select()
          .from(payments)
          .where(and(eq(payments.shopId, ctx.shopId), eq(payments.dealerId, dealerId))),
        db
          .select()
          .from(supplierPurchases)
          .where(and(eq(supplierPurchases.shopId, ctx.shopId), eq(supplierPurchases.dealerId, dealerId))),
        db
          .select()
          .from(supplierPayments)
          .where(and(eq(supplierPayments.shopId, ctx.shopId), eq(supplierPayments.dealerId, dealerId))),
      ]);

      const dealerSaleIds = saleRows.map((s) => s.id);
      const itemRows: Array<typeof saleItems.$inferSelect> = [];
      for (let i = 0; i < dealerSaleIds.length; i += 500) {
        const chunk = dealerSaleIds.slice(i, i + 500);
        const rows = await db
          .select()
          .from(saleItems)
          .where(and(eq(saleItems.shopId, ctx.shopId), inArray(saleItems.saleId, chunk)));
        itemRows.push(...rows);
      }

      const itemsBySale = new Map<string, typeof itemRows>();
      for (const it of itemRows) {
        const list = itemsBySale.get(it.saleId) || [];
        list.push(it);
        itemsBySale.set(it.saleId, list);
      }

      const mappedSales = saleRows.map((s) => ({
        ...s,
        subtotal: Number(s.subtotal),
        discount: Number(s.discount),
        total: Number(s.total),
        amountPaid: Number(s.amountPaid),
        outstandingAmount: Number(s.outstandingAmount),
        items: (itemsBySale.get(s.id) || []).map((it) => ({
          ...it,
          imeis: it.imeisSnapshot ?? undefined,
        })),
      })) as unknown as Sale[];
      const mappedLoans = loanRows.map((l) => ({
        ...l,
        amount: Number(l.amount),
      })) as unknown as DealerLoan[];
      const mappedPayments = paymentRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: [],
      })) as unknown as Payment[];
      const mappedSupPurchases = supPurRows.map((p) => ({
        ...p,
        totalAmount: Number(p.totalAmount),
        amountPaid: 0,
        balanceOwed: 0,
      })) as unknown as SupplierPurchase[];
      const mappedSupPayments = supPayRows.map((p) => ({
        ...p,
        amount: Number(p.amount),
        allocations: [],
      })) as unknown as SupplierPayment[];

      const showFinancials = ctx.role === 'owner' || ctx.role === 'manager';
      const ledger = computeDealerLedger(mappedSales, mappedLoans, mappedPayments, dealerId);
      const balance = computeDealerBalance(mappedSales, mappedLoans, mappedPayments, dealerId);
      const payableLedger = showFinancials
        ? computeSupplierPayableLedger(mappedSupPurchases, mappedSupPayments, dealerId)
        : [];
      const payableBalance = showFinancials
        ? computeDealerPayableBalance(mappedSupPurchases, mappedSupPayments, dealerId)
        : 0;
      const totalTaken = showFinancials
        ? computeDealerTotalTakenFromShop(mappedSupPurchases, dealerId)
        : 0;
      const totalPaidToShop = showFinancials
        ? computeDealerTotalPaidToShop(mappedSupPayments, dealerId)
        : 0;

      return res.json({
        dealerId,
        balance,
        ledger,
        payableBalance,
        totalTaken,
        totalPaidToShop,
        payableLedger,

        businessName: dealerRow.businessName,
        currentBalance: balance,
        totalSales: showFinancials ? computeDealerTotalSales(mappedSales, dealerId) : 0,
        totalLoans: showFinancials ? computeDealerTotalLoans(mappedLoans, dealerId) : 0,
        totalPaid: showFinancials ? computeDealerTotalPaid(mappedPayments, dealerId) : 0,
      });
    } catch (err) {
      console.error('Failed to build dealer ledger:', err);
      return res.status(500).json({ error: 'Unable to load dealer ledger.' });
    }
  });
