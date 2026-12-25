import { Router } from 'express';
import { and, eq, or } from 'drizzle-orm';
import { getDb } from '../../../db/index.ts';
import {
  auditLogs,
  dealerLoans,
  dealers,
  expenses,
  inventoryLocations,
  mobileUnits,
  ownerCapitalEntries,
  paymentAllocations,
  payments,
  saleItems,
  sales,
  supplierPaymentAllocations,
  supplierPayments,
  supplierPurchases,
} from '../../../db/schema.ts';
import {
  AuthenticatedRequest,
  canAdjustInventory,
  canReverseTransactions,
  formatServerTimestamp,
  getFeatureRestriction,
  makeId,
  requireFeature,
} from '../../auth.ts';
import { executeIdempotent, extractIdempotencyKey } from '../../idempotency.ts';
import { purgeHistoryForTokens } from '../../historyCleanup.ts';
import {
  countOtherMobileUnitsForPurchase,
  findLinkedSupplierPurchaseForMobileUnit,
  planMobileUnitPurchaseReconciliation,
  roundPKR,
} from '../../../lib/financialEngine.ts';

import {
  reversalSchema,
  unwrapPayload,
  deleteSaleCascadeInTx,
  reconcileTruncatedPaymentFields,
  restoreInventoryIncrementTx,
  restoreSoldStockForSaleItemsTx,
} from './shared.ts';

export const reversalAndDeleteRouter = Router();
reversalAndDeleteRouter.post('/reversals', async (req: AuthenticatedRequest, res) => {
  const ctx = req.shopCtx!;
  const authUser = req.authUser!;

  if (!canReverseTransactions(ctx)) {
    return res
      .status(403)
      .json({ error: 'Unauthorized: Reversing transactions requires Owner or permitted Manager role.' });
  }

  const idempotencyKey = extractIdempotencyKey(req);
  const rawPayload = unwrapPayload(req.body);
  const parsed = reversalSchema.safeParse(rawPayload);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Valid reversal target and reason (min 5 chars) required.' });
  }

  // Dynamic feature enforcement per reversal target type
  const reversalFeatureKey =
    parsed.data.targetType === 'sale'
      ? 'sales.reversals'
      : parsed.data.targetType === 'payment'
        ? 'payments.receipts'
        : parsed.data.targetType === 'supplier_purchase' || parsed.data.targetType === 'supplier_payment'
          ? 'dealers.directory'
          : parsed.data.targetType === 'expense'
            ? 'expenses.management'
            : parsed.data.targetType === 'owner_capital'
              ? 'cash.owner_drawings'
              : 'dealers.cash_loans';
  const reversalGuard = getFeatureRestriction(ctx.resolvedFeatures, reversalFeatureKey);
  if (reversalGuard) {
    return res.status(reversalGuard.status).json(reversalGuard.body);
  }

  try {
    const result = await executeIdempotent({
      shopId: ctx.shopId,
      idempotencyKey,
      endpoint: '/api/v1/reversals',
      requestBody: parsed.data,
      run: async (tx) => {
        const {
          targetType,
          saleId,
          paymentId,
          loanId,
          purchaseId,
          supplierPaymentId,
          expenseId,
          ownerEntryId,
          entryId,
          reason,
        } = parsed.data;
        const now = new Date();
        const timestamp = formatServerTimestamp(now);
        const timestampFull = formatServerTimestamp(now, true);

        if (targetType === 'sale') {
          if (!saleId) return { status: 400, body: { error: 'Missing saleId for reversal.' } };
          const [saleRow] = await tx
            .select()
            .from(sales)
            .where(and(eq(sales.id, saleId), eq(sales.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (!saleRow) return { status: 404, body: { error: 'Sale not found.' } };
          if (saleRow.isReversed) return { status: 409, body: { error: 'Sale is already reversed.' } };

          await tx
            .update(sales)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(sales.id, saleRow.id));

          // Reconcile linked payment allocations safely with locking & unallocated credit guard
          const linkedAllocs = await tx
            .select()
            .from(paymentAllocations)
            .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.saleId, saleRow.id)));

          for (const alloc of linkedAllocs) {
            const [payRow] = await tx
              .select()
              .from(payments)
              .where(and(eq(payments.id, alloc.paymentId), eq(payments.shopId, ctx.shopId)))
              .for('update')
              .limit(1);

            const allForPay = await tx
              .select()
              .from(paymentAllocations)
              .where(
                and(
                  eq(paymentAllocations.shopId, ctx.shopId),
                  eq(paymentAllocations.paymentId, alloc.paymentId)
                )
              );

            const coversOnlyThisSale =
              allForPay.length <= 1 &&
              payRow &&
              Number(payRow.amount) <= Number(alloc.amount) + 0.01;

            if (coversOnlyThisSale) {
              await tx
                .update(payments)
                .set({
                  isReversed: true,
                  reversedAt: timestamp,
                  reversedBy: authUser.name,
                  reversalReason: `Auto-reversed with voided Invoice #${saleRow.invoiceNumber}`,
                })
                .where(
                  and(
                    eq(payments.id, alloc.paymentId),
                    eq(payments.shopId, ctx.shopId),
                    eq(payments.isReversed, false)
                  )
                );
            } else {
              await tx
                .delete(paymentAllocations)
                .where(
                  and(
                    eq(paymentAllocations.id, alloc.id),
                    eq(paymentAllocations.shopId, ctx.shopId)
                  )
                );
            }
          }

          // Restore shelf stock & serialized IMEI units accurately per unit shelf
          const items = await tx
            .select()
            .from(saleItems)
            .where(and(eq(saleItems.shopId, ctx.shopId), eq(saleItems.saleId, saleRow.id)));

          await restoreSoldStockForSaleItemsTx(tx, ctx.shopId, items);

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'Sale',
            entityId: saleRow.invoiceNumber,
            summary: `Reversed Sale #${saleRow.invoiceNumber} (Total: Rs. ${Number(saleRow.total).toLocaleString()}). Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'sale', id: saleRow.id } };
        }

        if (targetType === 'payment') {
          if (!paymentId) return { status: 400, body: { error: 'Missing paymentId for reversal.' } };
          const [payRow] = await tx
            .select()
            .from(payments)
            .where(and(eq(payments.id, paymentId), eq(payments.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (!payRow) return { status: 404, body: { error: 'Payment not found.' } };
          if (payRow.isReversed) return { status: 409, body: { error: 'Payment is already reversed.' } };

          await tx
            .update(payments)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(payments.id, payRow.id));

          // Re-open any invoices that received allocations from this payment
          const allocs = await tx
            .select()
            .from(paymentAllocations)
            .where(
              and(
                eq(paymentAllocations.shopId, ctx.shopId),
                eq(paymentAllocations.paymentId, payRow.id)
              )
            );
          for (const alloc of allocs) {
            const [sRow] = await tx
              .select()
              .from(sales)
              .where(and(eq(sales.id, alloc.saleId), eq(sales.shopId, ctx.shopId)))
              .for('update')
              .limit(1);
            if (sRow && !sRow.isReversed) {
              const newPaid = Math.max(0, Number(sRow.amountPaid) - Number(alloc.amount));
              const newOut = Math.max(0, Number(sRow.total) - newPaid);
              const nextStatus = newOut === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'outstanding';
              await tx
                .update(sales)
                .set({ amountPaid: newPaid, outstandingAmount: newOut, status: nextStatus })
                .where(eq(sales.id, sRow.id));
            }
          }

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'Payment',
            entityId: payRow.paymentNumber,
            summary: `Reversed Payment #${payRow.paymentNumber} of Rs. ${Number(payRow.amount).toLocaleString()} from ${payRow.dealerName}. Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'payment', id: payRow.id } };
        }

        if (targetType === 'supplier_purchase') {
          if (!purchaseId) return { status: 400, body: { error: 'Missing purchaseId for reversal.' } };
          const [purRow] = await tx
            .select()
            .from(supplierPurchases)
            .where(and(eq(supplierPurchases.id, purchaseId), eq(supplierPurchases.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (!purRow) return { status: 404, body: { error: 'Supplier purchase not found.' } };
          if (purRow.isReversed) return { status: 409, body: { error: 'Purchase is already reversed.' } };

          await tx
            .update(supplierPurchases)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(supplierPurchases.id, purRow.id));

          const linkedAllocs = await tx
            .select()
            .from(supplierPaymentAllocations)
            .where(
              and(
                eq(supplierPaymentAllocations.shopId, ctx.shopId),
                eq(supplierPaymentAllocations.purchaseId, purRow.id)
              )
            );
          for (const alloc of linkedAllocs) {
            const allForPay = await tx
              .select()
              .from(supplierPaymentAllocations)
              .where(
                and(
                  eq(supplierPaymentAllocations.shopId, ctx.shopId),
                  eq(supplierPaymentAllocations.supplierPaymentId, alloc.supplierPaymentId)
                )
              );
            if (allForPay.length <= 1) {
              await tx
                .update(supplierPayments)
                .set({
                  isReversed: true,
                  reversedAt: timestamp,
                  reversedBy: authUser.name,
                  reversalReason: `Auto-reversed with voided Purchase #${purRow.purchaseNumber}`,
                })
                .where(
                  and(eq(supplierPayments.id, alloc.supplierPaymentId), eq(supplierPayments.isReversed, false))
                );
            } else {
              await tx
                .delete(supplierPaymentAllocations)
                .where(eq(supplierPaymentAllocations.id, alloc.id));
            }
          }

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'SupplierPurchase',
            entityId: purRow.purchaseNumber,
            summary: `Reversed Stock Taken #${purRow.purchaseNumber} from ${purRow.dealerName}. Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'supplier_purchase', id: purRow.id } };
        }

        if (targetType === 'supplier_payment') {
          if (!supplierPaymentId) {
            return { status: 400, body: { error: 'Missing supplierPaymentId for reversal.' } };
          }
          const [spRow] = await tx
            .select()
            .from(supplierPayments)
            .where(
              and(
                eq(supplierPayments.id, supplierPaymentId),
                eq(supplierPayments.shopId, ctx.shopId)
              )
            )
            .for('update')
            .limit(1);
          if (!spRow) return { status: 404, body: { error: 'Supplier payment not found.' } };
          if (spRow.isReversed) return { status: 409, body: { error: 'Supplier payment is already reversed.' } };

          await tx
            .update(supplierPayments)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(supplierPayments.id, spRow.id));

          const allocs = await tx
            .select()
            .from(supplierPaymentAllocations)
            .where(
              and(
                eq(supplierPaymentAllocations.shopId, ctx.shopId),
                eq(supplierPaymentAllocations.supplierPaymentId, spRow.id)
              )
            );
          for (const alloc of allocs) {
            const [pur] = await tx
              .select()
              .from(supplierPurchases)
              .where(eq(supplierPurchases.id, alloc.purchaseId))
              .for('update')
              .limit(1);
            if (pur && !pur.isReversed) {
              const newPaid = Math.max(0, Number(pur.amountPaid) - Number(alloc.amount));
              const newOwed = Math.max(0, Number(pur.totalAmount) - newPaid);
              const nextStatus = newOwed === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
              await tx
                .update(supplierPurchases)
                .set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus })
                .where(eq(supplierPurchases.id, pur.id));
            }
          }

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'SupplierPayment',
            entityId: spRow.paymentNumber,
            summary: `Reversed Supplier Payment #${spRow.paymentNumber} of Rs. ${Number(spRow.amount).toLocaleString()} to ${spRow.dealerName}. Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'supplier_payment', id: spRow.id } };
        }

        if (targetType === 'expense') {
          if (!expenseId) return { status: 400, body: { error: 'Missing expenseId for reversal.' } };
          const [expRow] = await tx
            .select()
            .from(expenses)
            .where(and(eq(expenses.id, expenseId), eq(expenses.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (!expRow) return { status: 404, body: { error: 'Expense not found.' } };
          if (expRow.isReversed) return { status: 409, body: { error: 'Expense is already reversed.' } };

          await tx
            .update(expenses)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(expenses.id, expRow.id));

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'Expense',
            entityId: expRow.expenseNumber,
            summary: `Reversed Expense #${expRow.expenseNumber} (${expRow.title}) of Rs. ${Number(expRow.amount).toLocaleString()}. Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'expense', id: expRow.id } };
        }

        if (targetType === 'owner_capital') {
          const targetOwnerId = ownerEntryId || entryId;
          if (!targetOwnerId) {
            return { status: 400, body: { error: 'Missing ownerEntryId for reversal.' } };
          }
          const [entryRow] = await tx
            .select()
            .from(ownerCapitalEntries)
            .where(and(eq(ownerCapitalEntries.id, targetOwnerId), eq(ownerCapitalEntries.shopId, ctx.shopId)))
            .for('update')
            .limit(1);
          if (!entryRow) return { status: 404, body: { error: 'Owner capital entry not found.' } };
          if (entryRow.isReversed) {
            return { status: 409, body: { error: 'Owner entry is already reversed.' } };
          }

          await tx
            .update(ownerCapitalEntries)
            .set({
              isReversed: true,
              reversedAt: timestamp,
              reversedBy: authUser.name,
              reversalReason: reason,
            })
            .where(eq(ownerCapitalEntries.id, entryRow.id));

          await tx.insert(auditLogs).values({
            id: makeId('aud'),
            shopId: ctx.shopId,
            timestamp: timestampFull,
            actorId: authUser.id,
            actorName: authUser.name,
            actorRole: ctx.role,
            actionVerb: 'Reversed',
            entityType: 'OwnerCapital',
            entityId: entryRow.entryNumber,
            summary: `Reversed Owner ${entryRow.entryType === 'withdrawal' ? 'Drawing' : 'Deposit'} #${entryRow.entryNumber} of Rs. ${Number(entryRow.amount).toLocaleString()}. Reason: ${reason}`,
          });

          return { status: 200, body: { success: true, targetType: 'owner_capital', id: entryRow.id } };
        }

        // targetType === 'loan'
        if (!loanId) return { status: 400, body: { error: 'Missing loanId for reversal.' } };
        const [loanRow] = await tx
          .select()
          .from(dealerLoans)
          .where(and(eq(dealerLoans.id, loanId), eq(dealerLoans.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!loanRow) return { status: 404, body: { error: 'Cash loan not found.' } };
        if (loanRow.isReversed) return { status: 409, body: { error: 'Loan is already reversed.' } };

        await tx
          .update(dealerLoans)
          .set({
            isReversed: true,
            reversedAt: timestamp,
            reversedBy: authUser.name,
            reversalReason: reason,
          })
          .where(eq(dealerLoans.id, loanRow.id));

        await tx.insert(auditLogs).values({
          id: makeId('aud'),
          shopId: ctx.shopId,
          timestamp: timestampFull,
          actorId: authUser.id,
          actorName: authUser.name,
          actorRole: ctx.role,
          actionVerb: 'Reversed',
          entityType: 'Loan',
          entityId: loanRow.loanNumber,
          summary: `Reversed Cash Loan #${loanRow.loanNumber} of Rs. ${Number(loanRow.amount).toLocaleString()} for ${loanRow.dealerName}. Reason: ${reason}`,
        });

        return { status: 200, body: { success: true, targetType: 'loan', id: loanRow.id } };
      },
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Failed to process reversal:', err);
    return res.status(500).json({ error: 'Unable to reverse transaction.' });
  }
});

reversalAndDeleteRouter.delete(
  '/sales/:id',
  requireFeature('sales.reversals'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const saleId = String(req.params.id || '').trim();
    if (!saleId) return res.status(400).json({ error: 'Invalid sale ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [saleRow] = await tx
          .select()
          .from(sales)
          .where(and(eq(sales.id, saleId), eq(sales.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!saleRow) {
          return { status: 404, body: { error: 'Invoice not found.' } };
        }

        const { deletedPaymentIds, historyTokens } = await deleteSaleCascadeInTx(tx, ctx.shopId, saleRow);
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);

        return { status: 200, body: { success: true, deletedPaymentIds } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete sale failed:', err);
      return res.status(500).json({ error: 'Unable to delete invoice.' });
    }
  });

reversalAndDeleteRouter.delete(
  '/payments/:id',
  requireFeature('payments.receipts'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const paymentId = String(req.params.id || '').trim();
    if (!paymentId) return res.status(400).json({ error: 'Invalid payment ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [payRow] = await tx
          .select()
          .from(payments)
          .where(and(eq(payments.id, paymentId), eq(payments.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!payRow) {
          return { status: 404, body: { error: 'Payment not found.' } };
        }

        const allocs = await tx
          .select()
          .from(paymentAllocations)
          .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.paymentId, paymentId)));

        if (!payRow.isReversed) {
          for (const alloc of allocs) {
            const [saleRow] = await tx
              .select()
              .from(sales)
              .where(and(eq(sales.id, alloc.saleId), eq(sales.shopId, ctx.shopId)))
              .for('update')
              .limit(1);
            if (saleRow && !saleRow.isReversed) {
              const nextPaid = Math.max(0, saleRow.amountPaid - alloc.amount);
              const nextOutstanding = Math.max(0, saleRow.total - nextPaid);
              const nextStatus =
                nextOutstanding <= 0 ? 'paid' : nextPaid > 0 ? 'partial' : 'outstanding';
              await tx
                .update(sales)
                .set({
                  amountPaid: nextPaid,
                  outstandingAmount: nextOutstanding,
                  status: nextStatus,
                })
                .where(eq(sales.id, saleRow.id));
            }
          }
        }

        await tx
          .delete(paymentAllocations)
          .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.paymentId, paymentId)));
        await tx.delete(payments).where(and(eq(payments.id, paymentId), eq(payments.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [payRow.id, payRow.paymentNumber]);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete payment failed:', err);
      return res.status(500).json({ error: 'Unable to delete payment.' });
    }
  });

reversalAndDeleteRouter.delete(
  '/dealer-loans/:id',
  requireFeature('dealers.cash_loans'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const loanId = String(req.params.id || '').trim();
    if (!loanId) return res.status(400).json({ error: 'Invalid loan ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [loanRow] = await tx
          .select()
          .from(dealerLoans)
          .where(and(eq(dealerLoans.id, loanId), eq(dealerLoans.shopId, ctx.shopId)))
          .limit(1);
        if (!loanRow) {
          return { status: 404, body: { error: 'Loan not found.' } };
        }

        await tx.delete(dealerLoans).where(and(eq(dealerLoans.id, loanId), eq(dealerLoans.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [loanRow.id, loanRow.loanNumber]);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete dealer loan failed:', err);
      return res.status(500).json({ error: 'Unable to delete dealer loan.' });
    }
  });

reversalAndDeleteRouter.delete(
  '/dealers/:id',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const dealerId = String(req.params.id || '').trim();
    if (!dealerId) return res.status(400).json({ error: 'Invalid dealer ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [dealerRow] = await tx
          .select()
          .from(dealers)
          .where(and(eq(dealers.id, dealerId), eq(dealers.shopId, ctx.shopId)))
          .limit(1);
        if (!dealerRow) {
          return { status: 404, body: { error: 'Dealer not found.' } };
        }
        if (dealerRow.isWalkIn) {
          return { status: 400, body: { error: 'Default Cash Customer cannot be deleted.' } };
        }

        const historyTokens: string[] = [dealerRow.id, dealerRow.businessName];

        const dealerSales = await tx
          .select()
          .from(sales)
          .where(and(eq(sales.shopId, ctx.shopId), eq(sales.dealerId, dealerId)));
        for (const s of dealerSales) {
          const resSale = await deleteSaleCascadeInTx(tx, ctx.shopId, s);
          historyTokens.push(...resSale.historyTokens);
        }

        const remainingPayments = await tx
          .select()
          .from(payments)
          .where(and(eq(payments.shopId, ctx.shopId), eq(payments.dealerId, dealerId)));
        for (const p of remainingPayments) {
          historyTokens.push(p.id, p.paymentNumber);
          await tx
            .delete(paymentAllocations)
            .where(and(eq(paymentAllocations.shopId, ctx.shopId), eq(paymentAllocations.paymentId, p.id)));
        }
        if (remainingPayments.length > 0) {
          await tx.delete(payments).where(and(eq(payments.shopId, ctx.shopId), eq(payments.dealerId, dealerId)));
        }

        const loans = await tx
          .select()
          .from(dealerLoans)
          .where(and(eq(dealerLoans.shopId, ctx.shopId), eq(dealerLoans.dealerId, dealerId)));
        for (const l of loans) {
          historyTokens.push(l.id, l.loanNumber);
        }
        if (loans.length > 0) {
          await tx.delete(dealerLoans).where(and(eq(dealerLoans.shopId, ctx.shopId), eq(dealerLoans.dealerId, dealerId)));
        }

        const supPurchases = await tx
          .select()
          .from(supplierPurchases)
          .where(and(eq(supplierPurchases.shopId, ctx.shopId), eq(supplierPurchases.dealerId, dealerId)));
        for (const sp of supPurchases) {
          historyTokens.push(sp.id, sp.purchaseNumber);
        }
        const supPayments = await tx
          .select()
          .from(supplierPayments)
          .where(and(eq(supplierPayments.shopId, ctx.shopId), eq(supplierPayments.dealerId, dealerId)));
        for (const spay of supPayments) {
          historyTokens.push(spay.id, spay.paymentNumber);
          await tx
            .delete(supplierPaymentAllocations)
            .where(
              and(
                eq(supplierPaymentAllocations.shopId, ctx.shopId),
                eq(supplierPaymentAllocations.supplierPaymentId, spay.id)
              )
            );
        }
        if (supPayments.length > 0) {
          await tx
            .delete(supplierPayments)
            .where(and(eq(supplierPayments.shopId, ctx.shopId), eq(supplierPayments.dealerId, dealerId)));
        }
        if (supPurchases.length > 0) {
          await tx
            .delete(supplierPurchases)
            .where(and(eq(supplierPurchases.shopId, ctx.shopId), eq(supplierPurchases.dealerId, dealerId)));
        }
        await tx
          .update(mobileUnits)
          .set({ supplierDealerId: null, supplierPurchaseId: null })
          .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.supplierDealerId, dealerId)));

        const orphanSoldUnits = await tx
          .select({
            id: mobileUnits.id,
            productId: mobileUnits.productId,
            shelfId: mobileUnits.shelfId,
            shelfNumber: mobileUnits.shelfNumber,
          })
          .from(mobileUnits)
          .where(
            and(
              eq(mobileUnits.shopId, ctx.shopId),
              eq(mobileUnits.soldToDealerId, dealerId),
              eq(mobileUnits.status, 'sold')
            )
          )
          .for('update');

        if (orphanSoldUnits.length > 0) {
          await restoreInventoryIncrementTx(
            tx,
            ctx.shopId,
            orphanSoldUnits.map((u) => ({
              productId: u.productId,
              shelfId: u.shelfId,
              shelfNumber: u.shelfNumber,
              quantity: 1,
            }))
          );
        }

        await tx
          .update(mobileUnits)
          .set({
            status: 'available',
            soldSaleId: null,
            soldInvoiceNumber: null,
            soldToDealerId: null,
            soldToDealerName: null,
            soldAt: null,
            soldPrice: null,
          })
          .where(and(eq(mobileUnits.shopId, ctx.shopId), eq(mobileUnits.soldToDealerId, dealerId)));

        await tx.delete(dealers).where(and(eq(dealers.id, dealerId), eq(dealers.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete dealer failed:', err);
      return res.status(500).json({ error: 'Unable to delete dealer.' });
    }
  });

type ReversalDbTx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

async function deleteSupplierPurchaseCascadeInTx(
  tx: ReversalDbTx,
  shopId: string,
  pur: typeof supplierPurchases.$inferSelect
): Promise<{ historyTokens: string[] }> {
  const historyTokens: string[] = [pur.id, pur.purchaseNumber];
  const allocs = await tx
    .select()
    .from(supplierPaymentAllocations)
    .where(
      and(
        eq(supplierPaymentAllocations.shopId, shopId),
        eq(supplierPaymentAllocations.purchaseId, pur.id)
      )
    );
  const affectedSpayIds = new Set(allocs.map((a) => a.supplierPaymentId));

  const directUpfrontPayments = await tx
    .select({ id: supplierPayments.id })
    .from(supplierPayments)
    .where(and(eq(supplierPayments.shopId, shopId), eq(supplierPayments.purchaseId, pur.id)));
  for (const dp of directUpfrontPayments) {
    affectedSpayIds.add(dp.id);
  }

  if (allocs.length > 0) {
    await tx
      .delete(supplierPaymentAllocations)
      .where(
        and(
          eq(supplierPaymentAllocations.shopId, shopId),
          eq(supplierPaymentAllocations.purchaseId, pur.id)
        )
      );
  }

  for (const spId of affectedSpayIds) {
    const remainingAllocs = await tx
      .select()
      .from(supplierPaymentAllocations)
      .where(
        and(
          eq(supplierPaymentAllocations.shopId, shopId),
          eq(supplierPaymentAllocations.supplierPaymentId, spId)
        )
      );
    const [sp] = await tx
      .select()
      .from(supplierPayments)
      .where(and(eq(supplierPayments.id, spId), eq(supplierPayments.shopId, shopId)))
      .for('update')
      .limit(1);
    if (!sp) continue;

    const removedSum = allocs
      .filter((a) => a.supplierPaymentId === spId)
      .reduce((s, a) => s + Number(a.amount || 0), 0);

    if (
      remainingAllocs.length === 0 &&
      (sp.purchaseId === pur.id || Number(sp.amount) <= removedSum + 0.01)
    ) {
      historyTokens.push(sp.id, sp.paymentNumber);
      await tx
        .delete(supplierPayments)
        .where(and(eq(supplierPayments.shopId, shopId), eq(supplierPayments.id, spId)));
    } else if (removedSum > 0) {
      const nextAmount = Math.max(0, roundPKR(Number(sp.amount) - removedSum));
      if (nextAmount <= 0) {
        await tx
          .delete(supplierPaymentAllocations)
          .where(
            and(
              eq(supplierPaymentAllocations.shopId, shopId),
              eq(supplierPaymentAllocations.supplierPaymentId, spId)
            )
          );
        historyTokens.push(sp.id, sp.paymentNumber);
        await tx
          .delete(supplierPayments)
          .where(and(eq(supplierPayments.shopId, shopId), eq(supplierPayments.id, spId)));
      } else {
        const reconciled = reconcileTruncatedPaymentFields(
          sp.paymentMethod,
          sp.paymentBreakdown,
          sp.referenceNumber,
          nextAmount
        );
        await tx
          .update(supplierPayments)
          .set({
            amount: nextAmount,
            ...reconciled,
          })
          .where(and(eq(supplierPayments.id, spId), eq(supplierPayments.shopId, shopId)));
      }
    }
  }

  await tx
    .delete(supplierPurchases)
    .where(and(eq(supplierPurchases.id, pur.id), eq(supplierPurchases.shopId, shopId)));

  return { historyTokens };
}

async function trimExcessPaymentsForPurchaseInTx(
  tx: ReversalDbTx,
  shopId: string,
  purchaseId: string,
  excessAmount: number
): Promise<{ historyTokens: string[] }> {
  let remainingExcess = Math.max(0, roundPKR(excessAmount));
  const historyTokens: string[] = [];
  if (remainingExcess <= 0) return { historyTokens };

  const allocs = await tx
    .select()
    .from(supplierPaymentAllocations)
    .where(
      and(
        eq(supplierPaymentAllocations.shopId, shopId),
        eq(supplierPaymentAllocations.purchaseId, purchaseId)
      )
    );

  for (const alloc of allocs) {
    if (remainingExcess <= 0) break;
    const allocAmount = Math.max(0, roundPKR(Number(alloc.amount || 0)));
    if (allocAmount <= 0) continue;

    const deduct = Math.min(remainingExcess, allocAmount);
    remainingExcess = Math.max(0, roundPKR(remainingExcess - deduct));

    const [sp] = await tx
      .select()
      .from(supplierPayments)
      .where(and(eq(supplierPayments.id, alloc.supplierPaymentId), eq(supplierPayments.shopId, shopId)))
      .for('update')
      .limit(1);

    if (deduct >= allocAmount) {
      await tx
        .delete(supplierPaymentAllocations)
        .where(
          and(
            eq(supplierPaymentAllocations.id, alloc.id),
            eq(supplierPaymentAllocations.shopId, shopId)
          )
        );
    } else {
      await tx
        .update(supplierPaymentAllocations)
        .set({ amount: roundPKR(allocAmount - deduct) })
        .where(
          and(
            eq(supplierPaymentAllocations.id, alloc.id),
            eq(supplierPaymentAllocations.shopId, shopId)
          )
        );
    }

    if (!sp) continue;

    const nextPaymentAmount = Math.max(0, roundPKR(Number(sp.amount) - deduct));
    const remainingForSp = await tx
      .select()
      .from(supplierPaymentAllocations)
      .where(
        and(
          eq(supplierPaymentAllocations.shopId, shopId),
          eq(supplierPaymentAllocations.supplierPaymentId, sp.id)
        )
      );

    if (nextPaymentAmount <= 0 || (remainingForSp.length === 0 && sp.purchaseId === purchaseId)) {
      if (remainingForSp.length > 0) {
        await tx
          .delete(supplierPaymentAllocations)
          .where(
            and(
              eq(supplierPaymentAllocations.shopId, shopId),
              eq(supplierPaymentAllocations.supplierPaymentId, sp.id)
            )
          );
      }
      historyTokens.push(sp.id, sp.paymentNumber);
      await tx
        .delete(supplierPayments)
        .where(and(eq(supplierPayments.id, sp.id), eq(supplierPayments.shopId, shopId)));
    } else {
      const reconciled = reconcileTruncatedPaymentFields(
        sp.paymentMethod,
        sp.paymentBreakdown,
        sp.referenceNumber,
        nextPaymentAmount
      );
      await tx
        .update(supplierPayments)
        .set({
          amount: nextPaymentAmount,
          ...reconciled,
        })
        .where(and(eq(supplierPayments.id, sp.id), eq(supplierPayments.shopId, shopId)));
    }
  }

  return { historyTokens };
}

reversalAndDeleteRouter.delete(
  '/supplier-purchases/:id',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const purchaseId = String(req.params.id || '').trim();
    if (!purchaseId) return res.status(400).json({ error: 'Invalid purchase ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [pur] = await tx
          .select()
          .from(supplierPurchases)
          .where(and(eq(supplierPurchases.id, purchaseId), eq(supplierPurchases.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!pur) return { status: 404, body: { error: 'Supplier purchase not found.' } };

        const { historyTokens } = await deleteSupplierPurchaseCascadeInTx(tx, ctx.shopId, pur);
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);
        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete supplier purchase failed:', err);
      return res.status(500).json({ error: 'Unable to delete supplier purchase.' });
    }
  });

reversalAndDeleteRouter.delete(
  '/supplier-payments/:id',
  requireFeature('dealers.directory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const paymentId = String(req.params.id || '').trim();
    if (!paymentId) return res.status(400).json({ error: 'Invalid supplier payment ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [sp] = await tx
          .select()
          .from(supplierPayments)
          .where(and(eq(supplierPayments.id, paymentId), eq(supplierPayments.shopId, ctx.shopId)))
          .limit(1);
        if (!sp) return { status: 404, body: { error: 'Supplier payment not found.' } };

        const allocs = await tx
          .select()
          .from(supplierPaymentAllocations)
          .where(
            and(
              eq(supplierPaymentAllocations.shopId, ctx.shopId),
              eq(supplierPaymentAllocations.supplierPaymentId, sp.id)
            )
          );
        for (const al of allocs) {
          const [pur] = await tx
            .select()
            .from(supplierPurchases)
            .where(eq(supplierPurchases.id, al.purchaseId))
            .for('update')
            .limit(1);
          if (pur && !pur.isReversed) {
            const newPaid = Math.max(0, Number(pur.amountPaid) - Number(al.amount));
            const newOwed = Math.max(0, Number(pur.totalAmount) - newPaid);
            const nextStatus = newOwed === 0 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
            await tx
              .update(supplierPurchases)
              .set({ amountPaid: newPaid, balanceOwed: newOwed, status: nextStatus })
              .where(eq(supplierPurchases.id, pur.id));
          }
        }
        await tx
          .delete(supplierPaymentAllocations)
          .where(
            and(
              eq(supplierPaymentAllocations.shopId, ctx.shopId),
              eq(supplierPaymentAllocations.supplierPaymentId, sp.id)
            )
          );
        await tx
          .delete(supplierPayments)
          .where(and(eq(supplierPayments.id, sp.id), eq(supplierPayments.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, [sp.id, sp.paymentNumber]);
        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete supplier payment failed:', err);
      return res.status(500).json({ error: 'Unable to delete supplier payment.' });
    }
  });

reversalAndDeleteRouter.delete(
  '/mobile-units/:id',
  requireFeature('mobiles.imei_inventory'),
  async (req: AuthenticatedRequest, res) => {
    const ctx = req.shopCtx!;
    if (!canReverseTransactions(ctx)) {
      return res.status(403).json({ error: 'Unauthorized: Manager or Owner privileges required.' });
    }
    const unitId = String(req.params.id || '').trim();
    if (!unitId) return res.status(400).json({ error: 'Invalid mobile unit ID.' });

    try {
      const db = getDb();
      const outcome = await db.transaction(async (tx) => {
        const [unitRow] = await tx
          .select()
          .from(mobileUnits)
          .where(and(eq(mobileUnits.id, unitId), eq(mobileUnits.shopId, ctx.shopId)))
          .for('update')
          .limit(1);
        if (!unitRow) {
          return { status: 404, body: { error: 'Mobile unit not found.' } };
        }
        if (unitRow.status === 'sold') {
          return {
            status: 409,
            body: {
              error: `IMEI ${unitRow.imei} is marked SOLD${unitRow.soldInvoiceNumber ? ` on ${unitRow.soldInvoiceNumber}` : ''
                }. Reverse or delete the linked invoice before deleting this unit.`,
            },
          };
        }

        if (unitRow.status === 'available') {
          const [loc] = await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, ctx.shopId),
                eq(inventoryLocations.productId, unitRow.productId),
                eq(inventoryLocations.shelfId, unitRow.shelfId)
              )
            )
            .for('update')
            .limit(1);
          if (loc) {
            await tx
              .update(inventoryLocations)
              .set({ quantity: Math.max(0, loc.quantity - 1), updatedAt: new Date() })
              .where(eq(inventoryLocations.id, loc.id));
          }
        }

        const historyTokens: string[] = [unitRow.id, unitRow.imei];

        if (unitRow.supplierPurchaseId || unitRow.supplierDealerId) {
          const purchaseConditions = [];
          if (unitRow.supplierPurchaseId) {
            purchaseConditions.push(eq(supplierPurchases.id, unitRow.supplierPurchaseId));
          }
          if (unitRow.supplierDealerId) {
            purchaseConditions.push(eq(supplierPurchases.dealerId, unitRow.supplierDealerId));
          }
          const candidatePurchases = await tx
            .select()
            .from(supplierPurchases)
            .where(
              and(
                eq(supplierPurchases.shopId, ctx.shopId),
                purchaseConditions.length > 1 ? or(...purchaseConditions)! : purchaseConditions[0]
              )
            );

          const linkedPur = findLinkedSupplierPurchaseForMobileUnit(
            {
              id: unitRow.id,
              imei: unitRow.imei,
              modelName: unitRow.modelName,
              lotNumber: unitRow.lotNumber,
              supplierDealerId: unitRow.supplierDealerId,
              supplierPurchaseId: unitRow.supplierPurchaseId,
              purchaseCost: Number(unitRow.purchaseCost),
              addedAt: unitRow.addedAt,
            },
            candidatePurchases.map((p) => ({
              ...p,
              totalAmount: Number(p.totalAmount),
              amountPaid: Number(p.amountPaid),
              balanceOwed: Number(p.balanceOwed),
            }))
          );

          if (linkedPur) {
            const [lockedPur] = await tx
              .select()
              .from(supplierPurchases)
              .where(
                and(eq(supplierPurchases.id, linkedPur.id), eq(supplierPurchases.shopId, ctx.shopId))
              )
              .for('update')
              .limit(1);

            if (lockedPur && !lockedPur.isReversed) {
              const relatedUnits = await tx
                .select({
                  id: mobileUnits.id,
                  imei: mobileUnits.imei,
                  modelName: mobileUnits.modelName,
                  lotNumber: mobileUnits.lotNumber,
                  supplierDealerId: mobileUnits.supplierDealerId,
                  supplierPurchaseId: mobileUnits.supplierPurchaseId,
                  purchaseCost: mobileUnits.purchaseCost,
                  addedAt: mobileUnits.addedAt,
                })
                .from(mobileUnits)
                .where(
                  and(
                    eq(mobileUnits.shopId, ctx.shopId),
                    or(
                      eq(mobileUnits.supplierPurchaseId, lockedPur.id),
                      eq(mobileUnits.supplierDealerId, lockedPur.dealerId)
                    )
                  )
                );

              const otherLinkedUnitsCount = countOtherMobileUnitsForPurchase(
                {
                  id: unitRow.id,
                  imei: unitRow.imei,
                  modelName: unitRow.modelName,
                  lotNumber: unitRow.lotNumber,
                  supplierDealerId: unitRow.supplierDealerId,
                  supplierPurchaseId: unitRow.supplierPurchaseId,
                  purchaseCost: Number(unitRow.purchaseCost),
                  addedAt: unitRow.addedAt,
                },
                {
                  id: lockedPur.id,
                  purchaseNumber: lockedPur.purchaseNumber,
                  dealerId: lockedPur.dealerId,
                  totalAmount: Number(lockedPur.totalAmount),
                  amountPaid: Number(lockedPur.amountPaid),
                  balanceOwed: Number(lockedPur.balanceOwed),
                  status: lockedPur.status,
                  lotNumber: lockedPur.lotNumber,
                  itemsSummary: lockedPur.itemsSummary,
                  purchasedAt: lockedPur.purchasedAt,
                  isReversed: lockedPur.isReversed,
                },
                relatedUnits.map((u) => ({
                  ...u,
                  purchaseCost: Number(u.purchaseCost),
                }))
              );

              const plan = planMobileUnitPurchaseReconciliation({
                unit: {
                  id: unitRow.id,
                  imei: unitRow.imei,
                  modelName: unitRow.modelName,
                  lotNumber: unitRow.lotNumber,
                  supplierDealerId: unitRow.supplierDealerId,
                  supplierPurchaseId: unitRow.supplierPurchaseId,
                  purchaseCost: Number(unitRow.purchaseCost),
                  addedAt: unitRow.addedAt,
                },
                purchase: {
                  id: lockedPur.id,
                  purchaseNumber: lockedPur.purchaseNumber,
                  dealerId: lockedPur.dealerId,
                  totalAmount: Number(lockedPur.totalAmount),
                  amountPaid: Number(lockedPur.amountPaid),
                  balanceOwed: Number(lockedPur.balanceOwed),
                  status: lockedPur.status,
                  lotNumber: lockedPur.lotNumber,
                  itemsSummary: lockedPur.itemsSummary,
                  purchasedAt: lockedPur.purchasedAt,
                  isReversed: lockedPur.isReversed,
                },
                otherLinkedUnitsCount,
              });

              if (plan.mode === 'delete_purchase') {
                const cascade = await deleteSupplierPurchaseCascadeInTx(tx, ctx.shopId, lockedPur);
                historyTokens.push(...cascade.historyTokens);
              } else {
                await tx
                  .update(supplierPurchases)
                  .set({
                    totalAmount: plan.nextTotal,
                    amountPaid: plan.nextAmountPaid,
                    balanceOwed: plan.nextBalanceOwed,
                    status: plan.nextStatus,
                    itemsSummary: plan.nextSummary ?? lockedPur.itemsSummary,
                  })
                  .where(
                    and(eq(supplierPurchases.id, lockedPur.id), eq(supplierPurchases.shopId, ctx.shopId))
                  );
                if (plan.excessPaid > 0) {
                  const trimmed = await trimExcessPaymentsForPurchaseInTx(
                    tx,
                    ctx.shopId,
                    lockedPur.id,
                    plan.excessPaid
                  );
                  historyTokens.push(...trimmed.historyTokens);
                }
              }
            }
          }
        }

        await tx.delete(mobileUnits).where(and(eq(mobileUnits.id, unitId), eq(mobileUnits.shopId, ctx.shopId)));
        await purgeHistoryForTokens(tx, ctx.shopId, historyTokens);

        return { status: 200, body: { success: true } };
      });

      return res.status(outcome.status).json(outcome.body);
    } catch (err) {
      console.error('Delete mobile unit failed:', err);
      return res.status(500).json({ error: 'Unable to delete mobile unit.' });
    }
  });
