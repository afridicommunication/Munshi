import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeShelfStockValuation,
  computeStockValuation,
  computeWeightedAverageCost,
} from '../src/lib/financialEngine.ts';
import type { InventoryLocation, MobileUnit, Product } from '../src/types';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'prd-1',
  sku: 'SKU-1',
  barcode: 'BC-1',
  name: 'USB-C Cable',
  categoryId: 'cat-1',
  categoryName: 'Cables',
  brandId: 'brd-1',
  brandName: 'Anker',
  description: '',
  purchaseCost: 200,
  sellingPrice: 350,
  minStockLevel: 5,
  unit: 'piece',
  trackingType: 'quantity',
  status: 'active',
  createdAt: '2026-12-01',
  updatedAt: '2026-12-01',
  ...overrides,
});

const makeMobile = (overrides: Partial<MobileUnit>): MobileUnit => ({
  id: 'mob-1',
  imei: '351234567890123',
  productId: 'ser-1',
  brandName: 'Apple',
  modelName: 'iPhone 13',
  phoneType: 'iphone',
  storage: '128GB',
  color: 'Midnight',
  ptaStatus: 'PTA Approved',
  lotNumber: 'LOT-01',
  isCplcClear: true,
  purchaseCost: 110000,
  sellingPrice: 125000,
  shelfId: 'shf-1',
  shelfNumber: 'A-1',
  status: 'available',
  addedAt: '2026-12-01',
  addedBy: 'Owner',
  ...overrides,
});

describe('stockValuation helpers', () => {
  it('computes accessory and available mobile cost/selling values without double counting serialized templates', () => {
    const products: Product[] = [
      makeProduct({ id: 'acc-1', purchaseCost: 250, sellingPrice: 400 }),
      makeProduct({ id: 'acc-2', purchaseCost: 1000, sellingPrice: 1400 }),
      // Serialized parent template with non-zero inventoryLocations count must NOT be double counted
      makeProduct({ id: 'ser-1', trackingType: 'serialized', purchaseCost: 999999, sellingPrice: 999999 }),
    ];
    const stockMap: Record<string, number> = {
      'acc-1': 10,
      'acc-2': 0,
      'ser-1': 2,
    };
    const mobileUnits: MobileUnit[] = [
      makeMobile({ id: 'm1', status: 'available', purchaseCost: 80000, sellingPrice: 95000 }),
      // Optional rate pending (sellingPrice = 0) should still count cost without subtracting from projectedProfit
      makeMobile({ id: 'm2', imei: '351234567890124', status: 'available', purchaseCost: 45000, sellingPrice: 0 }),
      // Sold phone must NOT count toward stock at hand
      makeMobile({ id: 'm3', imei: '351234567890125', status: 'sold', purchaseCost: 50000, sellingPrice: 60000 }),
    ];

    const res = computeStockValuation({
      products,
      getProductStock: (id) => stockMap[id] ?? 0,
      mobileUnits,
    });

    assert.equal(res.accessories.skuCount, 2);
    assert.equal(res.accessories.inStockSkuCount, 1);
    assert.equal(res.accessories.outOfStockSkuCount, 1);
    assert.equal(res.accessories.totalPieces, 10);
    assert.equal(res.accessories.costValue, 2500);
    assert.equal(res.accessories.sellingValue, 4000);
    assert.equal(res.accessories.projectedProfit, 1500);

    assert.equal(res.mobiles.unitCount, 2);
    assert.equal(res.mobiles.pricedCount, 1);
    assert.equal(res.mobiles.unpricedCount, 1);
    assert.equal(res.mobiles.costValue, 125000);
    assert.equal(res.mobiles.sellingValue, 95000);
    assert.equal(res.mobiles.projectedProfit, 15000);

    assert.equal(res.total.totalUnits, 12);
    assert.equal(res.total.costValue, 127500);
    assert.equal(res.total.sellingValue, 99000);
    assert.equal(res.total.projectedProfit, 16500);
    assert.equal(res.total.unpricedMobileCount, 1);
  });

  it('computes per-shelf valuation combining non-serialized locations and available phones only', () => {
    const products: Product[] = [
      makeProduct({ id: 'acc-1', purchaseCost: 300, sellingPrice: 500 }),
      makeProduct({ id: 'ser-1', trackingType: 'serialized', purchaseCost: 100000, sellingPrice: 120000 }),
    ];
    const locations: InventoryLocation[] = [
      { id: 'l1', productId: 'acc-1', shelfId: 'shf-1', shelfNumber: 'A-1', quantity: 4 },
      { id: 'l2', productId: 'ser-1', shelfId: 'shf-1', shelfNumber: 'A-1', quantity: 1 },
      { id: 'l3', productId: 'acc-1', shelfId: 'shf-2', shelfNumber: 'B-1', quantity: 5 },
    ];
    const mobileUnits: MobileUnit[] = [
      makeMobile({ id: 'm1', shelfId: 'shf-1', status: 'available', purchaseCost: 60000, sellingPrice: 72000 }),
      makeMobile({ id: 'm2', shelfId: 'shf-1', status: 'sold', purchaseCost: 60000, sellingPrice: 72000 }),
    ];

    const shelf1 = computeShelfStockValuation({
      shelfId: 'shf-1',
      products,
      inventoryLocations: locations,
      mobileUnits,
    });

    assert.equal(shelf1.totalAccessories, 4);
    assert.equal(shelf1.availablePhones, 1);
    assert.equal(shelf1.costValue, 61200);
    assert.equal(shelf1.sellingValue, 74000);
  });

  it('computes moving Weighted Average Cost (WAC) for accessory restocks', () => {
    // Equal quantities: 10 pcs @ 100 + 10 pcs @ 120 = 110
    assert.equal(
      computeWeightedAverageCost({
        existingQuantity: 10,
        existingUnitCost: 100,
        addedQuantity: 10,
        newUnitCost: 120,
      }),
      110
    );

    // Unequal quantities: 2 pcs @ 100 + 20 pcs @ 120 = 2600 / 22 = 118
    assert.equal(
      computeWeightedAverageCost({
        existingQuantity: 2,
        existingUnitCost: 100,
        addedQuantity: 20,
        newUnitCost: 120,
      }),
      118
    );

    // Zero existing stock: 0 pcs @ 100 + 20 pcs @ 120 = 120
    assert.equal(
      computeWeightedAverageCost({
        existingQuantity: 0,
        existingUnitCost: 100,
        addedQuantity: 20,
        newUnitCost: 120,
      }),
      120
    );
  });
});
