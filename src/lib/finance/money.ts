/**
 * Integer-safe PKR rounding to eliminate floating-point drift across ledgers and invoices.
 */
export function roundPKR(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

/**
 * Computes moving Weighted Average Cost (WAC) for non-serialized bulk stock
 * when a new lot arrives at a different unit purchase cost.
 */
export function computeWeightedAverageCost(params: {
  existingQuantity: number;
  existingUnitCost: number;
  addedQuantity: number;
  newUnitCost: number;
}): number {
  const cleanExistingQty = Math.max(0, Math.floor(Number(params.existingQuantity) || 0));
  const cleanAddedQty = Math.max(0, Math.floor(Number(params.addedQuantity) || 0));
  const cleanOldCost = Math.max(0, roundPKR(Number(params.existingUnitCost) || 0));
  const cleanNewCost = Math.max(0, roundPKR(Number(params.newUnitCost) || 0));

  if (cleanAddedQty <= 0) return cleanOldCost;
  if (cleanExistingQty <= 0) return cleanNewCost;

  const totalUnits = cleanExistingQty + cleanAddedQty;
  return roundPKR((cleanExistingQty * cleanOldCost + cleanAddedQty * cleanNewCost) / totalUnits);
}
