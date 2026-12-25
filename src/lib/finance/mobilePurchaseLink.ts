import { roundPKR } from './money.ts';

export interface LinkableMobileUnit {
  id: string;
  imei: string;
  modelName: string;
  lotNumber?: string | null;
  supplierDealerId?: string | null;
  supplierPurchaseId?: string | null;
  purchaseCost: number;
  addedAt: string;
}

export interface LinkableSupplierPurchase {
  id: string;
  purchaseNumber: string;
  dealerId: string;
  totalAmount: number;
  amountPaid: number;
  balanceOwed: number;
  status: string;
  lotNumber?: string | null;
  itemsSummary?: string | null;
  purchasedAt: string;
  isReversed?: boolean;
}

export type MobilePurchaseReconciliationPlan =
  | { mode: 'delete_purchase' }
  | {
      mode: 'reduce_purchase';
      deductAmount: number;
      nextTotal: number;
      nextAmountPaid: number;
      nextBalanceOwed: number;
      nextStatus: 'paid' | 'partial' | 'unpaid';
      excessPaid: number;
      nextSummary?: string;
    };

/**
 * Extracts a leading quantity prefix such as `2x VIVO Y 05` -> `2`.
 */
export function parseSummaryUnitCount(itemsSummary?: string | null): number | null {
  if (!itemsSummary) return null;
  const match = itemsSummary.match(/^\s*(\d+)\s*x\s+(.+)$/i);
  if (!match) return null;
  const count = Number(match[1]);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : null;
}

/**
 * Resolves the supplier payable purchase bill associated with a serialized mobile unit.
 * Supports explicit `supplierPurchaseId`, IMEI-tagged `itemsSummary`, and legacy
 * lot/timestamp/model matching for previously recorded stock.
 */
export function findLinkedSupplierPurchaseForMobileUnit<
  TPurchase extends LinkableSupplierPurchase,
>(
  unit: LinkableMobileUnit,
  purchases: ReadonlyArray<TPurchase>
): TPurchase | null {
  const activePurchases = purchases.filter((p) => !p.isReversed);

  const explicitId = unit.supplierPurchaseId?.trim();
  if (explicitId) {
    const exactById = activePurchases.find((p) => p.id === explicitId);
    if (exactById) return exactById;
  }

  const dealerId = unit.supplierDealerId?.trim();
  if (!dealerId) return null;

  const dealerPurchases = activePurchases.filter((p) => p.dealerId === dealerId);
  if (dealerPurchases.length === 0) return null;

  const cleanImei = unit.imei?.trim();
  if (cleanImei) {
    const exactByImei = dealerPurchases.find((p) => (p.itemsSummary || '').includes(cleanImei));
    if (exactByImei) return exactByImei;
  }

  const unitTime = (unit.addedAt || '').trim().slice(0, 16);
  const unitLot = (unit.lotNumber || '').trim();
  const unitModel = (unit.modelName || '').trim().toLowerCase();
  if (!unitTime || !unitModel) return null;

  const legacyCandidates = dealerPurchases.filter((p) => {
    const pTime = (p.purchasedAt || '').trim().slice(0, 16);
    if (!pTime || pTime !== unitTime) return false;
    const pLot = (p.lotNumber || '').trim();
    if (unitLot && pLot && pLot !== unitLot) return false;
    const summaryLower = (p.itemsSummary || '').trim().toLowerCase();
    return Boolean(summaryLower && summaryLower.includes(unitModel));
  });

  if (legacyCandidates.length === 0) return null;
  if (legacyCandidates.length === 1) return legacyCandidates[0];

  const cleanCost = Math.max(0, roundPKR(unit.purchaseCost));
  const exactCostMatch = legacyCandidates.find((p) => roundPKR(p.totalAmount) === cleanCost);
  if (exactCostMatch) return exactCostMatch;

  const singlePrefixMatch = legacyCandidates.find(
    (p) => parseSummaryUnitCount(p.itemsSummary) === 1
  );
  return singlePrefixMatch || legacyCandidates[0];
}

/**
 * Counts how many *other* serialized units still belong to the same linked purchase bill.
 */
export function countOtherMobileUnitsForPurchase(
  unit: LinkableMobileUnit,
  purchase: LinkableSupplierPurchase,
  allUnits: ReadonlyArray<LinkableMobileUnit>
): number {
  const unitTime = (purchase.purchasedAt || '').trim().slice(0, 16);
  const purLot = (purchase.lotNumber || '').trim();
  const purSummaryLower = (purchase.itemsSummary || '').trim().toLowerCase();
  const unitModel = (unit.modelName || '').trim().toLowerCase();
  const unitHasExplicitLink = Boolean(
    unit.supplierPurchaseId && unit.supplierPurchaseId === purchase.id
  );
  const unitImeiInSummary = Boolean(
    unit.imei?.trim() && (purchase.itemsSummary || '').includes(unit.imei.trim())
  );

  let count = 0;
  for (const other of allUnits) {
    if (other.id === unit.id) continue;
    if (other.supplierPurchaseId === purchase.id) {
      count += 1;
      continue;
    }
    if (unitHasExplicitLink || unitImeiInSummary || other.supplierPurchaseId) {
      continue;
    }
    if (other.supplierDealerId !== purchase.dealerId) continue;
    const otherTime = (other.addedAt || '').trim().slice(0, 16);
    if (!unitTime || otherTime !== unitTime) continue;
    const otherLot = (other.lotNumber || '').trim();
    if (purLot && otherLot && otherLot !== purLot) continue;
    const otherModel = (other.modelName || '').trim().toLowerCase();
    if (otherModel && otherModel === unitModel && purSummaryLower.includes(otherModel)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Determines whether deleting a serialized unit should remove the entire supplier purchase bill
 * or reduce a multi-unit lot bill proportionally.
 */
export function planMobileUnitPurchaseReconciliation(params: {
  unit: LinkableMobileUnit;
  purchase: LinkableSupplierPurchase;
  otherLinkedUnitsCount: number;
}): MobilePurchaseReconciliationPlan {
  const { unit, purchase, otherLinkedUnitsCount } = params;
  const summaryCount = parseSummaryUnitCount(purchase.itemsSummary);
  const isLastUnit =
    otherLinkedUnitsCount === 0 && (summaryCount === null || summaryCount <= 1);
  const deductAmount = Math.max(0, roundPKR(unit.purchaseCost));
  const nextTotal = Math.max(0, roundPKR(purchase.totalAmount - deductAmount));

  if (isLastUnit || nextTotal <= 0) {
    return { mode: 'delete_purchase' };
  }

  const summaryMatch = purchase.itemsSummary?.match(/^\s*(\d+)\s*x\s+(.+)$/i);
  const nextSummary =
    summaryMatch && summaryCount && summaryCount > 1
      ? `${summaryCount - 1}x ${summaryMatch[2].trim()}`
      : purchase.itemsSummary || undefined;

  const currentPaid = Math.max(0, roundPKR(purchase.amountPaid));
  const excessPaid = Math.max(0, roundPKR(currentPaid - nextTotal));
  const nextAmountPaid = Math.min(nextTotal, currentPaid);
  const nextBalanceOwed = Math.max(0, roundPKR(nextTotal - nextAmountPaid));
  const nextStatus: 'paid' | 'partial' | 'unpaid' =
    nextBalanceOwed === 0 ? 'paid' : nextAmountPaid > 0 ? 'partial' : 'unpaid';

  return {
    mode: 'reduce_purchase',
    deductAmount,
    nextTotal,
    nextAmountPaid,
    nextBalanceOwed,
    nextStatus,
    excessPaid,
    nextSummary,
  };
}
