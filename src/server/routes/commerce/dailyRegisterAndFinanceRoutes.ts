import { Router } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureRuntimeSchema, getDb } from '../../../db/index.ts';
import {
  auditLogs,
  dailyRegisters,
  expenses,
  ownerCapitalEntries,
  shops,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canReverseTransactions,
  canViewFinancials,
  formatServerDate,
  formatServerTimestamp,
  isPgUniqueViolation,
  isShopFeatureEnabled,
  makeId,
  requireFeature,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import {
  computeExpectedClosingCash,
  roundPKR,
} from '../../../lib/financialEngine.ts';

import {
  createExpenseSchema,
  createOwnerCapitalSchema,
  unwrapPayload,
  computeDayCashFiguresTx,
  resolveUniqueDocumentNumber,
} from './shared.ts';
import { purgeHistoryForTokens } from '@/server/historyCleanup.ts';

export const dailyRegisterAndFinanceRouter = Router();
dailyRegisterAndFinanceRouter.get('/daily-registers', async (req: AuthenticatedRequest, res) => {
  try {
    await ensureRuntimeSchema();
    const ctx = req.shopCtx!;
    const db = getDb();
    const expensesEnabled = isShopFeatureEnabled(ctx, 'expenses.management');
    const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, 'cash.owner_drawings');
    const rows = await db
      .select()
      .from(dailyRegisters)
      .where(eq(dailyRegisters.shopId, ctx.shopId))
      .orderBy(desc(dailyRegisters.businessDate))
      .limit(90);

    return res.json({
      dailyRegisters: rows.map((r) => ({
        ...r,
        openingCash: Number(r.openingCash),
        cashSalesTotal: Number(r.cashSalesTotal),
        cashPaymentsReceived: Number(r.cashPaymentsReceived),
        cashLoansGiven: Number(r.cashLoansGiven),
        cashSupplierPayments: Number(r.cashSupplierPayments ?? 0),
        cashExpenses: expensesEnabled ? Number(r.cashExpenses) : 0,
        ownerCashAdded:
          ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerCashAdded ?? 0) : 0,
        ownerDrawingsCash:
          ownerDrawingsEnabled && canViewFinancials(ctx) ? Number(r.ownerDrawingsCash ?? 0) : 0,
        expectedClosingCash: Number(r.expectedClosingCash),
        actualClosingCash:
          r.actualClosingCash !== null && r.actualClosingCash !== undefined
            ? Number(r.actualClosingCash)
            : null,
        variance: r.variance !== null && r.variance !== undefined ? Number(r.variance) : null,
      })),
    });
  } catch (err) {
    console.error('Failed to list daily registers:', err);
    return res.status(500).json({ error: 'Unable to load daily registers.' });
  }
});

dailyRegisterAndFinanceRouter.post('/daily-registers', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;
  const raw = unwrapPayload<{
    id?: string;
    businessDate?: string;
    openingCash?: number;
    openingNotes?: string;
  }>(req.body);

  const schema = z.object({
    id: z.string().min(3).max(64).optional(),
    businessDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    openingCash: z.number().nonnegative(),
    openingNotes: z.string().max(400).optional().default(''),
  });
  const parsed = schema.safeParse({
    id: raw.id,
    businessDate: raw.businessDate || formatServerDate(new Date()),
    openingCash: Number(raw.openingCash ?? 0),
    openingNotes: raw.openingNotes || '',
  });
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid daily opening payload.' });
  }

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const d = parsed.data;
    const now = new Date();
    const openedAt = formatServerTimestamp(now);
    const registerId = d.id || makeId('reg');

    const outcome = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(dailyRegisters)
        .where(and(eq(dailyRegisters.shopId, ctx.shopId), eq(dailyRegisters.businessDate, d.businessDate)))
        .limit(1);

      if (existing) {
        if (existing.status === 'open') {
          return { status: 409, body: { error: `Register for ${d.businessDate} is already open.` } };
        }
        return {
          status: 409,
          body: { error: `Register for ${d.businessDate} is already closed. Reopen it to edit.` },
        };
      }

      const [created] = await tx
        .insert(dailyRegisters)
        .values({
          id: registerId,
          shopId: ctx.shopId,
          businessDate: d.businessDate,
          status: 'open',
          openingCash: roundPKR(d.openingCash),
          openedById: authUser.id,
          openedByName: authUser.name,
          openedAt,
          openingNotes: d.openingNotes,
          cashSalesTotal: 0,
          cashPaymentsReceived: 0,
          cashLoansGiven: 0,
          cashSupplierPayments: 0,
          cashExpenses: 0,
          ownerCashAdded: 0,
          ownerDrawingsCash: 0,
          expectedClosingCash: roundPKR(d.openingCash),
          actualClosingCash: null,
          variance: null,
          closedById: null,
          closedByName: null,
          closedAt: null,
          closingNotes: '',
        })
        .returning();

      await tx.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: 'Created',
        entityType: 'DailyRegister',
        entityId: created.id,
        summary: `Opened daily register (${d.businessDate}) with Rs. ${roundPKR(d.openingCash).toLocaleString()}`,
      });

      return { status: 201, body: { register: created } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      return res.status(409).json({ error: 'Register for this date already exists.' });
    }
    console.error('Open daily register failed:', err);
    return res.status(500).json({ error: 'Unable to open daily register.' });
  }
});

dailyRegisterAndFinanceRouter.patch('/daily-registers/:id', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid register ID.' });

  const body = unwrapPayload<{
    action?: 'close' | 'reopen';
    cashExpenses?: number;
    actualClosingCash?: number;
    closingNotes?: string;
    openingCash?: number;
    openingNotes?: string;
  }>(req.body);

  try {
    await ensureRuntimeSchema();
    const db = getDb();
    const now = new Date();

    const outcome = await db.transaction(async (tx) => {
      const [reg] = await tx
        .select()
        .from(dailyRegisters)
        .where(and(eq(dailyRegisters.id, id), eq(dailyRegisters.shopId, ctx.shopId)))
        .for('update')
        .limit(1);

      if (!reg) {
        return { status: 404, body: { error: 'Daily register not found.' } };
      }

      if (body.action === 'reopen') {
        if (!canReverseTransactions(ctx)) {
          return { status: 403, body: { error: 'Only Owner or Manager can reopen a closed register.' } };
        }
        if (reg.status === 'open') {
          return { status: 409, body: { error: 'Daily register is already open.' } };
        }
        const [updated] = await tx
          .update(dailyRegisters)
          .set({
            status: 'open',
            closedById: null,
            closedByName: null,
            closedAt: null,
            actualClosingCash: null,
            variance: null,
          })
          .where(eq(dailyRegisters.id, reg.id))
          .returning();

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Updated',
          entityType: 'DailyRegister',
          entityId: reg.id,
          summary: `Reopened daily register (${reg.businessDate})`,
        });

        return { status: 200, body: { register: updated } };
      }

      if (body.action === 'close') {
        if (reg.status !== 'open') {
          return { status: 409, body: { error: 'Daily register is already closed.' } };
        }
        const expensesEnabled = isShopFeatureEnabled(ctx, 'expenses.management');
        const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, 'cash.owner_drawings');
        const extraCashExpenses = expensesEnabled
          ? Math.max(0, roundPKR(Number(body.cashExpenses ?? 0)))
          : 0;
        const actualCounted = Math.max(0, roundPKR(Number(body.actualClosingCash ?? 0)));
        const closingNotes = String(body.closingNotes || '').trim().slice(0, 500);

        const figures = await computeDayCashFiguresTx(tx, ctx.shopId, reg.businessDate);
        const standaloneCashExp = expensesEnabled ? figures.standaloneCashExpenses : 0;
        const ownerAdded = ownerDrawingsEnabled ? figures.ownerCashAdded : 0;
        const ownerDrawn = ownerDrawingsEnabled ? figures.ownerDrawingsCash : 0;
        const expected = computeExpectedClosingCash({
          openingCash: Number(reg.openingCash),
          cashSalesTotal: figures.cashSalesTotal,
          cashPaymentsReceived: figures.cashPaymentsReceived,
          ownerCashAdded: ownerAdded,
          cashLoansGiven: figures.cashLoansGiven,
          cashSupplierPayments: figures.cashSupplierPayments,
          cashExpenses: standaloneCashExp + extraCashExpenses,
          ownerDrawingsCash: ownerDrawn,
        });
        const variance = actualCounted - expected;

        const [updated] = await tx
          .update(dailyRegisters)
          .set({
            status: 'closed',
            cashSalesTotal: figures.cashSalesTotal,
            cashPaymentsReceived: figures.cashPaymentsReceived,
            cashLoansGiven: figures.cashLoansGiven,
            cashSupplierPayments: figures.cashSupplierPayments,
            cashExpenses: extraCashExpenses,
            ownerCashAdded: ownerAdded,
            ownerDrawingsCash: ownerDrawn,
            expectedClosingCash: expected,
            actualClosingCash: actualCounted,
            variance,
            closedById: authUser.id,
            closedByName: authUser.name,
            closedAt: formatServerTimestamp(now),
            closingNotes,
          })
          .where(eq(dailyRegisters.id, reg.id))
          .returning();

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: formatServerTimestamp(now, true),
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Updated',
          entityType: 'DailyRegister',
          entityId: reg.id,
          summary: `Closed daily register (${reg.businessDate}) · Expected Rs. ${expected.toLocaleString()}, Counted Rs. ${actualCounted.toLocaleString()} (Variance ${variance >= 0 ? '+' : ''}Rs. ${variance.toLocaleString()})`,
        });

        return { status: 200, body: { register: updated } };
      }

      // Update opening cash/notes only while open
      if (reg.status !== 'open') {
        return {
          status: 409,
          body: { error: 'Closed daily register cannot be edited. Reopen the shift first.' },
        };
      }
      const expensesEnabled = isShopFeatureEnabled(ctx, 'expenses.management');
      const ownerDrawingsEnabled = isShopFeatureEnabled(ctx, 'cash.owner_drawings');
      const nextOpening =
        body.openingCash !== undefined ? Math.max(0, roundPKR(Number(body.openingCash))) : Number(reg.openingCash);
      const nextNotes =
        body.openingNotes !== undefined ? String(body.openingNotes).slice(0, 400) : reg.openingNotes;
      const liveFigures = await computeDayCashFiguresTx(tx, ctx.shopId, reg.businessDate);
      const ownerAdded = ownerDrawingsEnabled ? liveFigures.ownerCashAdded : 0;
      const ownerDrawn = ownerDrawingsEnabled ? liveFigures.ownerDrawingsCash : 0;
      const nextExpected = computeExpectedClosingCash({
        openingCash: nextOpening,
        cashSalesTotal: liveFigures.cashSalesTotal,
        cashPaymentsReceived: liveFigures.cashPaymentsReceived,
        ownerCashAdded: ownerAdded,
        cashLoansGiven: liveFigures.cashLoansGiven,
        cashSupplierPayments: liveFigures.cashSupplierPayments,
        cashExpenses: expensesEnabled
          ? liveFigures.standaloneCashExpenses + Number(reg.cashExpenses ?? 0)
          : 0,
        ownerDrawingsCash: ownerDrawn,
      });
      const [updated] = await tx
        .update(dailyRegisters)
        .set({
          openingCash: nextOpening,
          openingNotes: nextNotes,
          cashSalesTotal: liveFigures.cashSalesTotal,
          cashPaymentsReceived: liveFigures.cashPaymentsReceived,
          cashLoansGiven: liveFigures.cashLoansGiven,
          cashSupplierPayments: liveFigures.cashSupplierPayments,
          ownerCashAdded: ownerAdded,
          ownerDrawingsCash: ownerDrawn,
          expectedClosingCash: nextExpected,
        })
        .where(eq(dailyRegisters.id, reg.id))
        .returning();

      await tx.insert(auditLogs).values({
        id: makeId('aud'),
        shopId: ctx.shopId,
        timestamp: formatServerTimestamp(now, true),
        actorId: authUser.id,
        actorName: authUser.name,
        actorRole: ctx.role,
        actionVerb: 'Updated',
        entityType: 'DailyRegister',
        entityId: reg.id,
        summary: `Updated opening cash (${reg.businessDate}) to Rs. ${nextOpening.toLocaleString()}`,
      });

      return { status: 200, body: { register: updated } };
    });

    return res.status(outcome.status).json(outcome.body);
  } catch (err) {
    console.error('Update daily register failed:', err);
    return res.status(500).json({ error: 'Unable to update daily register.' });
  }
});

dailyRegisterAndFinanceRouter.delete('/daily-registers/:id', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  if (!canReverseTransactions(ctx)) {
    return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
  }
  const id = String(req.params.id || '').trim();
  if (!id) return res.status(400).json({ error: 'Invalid register ID.' });

  try {
    const db = getDb();
    await db.transaction(async (tx) => {
      const [reg] = await tx
        .select()
        .from(dailyRegisters)
        .where(and(eq(dailyRegisters.id, id), eq(dailyRegisters.shopId, ctx.shopId)))
        .limit(1);
      if (reg) {
        await tx.delete(dailyRegisters).where(and(eq(dailyRegisters.id, id), eq(dailyRegisters.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [reg.id, reg.businessDate]);
      }
    });
    return res.json({ success: true });
  } catch (err) {
    console.error('Delete daily register failed:', err);
    return res.status(500).json({ error: 'Unable to delete daily register.' });
  }
});

// ---------------------------------------------------------------------------
// Standalone Expense Management (Paid Add-On: pack_expense_management)
// ---------------------------------------------------------------------------

dailyRegisterAndFinanceRouter.get(
  '/expenses',
  requireFeature('expenses.management'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      const db = getDb();
      const rows = await db
        .select()
        .from(expenses)
        .where(eq(expenses.shopId, ctx.shopId))
        .orderBy(desc(expenses.createdAtTs));

      return res.json({
        expenses: rows.map((e) => ({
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
        })),
      });
    } catch (err) {
      console.error('Failed to list expenses:', err);
      return res.status(500).json({ error: 'Unable to fetch expenses.' });
    }
  }
);

dailyRegisterAndFinanceRouter.post(
  '/expenses',
  requireFeature('expenses.management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, 'expense');
    const parsed = createExpenseSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid expense payload.' });
    }

    try {
      await ensureRuntimeSchema();
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: '/api/v1/expenses',
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: 'Expense amount must be greater than zero.' } };
          }

          const [shopRow] = await tx
            .select()
            .from(shops)
            .where(eq(shops.id, ctx.shopId))
            .for('update')
            .limit(1);
          if (!shopRow) return { status: 404, body: { error: 'Shop not found.' } };

          const now = new Date();
          const timestamp = formatServerTimestamp(now);
          const timestampFull = formatServerTimestamp(now, true);
          const expenseDate = input.expenseDate || formatServerDate(now);
          const { docNumber: expenseNumber, nextSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: expenses,
            shopIdCol: expenses.shopId,
            numberCol: expenses.expenseNumber,
            shopId: ctx.shopId,
            prefix: 'EXP',
            baseSeq: Number(shopRow.expenseSeq || 7000),
            candidateNumber: input.expenseNumber,
          });
          await tx
            .update(shops)
            .set({ expenseSeq: nextSeq, updatedAt: new Date() })
            .where(eq(shops.id, ctx.shopId));

          let expenseId = makeId('exp');
          if (input.id) {
            const dup = await tx
              .select({ id: expenses.id })
              .from(expenses)
              .where(eq(expenses.id, input.id))
              .limit(1);
            if (dup.length === 0) expenseId = input.id;
          }

          const [created] = await tx
            .insert(expenses)
            .values({
              id: expenseId,
              shopId: ctx.shopId,
              expenseNumber,
              category: input.category,
              title: input.title.trim(),
              amount: cleanAmount,
              paymentMethod: input.paymentMethod,
              expenseDate,
              recordedAt: timestamp,
              recordedById: authUser.id,
              recordedByName: authUser.name,
              referenceNumber: input.referenceNumber || '',
              notes: input.notes || '',
              idempotencyKey: idempotencyKey || expenseId,
              isReversed: false,
            })
            .returning();

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Created',
            entityType: 'Expense',
            entityId: expenseNumber,
            summary: `Recorded Expense #${expenseNumber} [${input.category}] "${input.title.trim()}" · Rs. ${cleanAmount.toLocaleString()} via ${input.paymentMethod}`,
          });

          return {
            status: 201,
            body: {
              expense: {
                id: created.id,
                expenseNumber: created.expenseNumber,
                category: created.category,
                title: created.title,
                amount: Number(created.amount),
                paymentMethod: created.paymentMethod,
                expenseDate: created.expenseDate,
                recordedAt: created.recordedAt,
                recordedById: created.recordedById,
                recordedByName: created.recordedByName,
                referenceNumber: created.referenceNumber || '',
                notes: created.notes || '',
                idempotencyKey: created.idempotencyKey,
                syncStatus: 'synced' as const,
                isReversed: created.isReversed,
              },
            },
          };
        },
      });

      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Create expense failed:', err);
      return res.status(500).json({ error: 'Unable to record expense.' });
    }
  }
);

dailyRegisterAndFinanceRouter.delete(
  '/expenses/:id',
  requireFeature('expenses.management'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Invalid expense ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(expenses)
          .where(and(eq(expenses.id, id), eq(expenses.shopId, ctx.shopId)))
          .limit(1);
        if (!row) return { status: 404, body: { error: 'Expense not found.' } };

        await tx.delete(expenses).where(and(eq(expenses.id, id), eq(expenses.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [row.id, row.expenseNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete expense failed:', err);
      return res.status(500).json({ error: 'Unable to delete expense.' });
    }
  }
);

// ---------------------------------------------------------------------------
// Owner Profit Drawings & Capital Deposits (cash.owner_drawings)
// ---------------------------------------------------------------------------

dailyRegisterAndFinanceRouter.get(
  '/owner-capital',
  requireFeature('cash.owner_drawings'),
  async (req: AuthenticatedRequest, res) => {
    try {
      await ensureRuntimeSchema();
      const ctx = req.shopCtx!;
      if (!canViewFinancials(ctx)) {
        return res.status(403).json({
          error: 'Forbidden: Owner capital records are restricted to Owner and Managers.',
        });
      }
      const db = getDb();
      const rows = await db
        .select()
        .from(ownerCapitalEntries)
        .where(eq(ownerCapitalEntries.shopId, ctx.shopId))
        .orderBy(desc(ownerCapitalEntries.createdAtTs));

      return res.json({
        ownerCapitalEntries: rows.map((o) => ({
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
        })),
      });
    } catch (err) {
      console.error('Failed to list owner capital entries:', err);
      return res.status(500).json({ error: 'Unable to fetch owner capital entries.' });
    }
  }
);

dailyRegisterAndFinanceRouter.post(
  '/owner-capital',
  requireFeature('cash.owner_drawings'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    const authUser = req.authUser!;
    if (ctx.role !== 'owner' && !canReverseTransactions(ctx)) {
      return res.status(403).json({
        error: 'Unauthorized: Owner or permitted Manager required for Profit Drawings / Capital Deposits.',
      });
    }
    const idempotencyKey = extractIdempotencyKey(req);
    const rawPayload = unwrapPayload(req.body, 'ownerCapitalEntry');
    const parsed = createOwnerCapitalSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid owner capital entry payload.' });
    }

    try {
      await ensureRuntimeSchema();
      const result = await executeIdempotent({
        shopId: ctx.shopId,
        idempotencyKey,
        endpoint: '/api/v1/owner-capital',
        requestBody: parsed.data,
        run: async (tx) => {
          const input = parsed.data;
          const cleanAmount = roundPKR(input.amount);
          if (cleanAmount <= 0) {
            return { status: 400, body: { error: 'Amount must be greater than zero.' } };
          }

          const [shopRow] = await tx
            .select()
            .from(shops)
            .where(eq(shops.id, ctx.shopId))
            .for('update')
            .limit(1);
          if (!shopRow) return { status: 404, body: { error: 'Shop not found.' } };

          const now = new Date();
          const timestamp = formatServerTimestamp(now);
          const timestampFull = formatServerTimestamp(now, true);
          const entryDate = input.entryDate || formatServerDate(now);
          const { docNumber: entryNumber, nextSeq } = await resolveUniqueDocumentNumber({
            tx,
            table: ownerCapitalEntries,
            shopIdCol: ownerCapitalEntries.shopId,
            numberCol: ownerCapitalEntries.entryNumber,
            shopId: ctx.shopId,
            prefix: 'OWN',
            baseSeq: Number(shopRow.ownerEntrySeq || 8000),
            candidateNumber: input.entryNumber,
          });
          await tx
            .update(shops)
            .set({ ownerEntrySeq: nextSeq, updatedAt: new Date() })
            .where(eq(shops.id, ctx.shopId));

          let entryId = makeId('own');
          if (input.id) {
            const dup = await tx
              .select({ id: ownerCapitalEntries.id })
              .from(ownerCapitalEntries)
              .where(eq(ownerCapitalEntries.id, input.id))
              .limit(1);
            if (dup.length === 0) entryId = input.id;
          }

          const [created] = await tx
            .insert(ownerCapitalEntries)
            .values({
              id: entryId,
              shopId: ctx.shopId,
              entryNumber,
              entryType: input.entryType,
              amount: cleanAmount,
              paymentMethod: input.paymentMethod,
              entryDate,
              recordedAt: timestamp,
              recordedById: authUser.id,
              recordedByName: authUser.name,
              notes: input.notes || '',
              idempotencyKey: idempotencyKey || entryId,
              isReversed: false,
            })
            .returning();

          const verbLabel = input.entryType === 'withdrawal' ? 'Profit Withdrawal (Drawing)' : 'Capital Deposit / Return';
          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Created',
            entityType: 'OwnerCapital',
            entityId: entryNumber,
            summary: `${verbLabel} #${entryNumber} · Rs. ${cleanAmount.toLocaleString()} via ${input.paymentMethod}${input.notes ? ` (${input.notes})` : ''}`,
          });

          return {
            status: 201,
            body: {
              ownerCapitalEntry: {
                id: created.id,
                entryNumber: created.entryNumber,
                entryType: created.entryType as 'withdrawal' | 'deposit',
                amount: Number(created.amount),
                paymentMethod: created.paymentMethod,
                entryDate: created.entryDate,
                recordedAt: created.recordedAt,
                recordedById: created.recordedById,
                recordedByName: created.recordedByName,
                notes: created.notes || '',
                idempotencyKey: created.idempotencyKey,
                syncStatus: 'synced' as const,
                isReversed: created.isReversed,
              },
            },
          };
        },
      });

      return res.status(result.status).json(result.body);
    } catch (err) {
      console.error('Create owner capital entry failed:', err);
      return res.status(500).json({ error: 'Unable to record owner capital entry.' });
    }
  }
);

dailyRegisterAndFinanceRouter.delete(
  '/owner-capital/:id',
  requireFeature('cash.owner_drawings'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const id = String(req.params.id || '').trim();
    if (!id) return res.status(400).json({ error: 'Invalid entry ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(ownerCapitalEntries)
          .where(and(eq(ownerCapitalEntries.id, id), eq(ownerCapitalEntries.shopId, ctx.shopId)))
          .limit(1);
        if (!row) return { status: 404, body: { error: 'Owner capital entry not found.' } };

        await tx
          .delete(ownerCapitalEntries)
          .where(and(eq(ownerCapitalEntries.id, id), eq(ownerCapitalEntries.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [row.id, row.entryNumber]);
        return { status: 200, body: { success: true } };
      });
      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete owner capital entry failed:', err);
      return res.status(500).json({ error: 'Unable to delete owner capital entry.' });
    }
  }
);
