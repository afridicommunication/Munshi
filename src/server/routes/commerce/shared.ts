import { and, eq, inArray, sql } from 'drizzle-orm';
import type { AnyPgColumn, AnyPgTable } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { getDb, type MunshiDb } from '../../../db/index.ts';
import {
  dealerLoans,
  expenses,
  inventoryLocations,
  mobileUnits,
  ownerCapitalEntries,
  paymentAllocations,
  payments,
  products,
  saleItems,
  sales,
  shelves,
  supplierPayments,
} from '../../../db/schema.ts';
import { makeId } from '../../auth.ts';
import {
  adjustPaymentBreakdownToAppliedAmount,
  computeDayCashBreakdown,
  resolveEffectivePaymentSelection,
  roundPKR,
} from '../../../lib/financialEngine.ts';
import type { PaymentBreakdownPart } from '../../../types/index.ts';

// Re-export common schema & utility modules cleanly for commerce sub-routers
export const saleItemInputSchema = z.object({
  id: z.string().optional(),
  productId: z.string().min(1),
  productName: z.string().min(1),
  sku: z.string().default(''),
  shelfId: z.string().min(1),
  shelfNumber: z.string().default(''),
  quantity: z.number().int().positive(),
  unit: z.enum(['piece', 'dozen', 'carton']).optional(),
  unitCount: z.number().int().positive().optional(),
  unitPrice: z.number().nonnegative(),
  discount: z.number().nonnegative().default(0),
  lineTotal: z.number().nonnegative(),
  mobileUnitIds: z.array(z.string()).optional(),
  imeis: z.array(z.any()).optional(),
});

export const paymentBreakdownPartSchema = z.object({
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque']),
  amount: z.number().nonnegative(),
  referenceNumber: z.string().max(120).optional(),
});

export const createSaleSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  invoiceNumber: z.string().trim().min(3).max(60).optional(),
  dealerId: z.string().min(1),
  dealerName: z.string().optional(),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(40).optional(),
  items: z.array(saleItemInputSchema).min(1),
  subtotal: z.number().nonnegative(),
  discount: z.number().nonnegative().default(0),
  total: z.number().nonnegative(),
  amountPaid: z.number().nonnegative().default(0),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Split', 'Credit']),
  paymentBreakdown: z.array(paymentBreakdownPartSchema).optional(),
  notes: z.string().max(500).optional(),
  createdAt: z.string().max(40).optional(),
  upfrontPaymentId: z.string().trim().min(3).max(80).optional(),
  upfrontPaymentNumber: z.string().trim().min(3).max(60).optional(),
  upfrontPayment: z
    .object({
      id: z.string().trim().min(3).max(80).optional(),
      paymentNumber: z.string().trim().min(3).max(60).optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
  idempotencyKey: z.string().optional(),
});

export const createPaymentSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  paymentNumber: z.string().trim().min(3).max(60).optional(),
  dealerId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Split', 'Other']),
  paymentBreakdown: z.array(paymentBreakdownPartSchema).optional(),
  referenceNumber: z.string().max(120).optional().default(''),
  notes: z.string().max(500).optional().default(''),
  receivedAt: z.string().max(40).optional(),
  allocations:
    z
      .array(
        z.object({
          saleId: z.string().min(1),
          invoiceNumber: z.string().min(1),
          amount: z.number().positive(),
        })
      )
      .optional()
      .default([]),
  idempotencyKey: z.string().optional(),
});

export const createLoanSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  loanNumber: z.string().trim().min(3).max(60).optional(),
  dealerId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque']),
  referenceNumber: z.string().max(120).optional().default(''),
  dueDate: z.string().max(32).optional(),
  notes: z.string().max(500).optional().default(''),
  givenAt: z.string().max(40).optional(),
  idempotencyKey: z.string().optional(),
});

export const createSupplierPurchaseSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  purchaseNumber: z.string().trim().min(3).max(60).optional(),
  dealerId: z.string().min(1),
  totalAmount: z.number().positive(),
  initialPaid: z.number().nonnegative().optional().default(0),
  paymentMethod: z
    .enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Split', 'Credit'])
    .optional()
    .default('Credit'),
  paymentBreakdown: z.array(paymentBreakdownPartSchema).optional(),
  cashSource: z.enum(['drawer', 'external']).optional().default('drawer'),
  referenceNumber: z.string().max(120).optional().default(''),
  lotNumber: z.string().max(80).optional(),
  itemsSummary: z.string().max(300).optional(),
  notes: z.string().max(500).optional().default(''),
  purchasedAt: z.string().max(40).optional(),
  upfrontPaymentId: z.string().trim().min(3).max(80).optional(),
  upfrontPaymentNumber: z.string().trim().min(3).max(60).optional(),
  upfrontPayment: z
    .object({
      id: z.string().trim().min(3).max(80).optional(),
      paymentNumber: z.string().trim().min(3).max(60).optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
  idempotencyKey: z.string().optional(),
});

export const createSupplierPaymentSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  paymentNumber: z.string().trim().min(3).max(60).optional(),
  dealerId: z.string().min(1),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Split', 'Other']),
  paymentBreakdown: z.array(paymentBreakdownPartSchema).optional(),
  cashSource: z.enum(['drawer', 'external']).optional().default('drawer'),
  referenceNumber: z.string().max(120).optional().default(''),
  notes: z.string().max(500).optional().default(''),
  paidAt: z.string().max(40).optional(),
  allocations:
    z
      .array(
        z.object({
          purchaseId: z.string().min(1),
          purchaseNumber: z.string().min(1),
          amount: z.number().positive(),
        })
      )
      .optional()
      .default([]),
  idempotencyKey: z.string().optional(),
});

export const reversalSchema = z.object({
  targetType: z.enum([
    'sale',
    'payment',
    'loan',
    'supplier_purchase',
    'supplier_payment',
    'expense',
    'owner_capital',
  ]),
  saleId: z.string().optional(),
  paymentId: z.string().optional(),
  loanId: z.string().optional(),
  purchaseId: z.string().optional(),
  supplierPaymentId: z.string().optional(),
  expenseId: z.string().optional(),
  ownerEntryId: z.string().optional(),
  entryId: z.string().optional(),
  reason: z.string().trim().min(5).max(300),
});

export const createExpenseSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  expenseNumber: z.string().trim().min(3).max(60).optional(),
  category: z.enum([
    'Utility Bills',
    'Wi-Fi & Internet',
    'Food & Tea',
    'Shop Rent',
    'Salaries & Wages',
    'Courier & Rider',
    'Repair & Maintenance',
    'Other',
  ]),
  title: z.string().trim().min(1).max(200),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque']).default('Cash'),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  referenceNumber: z.string().max(120).nullable().optional().default(''),
  notes: z.string().max(500).nullable().optional().default(''),
  idempotencyKey: z.string().optional(),
});

export const createOwnerCapitalSchema = z.object({
  id: z.string().trim().min(3).max(80).optional(),
  entryNumber: z.string().trim().min(3).max(60).optional(),
  entryType: z.enum(['withdrawal', 'deposit']),
  amount: z.number().positive(),
  paymentMethod: z.enum(['Cash', 'Bank Transfer', 'Easypaisa', 'JazzCash', 'Cheque']).default('Cash'),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(500).nullable().optional().default(''),
  idempotencyKey: z.string().optional(),
});

export const mobileBatchSchema = z.object({
  units: z
    .array(
      z.object({
        id: z.string().trim().min(3).max(80).optional(),
        imei: z.string().min(14).max(20),
        modelName: z.string().trim().min(1).max(160),
        brandName: z.string().trim().max(80).optional().default(''),
        phoneType: z.enum(['iphone', 'android', 'keypad']).optional().default('iphone'),
        productId: z.string().optional(),
        ram: z.string().trim().max(40).optional().default(''),
        storage: z.string().trim().max(40).optional().default(''),
        color: z.string().trim().max(60).optional().default(''),
        batteryHealth: z.number().int().min(1).max(100).nullable().optional(),
        ptaStatus: z.enum(['PTA Approved', 'Non-PTA', 'JV / Locked']).default('Non-PTA'),
        lotNumber: z.string().trim().min(1).max(80),
        supplier: z.string().trim().max(120).optional(),
        supplierPhone: z.string().trim().max(40).optional(),
        supplierDealerId: z.string().trim().max(80).optional(),
        supplierPurchaseId: z.string().trim().max(80).optional(),
        shelfId: z.string().min(1),
        purchaseCost: z.number().nonnegative().default(0),
        sellingPrice: z.number().nonnegative().default(0),
        notes: z.string().max(400).optional(),
        sourceType: z.enum(['wholesale_lot', 'customer_purchase']).default('wholesale_lot'),
        sellerName: z.string().trim().max(120).optional(),
        sellerPhone: z.string().trim().max(40).optional(),
        sellerCnic: z.string().trim().max(30).optional(),
        isCplcClear: z.boolean().default(false),
        cplcStatus: z.enum(['clear', 'pending', 'blocked', 'not_applicable']).default('not_applicable'),
      })
    )
    .min(1),
  newProducts: z
    .array(
      z.object({
        id: z.string().trim().min(3).max(80).optional(),
        name: z.string().trim().min(1).max(160),
        sku: z.string().trim().min(1).max(80).optional(),
      })
    )
    .optional(),
});

export const updateMobileUnitSchema = z.object({
  imei: z.string().min(14).max(20).optional(),
  modelName: z.string().trim().min(1).max(160).optional(),
  brandName: z.string().trim().max(80).optional(),
  phoneType: z.enum(['iphone', 'android', 'keypad']).optional(),
  ram: z.string().trim().max(40).optional(),
  storage: z.string().trim().max(40).optional(),
  color: z.string().trim().max(60).optional(),
  batteryHealth: z.number().int().min(1).max(100).nullable().optional(),
  ptaStatus: z.enum(['PTA Approved', 'Non-PTA', 'JV / Locked']).optional(),
  lotNumber: z.string().trim().max(80).optional(),
  supplier: z.string().trim().max(120).nullable().optional(),
  supplierPhone: z.string().trim().max(40).nullable().optional(),
  supplierDealerId: z.string().trim().max(80).nullable().optional(),
  supplierPurchaseId: z.string().trim().max(80).nullable().optional(),
  shelfId: z.string().optional(),
  purchaseCost: z.number().nonnegative().optional(),
  sellingPrice: z.number().nonnegative().optional(),
  status: z.enum(['available', 'sold', 'returned']).optional(),
  notes: z.string().max(400).nullable().optional(),
  sourceType: z.enum(['wholesale_lot', 'customer_purchase']).optional(),
  sellerName: z.string().trim().max(120).nullable().optional(),
  sellerPhone: z.string().trim().max(40).nullable().optional(),
  sellerCnic: z.string().trim().max(30).nullable().optional(),
  isCplcClear: z.boolean().optional(),
  cplcStatus: z.enum(['clear', 'pending', 'blocked', 'not_applicable']).optional(),
});

// Unwrap outbox envelope `{ data: { sale: ... } }` or direct REST payload
export function unwrapPayload<T = Record<string, unknown>>(body: unknown, nestedKey?: string): T {
  const raw = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const inner =
    raw.data && typeof raw.data === 'object' ? (raw.data as Record<string, unknown>) : raw;
  if (nestedKey && inner[nestedKey] && typeof inner[nestedKey] === 'object') {
    return inner[nestedKey] as T;
  }
  return inner as T;
}

export async function computeDealerBalanceTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  shopId: string,
  dealerId: string
): Promise<number> {
  const [salesAgg] = await tx
    .select({ total: sql<number>`coalesce(sum(${sales.total}), 0)` })
    .from(sales)
    .where(and(eq(sales.shopId, shopId), eq(sales.dealerId, dealerId), eq(sales.isReversed, false)));

  const [loansAgg] = await tx
    .select({ total: sql<number>`coalesce(sum(${dealerLoans.amount}), 0)` })
    .from(dealerLoans)
    .where(
      and(
        eq(dealerLoans.shopId, shopId),
        eq(dealerLoans.dealerId, dealerId),
        eq(dealerLoans.isReversed, false)
      )
    );

  const [payAgg] = await tx
    .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)` })
    .from(payments)
    .where(
      and(
        eq(payments.shopId, shopId),
        eq(payments.dealerId, dealerId),
        eq(payments.isReversed, false)
      )
    );

  const net = roundPKR(
    Number(salesAgg?.total || 0) + Number(loansAgg?.total || 0) - Number(payAgg?.total || 0)
  );
  return Math.max(0, net);
}
type DbTx = Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0];

/**
 * Returns an existing shelf for `shopId` (preferring `preferredShelfNumber` if present),
 * or auto-creates a hidden default shelf when the shop has 0 shelves (e.g. Racks & Shelves OFF).
 */
export async function ensureDefaultShelfTx(
  tx: DbTx,
  shopId: string,
  preferredShelfNumber = 'SH-01',
  preferredName = 'Main Counter'
): Promise<typeof shelves.$inferSelect> {
  const existing = await tx.select().from(shelves).where(eq(shelves.shopId, shopId));
  const preferred = existing.find((s) => s.shelfNumber === preferredShelfNumber) || existing[0];
  if (preferred) return preferred;

  const newId = makeId('shf');
  await tx
    .insert(shelves)
    .values({
      id: newId,
      shopId,
      shelfNumber: preferredShelfNumber,
      name: preferredName,
      description: 'Default storage location',
      warehouseId: 'wh-main',
      status: 'active',
    })
    .onConflictDoNothing();

  const [resolved] = await tx
    .select()
    .from(shelves)
    .where(eq(shelves.shopId, shopId))
    .limit(1);
  if (!resolved) {
    throw new Error('Unable to provision default storage shelf.');
  }
  return resolved;
}

/**
 * Safely increments `inventoryLocations` within a transaction, aggregating quantities per
 * `(productId, shelfId)`, row-locking existing shelves, and verifying parent product/shelf
 * existence before inserting new location rows (falling back to a default shelf if deleted).
 */
export async function restoreInventoryIncrementTx(
  tx: DbTx,
  shopId: string,
  entries: Array<{ productId: string; shelfId: string; shelfNumber: string; quantity: number }>
): Promise<void> {
  const aggregated = new Map<
    string,
    { productId: string; shelfId: string; shelfNumber: string; quantity: number }
  >();
  for (const entry of entries) {
    if (!entry.productId || !entry.shelfId || entry.quantity <= 0) continue;
    const key = `${entry.productId}::${entry.shelfId}`;
    const existing = aggregated.get(key);
    if (existing) {
      existing.quantity += entry.quantity;
    } else {
      aggregated.set(key, { ...entry });
    }
  }
  if (aggregated.size === 0) return;

  const now = new Date();
  for (const entry of aggregated.values()) {
    const [loc] = await tx
      .select()
      .from(inventoryLocations)
      .where(
        and(
          eq(inventoryLocations.shopId, shopId),
          eq(inventoryLocations.productId, entry.productId),
          eq(inventoryLocations.shelfId, entry.shelfId)
        )
      )
      .for('update')
      .limit(1);

    if (loc) {
      await tx
        .update(inventoryLocations)
        .set({ quantity: loc.quantity + entry.quantity, updatedAt: now })
        .where(eq(inventoryLocations.id, loc.id));
    } else {
      const [prodExists] = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, entry.productId), eq(products.shopId, shopId)))
        .limit(1);
      const [shelfExists] = await tx
        .select({ id: shelves.id, shelfNumber: shelves.shelfNumber })
        .from(shelves)
        .where(and(eq(shelves.id, entry.shelfId), eq(shelves.shopId, shopId)))
        .limit(1);
      if (prodExists) {
        const targetShelf = shelfExists || (await ensureDefaultShelfTx(tx, shopId));
        const [fallbackLoc] = shelfExists
          ? [undefined]
          : await tx
            .select()
            .from(inventoryLocations)
            .where(
              and(
                eq(inventoryLocations.shopId, shopId),
                eq(inventoryLocations.productId, entry.productId),
                eq(inventoryLocations.shelfId, targetShelf.id)
              )
            )
            .for('update')
            .limit(1);

        if (fallbackLoc) {
          await tx
            .update(inventoryLocations)
            .set({ quantity: fallbackLoc.quantity + entry.quantity, updatedAt: now })
            .where(eq(inventoryLocations.id, fallbackLoc.id));
        } else {
          await tx.insert(inventoryLocations).values({
            id: makeId('inv'),
            shopId,
            productId: entry.productId,
            shelfId: targetShelf.id,
            shelfNumber: targetShelf.shelfNumber,
            quantity: entry.quantity,
          });
        }
      }
    }
  }
}

/**
 * Restores both non-serialized shelf stock and serialized mobile unit shelves/statuses
 * inside a reversal or cascade-delete transaction. Serialized units restore stock to each
 * unit's actual `shelfId` rather than the line's fallback `item.shelfId`.
 */
export async function restoreSoldStockForSaleItemsTx(
  tx: DbTx,
  shopId: string,
  items: Array<Pick<typeof saleItems.$inferSelect, 'productId' | 'shelfId' | 'shelfNumber' | 'quantity' | 'mobileUnitIds'>>
): Promise<void> {
  const incrementEntries: Array<{ productId: string; shelfId: string; shelfNumber: string; quantity: number }> = [];
  const unitIdsToRestore = new Set<string>();

  for (const item of items) {
    const unitIds = Array.isArray(item.mobileUnitIds) ? item.mobileUnitIds.filter(Boolean) : [];
    if (unitIds.length > 0) {
      unitIds.forEach((uid) => unitIdsToRestore.add(uid));
    } else {
      incrementEntries.push({
        productId: item.productId,
        shelfId: item.shelfId,
        shelfNumber: item.shelfNumber,
        quantity: item.quantity,
      });
    }
  }

  if (unitIdsToRestore.size > 0) {
    const lockedUnits = await tx
      .select({
        id: mobileUnits.id,
        productId: mobileUnits.productId,
        shelfId: mobileUnits.shelfId,
        shelfNumber: mobileUnits.shelfNumber,
        status: mobileUnits.status,
      })
      .from(mobileUnits)
      .where(and(eq(mobileUnits.shopId, shopId), inArray(mobileUnits.id, Array.from(unitIdsToRestore))))
      .for('update');

    for (const u of lockedUnits) {
      if (u.status === 'sold') {
        incrementEntries.push({
          productId: u.productId,
          shelfId: u.shelfId,
          shelfNumber: u.shelfNumber,
          quantity: 1,
        });
      }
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
      .where(and(eq(mobileUnits.shopId, shopId), inArray(mobileUnits.id, Array.from(unitIdsToRestore))));
  }

  await restoreInventoryIncrementTx(tx, shopId, incrementEntries);
}

export function reconcileTruncatedPaymentFields<TMethod extends string>(
  paymentMethod: TMethod,
  paymentBreakdown: PaymentBreakdownPart[] | null | undefined,
  referenceNumber: string | null | undefined,
  nextAmount: number
): { paymentMethod?: TMethod; paymentBreakdown?: PaymentBreakdownPart[] | null } {
  if (!paymentBreakdown) return {};
  const adjustedParts = adjustPaymentBreakdownToAppliedAmount(paymentBreakdown, nextAmount);
  if (adjustedParts.length === 0) return {};
  const resolved = resolveEffectivePaymentSelection(
    paymentMethod,
    adjustedParts,
    referenceNumber || ''
  );
  return {
    paymentMethod: resolved.paymentMethod,
    paymentBreakdown: resolved.paymentBreakdown ?? null,
  };
}

export async function deleteSaleCascadeInTx(
  tx: DbTx,
  shopId: string,
  saleRow: typeof sales.$inferSelect
): Promise<{ deletedPaymentIds: string[]; historyTokens: string[] }> {
  const historyTokens: string[] = [saleRow.id, saleRow.invoiceNumber];
  const deletedPaymentIds: string[] = [];

  const items = await tx
    .select()
    .from(saleItems)
    .where(and(eq(saleItems.shopId, shopId), eq(saleItems.saleId, saleRow.id)));

  if (!saleRow.isReversed) {
    await restoreSoldStockForSaleItemsTx(tx, shopId, items);
  }

  // Cascade linked payment allocations & payments tied to this sale
  const linkedAllocs = await tx
    .select()
    .from(paymentAllocations)
    .where(and(eq(paymentAllocations.shopId, shopId), eq(paymentAllocations.saleId, saleRow.id)));

  const affectedPaymentIds = Array.from(new Set(linkedAllocs.map((a) => a.paymentId)));
  if (linkedAllocs.length > 0) {
    await tx
      .delete(paymentAllocations)
      .where(and(eq(paymentAllocations.shopId, shopId), eq(paymentAllocations.saleId, saleRow.id)));
  }

  for (const payId of affectedPaymentIds) {
    const remainingAllocs = await tx
      .select()
      .from(paymentAllocations)
      .where(and(eq(paymentAllocations.shopId, shopId), eq(paymentAllocations.paymentId, payId)));

    const [payRow] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.id, payId), eq(payments.shopId, shopId)))
      .for('update')
      .limit(1);

    if (!payRow) continue;

    if (remainingAllocs.length === 0) {
      await tx.delete(payments).where(and(eq(payments.id, payId), eq(payments.shopId, shopId)));
      deletedPaymentIds.push(payId);
      historyTokens.push(payRow.id, payRow.paymentNumber);
    } else {
      const removedSum = linkedAllocs
        .filter((a) => a.paymentId === payId)
        .reduce((s, a) => s + a.amount, 0);
      const nextPayAmount = Math.max(0, roundPKR(payRow.amount - removedSum));
      if (nextPayAmount <= 0) {
        await tx
          .delete(paymentAllocations)
          .where(and(eq(paymentAllocations.paymentId, payId), eq(paymentAllocations.shopId, shopId)));
        await tx.delete(payments).where(and(eq(payments.id, payId), eq(payments.shopId, shopId)));
        deletedPaymentIds.push(payId);
        historyTokens.push(payRow.id, payRow.paymentNumber);
      } else {
        const reconciled = reconcileTruncatedPaymentFields(
          payRow.paymentMethod,
          payRow.paymentBreakdown,
          payRow.referenceNumber,
          nextPayAmount
        );
        await tx
          .update(payments)
          .set({
            amount: nextPayAmount,
            ...reconciled,
          })
          .where(and(eq(payments.id, payId), eq(payments.shopId, shopId)));
      }
    }
  }

  await tx.delete(saleItems).where(and(eq(saleItems.shopId, shopId), eq(saleItems.saleId, saleRow.id)));
  await tx.delete(sales).where(and(eq(sales.id, saleRow.id), eq(sales.shopId, shopId)));

  return { deletedPaymentIds, historyTokens };
}
export async function computeDayCashFiguresTx(
  tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0],
  shopId: string,
  businessDate: string
) {
  const datePrefix = `${businessDate}%`;
  const [payRows, loanRows, supPayRows, expRows, ownerRows] = await Promise.all([
    tx
      .select({
        amount: payments.amount,
        paymentMethod: payments.paymentMethod,
        paymentBreakdown: payments.paymentBreakdown,
        referenceNumber: payments.referenceNumber,
        receivedAt: payments.receivedAt,
        isReversed: payments.isReversed,
      })
      .from(payments)
      .where(
        and(
          eq(payments.shopId, shopId),
          eq(payments.isReversed, false),
          sql`${payments.receivedAt} LIKE ${datePrefix}`
        )
      ),
    tx
      .select({
        amount: dealerLoans.amount,
        paymentMethod: dealerLoans.paymentMethod,
        givenAt: dealerLoans.givenAt,
        isReversed: dealerLoans.isReversed,
      })
      .from(dealerLoans)
      .where(
        and(
          eq(dealerLoans.shopId, shopId),
          eq(dealerLoans.isReversed, false),
          sql`${dealerLoans.givenAt} LIKE ${datePrefix}`
        )
      ),
    tx
      .select({
        amount: supplierPayments.amount,
        paymentMethod: supplierPayments.paymentMethod,
        paymentBreakdown: supplierPayments.paymentBreakdown,
        cashSource: supplierPayments.cashSource,
        paidAt: supplierPayments.paidAt,
        isReversed: supplierPayments.isReversed,
      })
      .from(supplierPayments)
      .where(
        and(
          eq(supplierPayments.shopId, shopId),
          eq(supplierPayments.isReversed, false),
          sql`${supplierPayments.paidAt} LIKE ${datePrefix}`
        )
      ),
    tx
      .select({
        amount: expenses.amount,
        paymentMethod: expenses.paymentMethod,
        expenseDate: expenses.expenseDate,
      })
      .from(expenses)
      .where(
        and(
          eq(expenses.shopId, shopId),
          eq(expenses.isReversed, false),
          eq(expenses.expenseDate, businessDate)
        )
      ),
    tx
      .select({
        amount: ownerCapitalEntries.amount,
        paymentMethod: ownerCapitalEntries.paymentMethod,
        entryType: ownerCapitalEntries.entryType,
        entryDate: ownerCapitalEntries.entryDate,
      })
      .from(ownerCapitalEntries)
      .where(
        and(
          eq(ownerCapitalEntries.shopId, shopId),
          eq(ownerCapitalEntries.isReversed, false),
          eq(ownerCapitalEntries.entryDate, businessDate)
        )
      ),
  ]);

  const breakdown = computeDayCashBreakdown({
    businessDate,
    payments: payRows.map((p) => ({
      amount: Number(p.amount || 0),
      paymentMethod: p.paymentMethod,
      paymentBreakdown: p.paymentBreakdown ?? undefined,
      referenceNumber: p.referenceNumber,
      receivedAt: p.receivedAt,
      isReversed: p.isReversed,
    })),
    dealerLoans: loanRows.map((l) => ({
      amount: Number(l.amount || 0),
      paymentMethod: l.paymentMethod,
      givenAt: l.givenAt,
      isReversed: l.isReversed,
    })),
    supplierPayments: supPayRows.map((sp) => ({
      amount: Number(sp.amount || 0),
      paymentMethod: sp.paymentMethod,
      paymentBreakdown: sp.paymentBreakdown ?? undefined,
      cashSource: sp.cashSource,
      paidAt: sp.paidAt,
      isReversed: sp.isReversed,
    })),
  });

  let standaloneCashExpenses = 0;
  for (const e of expRows) {
    if (e.expenseDate !== businessDate) continue;
    if (e.paymentMethod === 'Cash') {
      standaloneCashExpenses += Number(e.amount || 0);
    }
  }

  let ownerCashAdded = 0;
  let ownerDrawingsCash = 0;
  for (const o of ownerRows) {
    if (o.entryDate !== businessDate) continue;
    if (o.paymentMethod !== 'Cash') continue;
    if (o.entryType === 'deposit') ownerCashAdded += Number(o.amount || 0);
    else if (o.entryType === 'withdrawal') ownerDrawingsCash += Number(o.amount || 0);
  }

  return {
    cashSalesTotal: breakdown.cashSalesTotal,
    cashPaymentsReceived: breakdown.cashPaymentsReceived,
    cashLoansGiven: breakdown.cashLoansGiven,
    cashSupplierPayments: breakdown.cashSupplierPayments,
    standaloneCashExpenses,
    ownerCashAdded,
    ownerDrawingsCash,
  };
}

/**
 * Resolves a guaranteed-unique document number within a shop transaction.
 * Accepts an unused client-supplied candidate number when safe, or skips past
 * any existing numbers in the DB to allocate the next free sequential number.
 */
export async function resolveUniqueDocumentNumber(params: {
  tx: Pick<MunshiDb, 'select'>;
  table: AnyPgTable;
  shopIdCol: AnyPgColumn;
  numberCol: AnyPgColumn;
  shopId: string;
  prefix: string;
  baseSeq: number;
  candidateNumber?: string | null;
}): Promise<{ docNumber: string; nextSeq: number }> {
  let seq = Math.max(0, Math.floor(params.baseSeq)) + 1;
  const escapedPrefix = params.prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const seqRegex = new RegExp(`^${escapedPrefix}-(\\d+)$`);
  const trimmed = typeof params.candidateNumber === 'string' ? params.candidateNumber.trim() : '';

  if (trimmed) {
    const existing = await params.tx
      .select({ val: params.numberCol })
      .from(params.table)
      .where(and(eq(params.shopIdCol, params.shopId), eq(params.numberCol, trimmed)))
      .limit(1);
    if (existing.length === 0) {
      const match = trimmed.match(seqRegex);
      const parsedSuffix = match ? Number(match[1]) : 0;
      return {
        docNumber: trimmed,
        nextSeq: Math.max(seq, Number.isFinite(parsedSuffix) ? parsedSuffix : 0),
      };
    }
  }

  for (let attempt = 0; attempt < 1000; attempt += 1) {
    const candidate = `${params.prefix}-${seq}`;
    const existing = await params.tx
      .select({ val: params.numberCol })
      .from(params.table)
      .where(and(eq(params.shopIdCol, params.shopId), eq(params.numberCol, candidate)))
      .limit(1);
    if (existing.length === 0) {
      return { docNumber: candidate, nextSeq: seq };
    }
    seq += 1;
  }

  return {
    docNumber: `${params.prefix}-${seq}-${Date.now().toString(36).slice(-4)}`,
    nextSeq: seq,
  };
}
