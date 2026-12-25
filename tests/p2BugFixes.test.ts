import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProductNumericInputs } from '../src/lib/hardening.ts';

test('P2-13: parseProductNumericInputs preserves explicit 0 minStockLevel while defaulting blank to 10', () => {
  const zeroRes = parseProductNumericInputs({
    purchaseCostRaw: '400',
    sellingPriceRaw: '650',
    cartonPackSizeRaw: '50',
    dozenPriceRaw: '',
    cartonPriceRaw: '',
    minStockLevelRaw: '0',
    isPhoneCatalogProduct: false,
  });
  assert.deepEqual(zeroRes.errors, {});
  assert.equal(zeroRes.minStockLevel, 0);
  assert.equal(zeroRes.purchaseCost, 400);
  assert.equal(zeroRes.sellingPrice, 650);

  const blankRes = parseProductNumericInputs({
    purchaseCostRaw: '',
    sellingPriceRaw: '500',
    cartonPackSizeRaw: '',
    dozenPriceRaw: '',
    cartonPriceRaw: '',
    minStockLevelRaw: '',
    isPhoneCatalogProduct: false,
  });
  assert.deepEqual(blankRes.errors, {});
  assert.equal(blankRes.minStockLevel, 10);
  assert.equal(blankRes.purchaseCost, 0);
});

test('P2-13: parseProductNumericInputs rejects negative purchaseCost, negative minStockLevel, and invalid sellingPrice', () => {
  const negRes = parseProductNumericInputs({
    purchaseCostRaw: '-150',
    sellingPriceRaw: '0',
    cartonPackSizeRaw: '20',
    dozenPriceRaw: '',
    cartonPriceRaw: '',
    minStockLevelRaw: '-5',
    isPhoneCatalogProduct: false,
  });
  assert.ok(negRes.errors.purchaseCost);
  assert.ok(negRes.errors.minStockLevel);
  assert.ok(negRes.errors.sellingPrice);

  // Mobile catalog product allows blank/0 sellingPrice (set at sale), but blocks negative sellingPrice
  const phoneOk = parseProductNumericInputs({
    purchaseCostRaw: '0',
    sellingPriceRaw: '',
    cartonPackSizeRaw: '',
    dozenPriceRaw: '',
    cartonPriceRaw: '',
    minStockLevelRaw: '0',
    isPhoneCatalogProduct: true,
  });
  assert.deepEqual(phoneOk.errors, {});
  assert.equal(phoneOk.sellingPrice, 0);
  assert.equal(phoneOk.minStockLevel, 0);

  const phoneNeg = parseProductNumericInputs({
    purchaseCostRaw: '1000',
    sellingPriceRaw: '-50',
    cartonPackSizeRaw: '',
    dozenPriceRaw: '',
    cartonPriceRaw: '',
    minStockLevelRaw: '2',
    isPhoneCatalogProduct: true,
  });
  assert.ok(phoneNeg.errors.sellingPrice);
});
