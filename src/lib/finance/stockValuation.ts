import type { InventoryLocation, MobileUnit, Product } from '../../types';
import { roundPKR } from './money.ts';

export interface AccessoriesStockValuation {
  skuCount: number;
  inStockSkuCount: number;
  outOfStockSkuCount: number;
  totalPieces: number;
  costValue: number;
  sellingValue: number;
  projectedProfit: number;
}

export interface MobilesStockValuation {
  unitCount: number;
  pricedCount: number;
  unpricedCount: number;
  costValue: number;
  sellingValue: number;
  projectedProfit: number;
}

export interface CombinedStockValuation {
  accessories: AccessoriesStockValuation;
  mobiles: MobilesStockValuation;
  total: {
    totalUnits: number;
    costValue: number;
    sellingValue: number;
    projectedProfit: number;
    unpricedMobileCount: number;
  };
}

export interface ShelfStockValuation {
  totalAccessories: number;
  availablePhones: number;
  costValue: number;
  sellingValue: number;
}

export interface ComputeStockValuationParams {
  products?: Product[];
  getProductStock?: (productId: string) => number;
  mobileUnits?: MobileUnit[];
  includeAccessories?: boolean;
  includeSerialized?: boolean;
}

/**
 * Compute integer-safe stock investment (purchaseCost) and retail/wholesale value (sellingPrice)
 * across non-serialized accessories and available serialized mobile units without double counting.
 */
export function computeStockValuation(params: ComputeStockValuationParams): CombinedStockValuation {
  const {
    products = [],
    getProductStock,
    mobileUnits = [],
    includeAccessories = true,
    includeSerialized = true,
  } = params;

  const accessories: AccessoriesStockValuation = {
    skuCount: 0,
    inStockSkuCount: 0,
    outOfStockSkuCount: 0,
    totalPieces: 0,
    costValue: 0,
    sellingValue: 0,
    projectedProfit: 0,
  };

  let accPricedCost = 0;
  let accPricedSelling = 0;

  if (includeAccessories && getProductStock) {
    for (const p of products) {
      if (p.trackingType === 'serialized') continue;
      accessories.skuCount += 1;

      const qty = Math.max(0, roundPKR(getProductStock(p.id)));
      if (qty > 0) accessories.inStockSkuCount += 1;
      else accessories.outOfStockSkuCount += 1;

      const unitCost = Math.max(0, roundPKR(p.purchaseCost || 0));
      const unitSell = Math.max(0, roundPKR(p.sellingPrice || 0));
      const rowCost = roundPKR(qty * unitCost);
      const rowSell = roundPKR(qty * unitSell);

      accessories.totalPieces += qty;
      accessories.costValue += rowCost;
      accessories.sellingValue += rowSell;

      if (unitSell > 0) {
        accPricedCost += rowCost;
        accPricedSelling += rowSell;
      }
    }
  }
  accessories.projectedProfit = accPricedSelling - accPricedCost;

  const mobiles: MobilesStockValuation = {
    unitCount: 0,
    pricedCount: 0,
    unpricedCount: 0,
    costValue: 0,
    sellingValue: 0,
    projectedProfit: 0,
  };

  let mobPricedCost = 0;
  let mobPricedSelling = 0;

  if (includeSerialized) {
    for (const u of mobileUnits) {
      if (u.status !== 'available') continue;
      mobiles.unitCount += 1;

      const unitCost = Math.max(0, roundPKR(u.purchaseCost || 0));
      const unitSell = Math.max(0, roundPKR(u.sellingPrice || 0));

      mobiles.costValue += unitCost;
      mobiles.sellingValue += unitSell;

      if (unitSell > 0) {
        mobiles.pricedCount += 1;
        mobPricedCost += unitCost;
        mobPricedSelling += unitSell;
      } else {
        mobiles.unpricedCount += 1;
      }
    }
  }
  mobiles.projectedProfit = mobPricedSelling - mobPricedCost;

  return {
    accessories,
    mobiles,
    total: {
      totalUnits: accessories.totalPieces + mobiles.unitCount,
      costValue: accessories.costValue + mobiles.costValue,
      sellingValue: accessories.sellingValue + mobiles.sellingValue,
      projectedProfit: accessories.projectedProfit + mobiles.projectedProfit,
      unpricedMobileCount: mobiles.unpricedCount,
    },
  };
}

/**
 * Compute stock count and PKR valuation strictly for a single physical rack/shelf.
 */
export function computeShelfStockValuation(params: {
  shelfId: string;
  products?: Product[];
  inventoryLocations?: InventoryLocation[];
  mobileUnits?: MobileUnit[];
}): ShelfStockValuation {
  const { shelfId, products = [], inventoryLocations = [], mobileUnits = [] } = params;
  const productById = new Map<string, Product>();
  for (const p of products) {
    productById.set(p.id, p);
  }

  let totalAccessories = 0;
  let costValue = 0;
  let sellingValue = 0;

  for (const loc of inventoryLocations) {
    if (loc.shelfId !== shelfId || loc.quantity <= 0) continue;
    const prod = productById.get(loc.productId);
    if (!prod || prod.trackingType === 'serialized') continue;

    const qty = Math.max(0, roundPKR(loc.quantity));
    totalAccessories += qty;
    costValue += roundPKR(qty * Math.max(0, roundPKR(prod.purchaseCost || 0)));
    sellingValue += roundPKR(qty * Math.max(0, roundPKR(prod.sellingPrice || 0)));
  }

  let availablePhones = 0;
  for (const u of mobileUnits) {
    if (u.shelfId !== shelfId || u.status !== 'available') continue;
    availablePhones += 1;
    costValue += Math.max(0, roundPKR(u.purchaseCost || 0));
    sellingValue += Math.max(0, roundPKR(u.sellingPrice || 0));
  }

  return {
    totalAccessories,
    availablePhones,
    costValue,
    sellingValue,
  };
}
