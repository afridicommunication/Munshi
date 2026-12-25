import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAuthoritativeSaleTotals,
  isValidImeiDigits,
  normalizeBarcodeKey,
  normalizeImeiDigits,
  normalizePhoneKey,
  normalizeSkuKey,
} from '../src/lib/hardening';
import {
  canAdjustInventory,
  canDisburseLoans,
  canManageDealers,
  canOverrideCreditLimit,
  canReverseTransactions,
  canViewProfit,
  hashPassword,
  isPgUniqueViolation,
  redactCost,
  verifyPassword,
  type ShopMembershipContext,
} from '../src/server/auth';
import { hashIdempotencyPayload } from '../src/server/idempotency';
import { classifyHttpError } from '../src/lib/apiAdapter';
import {
  computeDealerBalance,
  computeDealerLedger,
  verifyFinancialIntegrity,
} from '../src/lib/financialEngine';
import {
  createDefaultTenantFeatureConfig,
  resolveTenantFeatures,
} from '../src/lib/featureFlags';
import type { Dealer, InventoryLocation, MobileUnit, Payment, Product, Sale, SaleItem } from '../src/types';

function makeShopCtx(
  role: ShopMembershipContext['role'],
  overrides: ShopMembershipContext['permissionOverrides'] = {}
): ShopMembershipContext {
  const featureConfig = createDefaultTenantFeatureConfig();
  return {
    membershipId: 'mem-test',
    shopId: 'shop-test',
    shopName: 'Test Wholesale Shop',
    role,
    status: 'active',
    permissionOverrides: overrides,
    featureConfig,
    resolvedFeatures: resolveTenantFeatures(featureConfig),
  };
}

describe('production audit - authoritative financial math & over-tendered cash clamping', () => {
  it('recomputes line totals, clamps excessive discounts, and computes exact change due without negative balance', () => {
    const result = computeAuthoritativeSaleTotals(
      [
        {
          quantity: 12,
          unitCount: 1,
          unitPrice: 12000,
          discount: 2000,
        },
        {
          quantity: 2,
          unitCount: 2,
          unitPrice: 500,
          discount: 5000, // exceeds gross 1000 -> must clamp to 1000
        },
      ],
      1500,
      10000 // customer hands 10,000 note for an 8,500 bill
    );

    assert.equal(result.lines[0].lineTotal, 10000);
    assert.equal(result.lines[1].discount, 1000);
    assert.equal(result.lines[1].lineTotal, 0);
    assert.equal(result.subtotal, 10000);
    assert.equal(result.discount, 1500);
    assert.equal(result.total, 8500);
    assert.equal(result.cashTendered, 10000);
    assert.equal(result.amountPaid, 8500);
    assert.equal(result.changeDue, 1500);
    assert.equal(result.outstandingAmount, 0);
    assert.equal(result.status, 'paid');
  });

  it('clamps invoice discount exceeding subtotal and rejects negative/NaN payment inputs', () => {
    const result = computeAuthoritativeSaleTotals(
      [
        {
          quantity: 5,
          unitCount: 5,
          unitPrice: 200,
          discount: -50,
        },
      ],
      50000,
      Number.NaN
    );

    assert.equal(result.subtotal, 1000);
    assert.equal(result.discount, 1000);
    assert.equal(result.total, 0);
    assert.equal(result.amountPaid, 0);
    assert.equal(result.changeDue, 0);
    assert.equal(result.outstandingAmount, 0);
  });

  it('computes partial payment outstanding balance accurately for credit sales', () => {
    const result = computeAuthoritativeSaleTotals(
      [
        {
          quantity: 1,
          unitCount: 1,
          unitPrice: 325000,
          discount: 5000,
          mobileUnitIds: ['mob-1'],
        },
      ],
      10000,
      100000
    );

    assert.equal(result.total, 310000);
    assert.equal(result.amountPaid, 100000);
    assert.equal(result.changeDue, 0);
    assert.equal(result.outstandingAmount, 210000);
    assert.equal(result.status, 'partial');
  });
});

describe('production audit - strict duplicate canonicalization (Phone, SKU, Barcode, IMEI)', () => {
  it('folds Pakistani mobile phone formats and Urdu numerals into one canonical key', () => {
    const variants = [
      '0300-1234567',
      '0300 123 4567',
      '+92 300 1234567',
      '0092-300-1234567',
      '923001234567',
      '۰۳۰۰-۱۲۳۴۵۶۷',
      '+۹۲ ۳۰۰ ۱۲۳۴۵۶۷',
    ];
    for (const v of variants) {
      assert.equal(normalizePhoneKey(v), '03001234567', `Expected ${v} to fold to 03001234567`);
    }
    assert.equal(normalizePhoneKey(''), '');
    assert.equal(normalizePhoneKey(undefined), '');
  });

  it('normalizes SKUs and barcodes case-insensitively and trims whitespace', () => {
    assert.equal(normalizeSkuKey('  chg-20w-pd  '), 'chg-20w-pd');
    assert.equal(normalizeSkuKey('CHG-20W-PD'), normalizeSkuKey('chg-20w-pd'));
    assert.equal(normalizeBarcodeKey(' 6901234567890 '), '6901234567890');
    assert.equal(normalizeBarcodeKey('   '), '');
  });

  it('normalizes Urdu/Arabic IMEI digits and validates 14-16 digit bounds strictly', () => {
    const urduNormalized = normalizeImeiDigits('۳۵۶۷۸۹-۱۰۲۳۴۵-۶۷۸');
    assert.equal(urduNormalized, '356789102345678');
    assert.equal(isValidImeiDigits('356789102345678'), true);
    assert.equal(isValidImeiDigits(urduNormalized), true);
    assert.equal(isValidImeiDigits('1234567890123'), false);
    assert.equal(isValidImeiDigits('12345678901234567'), false);
    assert.equal(isValidImeiDigits('not-an-imei'), false);
  });
});

describe('production audit - RBAC, cost redaction & DB error detection', () => {
  it('enforces strict role permissions for loans, dealer management, inventory, reversals, and profit visibility', () => {
    const owner = makeShopCtx('owner');
    const manager = makeShopCtx('manager');
    const restrictedManager = makeShopCtx('manager', { canDeleteOrReverse: false });
    const worker = makeShopCtx('sales_worker');
    const workerWithPayOverride = makeShopCtx('sales_worker', { canReceivePayments: true });

    assert.equal(canManageDealers(owner), true);
    assert.equal(canManageDealers(manager), true);
    assert.equal(canManageDealers(worker), false);

    assert.equal(canDisburseLoans(owner), true);
    assert.equal(canDisburseLoans(manager), true);
    assert.equal(canDisburseLoans(worker), false);
    assert.equal(canDisburseLoans(workerWithPayOverride), false);

    assert.equal(canAdjustInventory(owner), true);
    assert.equal(canAdjustInventory(manager), true);
    assert.equal(canAdjustInventory(worker), false);

    assert.equal(canReverseTransactions(owner), true);
    assert.equal(canReverseTransactions(manager), true);
    assert.equal(canReverseTransactions(restrictedManager), false);
    assert.equal(canReverseTransactions(worker), false);

    assert.equal(canOverrideCreditLimit(owner), true);
    assert.equal(canOverrideCreditLimit(worker), false);

    assert.equal(canViewProfit(owner), true);
    assert.equal(canViewProfit(worker), false);
    assert.equal(redactCost({ purchaseCost: 250000 }, worker).purchaseCost, 0);
    assert.equal(redactCost({ purchaseCost: 250000 }, owner).purchaseCost, 250000);
  });

  it('detects PostgreSQL 23505 unique constraint violations both directly and via cause', () => {
    assert.equal(isPgUniqueViolation({ code: '23505' }), true);
    assert.equal(isPgUniqueViolation({ cause: { code: '23505' } }), true);
    assert.equal(isPgUniqueViolation({ code: '23503' }), false);
    assert.equal(isPgUniqueViolation(null), false);
  });

  it('classifies HTTP 409 Conflict as a non-retryable validation rejection', () => {
    const classified = classifyHttpError(409, 'IMEI already exists');
    assert.equal(classified.httpStatus, 409);
    assert.equal(classified.errorCategory, 'validation');
    assert.equal(classified.retryable, false);
    assert.ok(classified.message.includes('IMEI already exists'));
  });
});

describe('production audit - idempotency payload hashing & conflict detection', () => {
  it('produces identical hashes regardless of object key order and detects payload tampering', () => {
    const hashA = hashIdempotencyPayload({
      dealerId: 'dlr-1',
      total: 50000,
      items: [{ productId: 'p1', qty: 2 }],
    });
    const hashB = hashIdempotencyPayload({
      items: [{ qty: 2, productId: 'p1' }],
      total: 50000,
      dealerId: 'dlr-1',
    });
    const hashTampered = hashIdempotencyPayload({
      dealerId: 'dlr-1',
      total: 50001,
      items: [{ productId: 'p1', qty: 2 }],
    });

    assert.equal(hashA, hashB);
    assert.notEqual(hashA, hashTampered);
  });
});

describe('production audit - double-entry ledger & serialized stock parity verification', () => {
  const dealer: Dealer = {
    id: 'dlr-1',
    businessName: 'Al-Madina Telecom',
    contactPerson: 'Tariq',
    phone: '0300-1234567',
    whatsapp: '0300-1234567',
    address: 'Hall Road',
    city: 'Lahore',
    creditLimit: 500000,
    status: 'active',
    notes: '',
    createdAt: '2026-01-01',
  };

  const phoneProduct: Product = {
    id: 'prd-mob-1',
    name: 'iPhone 15 Pro 256GB',
    sku: 'MOB-15P-256',
    barcode: '',
    categoryId: 'cat-mob',
    categoryName: 'Mobile Phones',
    brandId: 'brd-apple',
    brandName: 'Apple',
    unit: 'Unit',
    purchaseCost: 290000,
    sellingPrice: 315000,
    minStockLevel: 1,
    status: 'active',
    trackingType: 'serialized',
    description: 'Serialized iPhone 15 Pro',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  };

  it('maintains zero dealer balance after an over-tendered cash sale is clamped cleanly', () => {
    const rawItems: SaleItem[] = [
      {
        id: 'it-1',
        productId: phoneProduct.id,
        productName: phoneProduct.name,
        sku: phoneProduct.sku,
        shelfId: 'shf-v1',
        shelfNumber: 'V-01',
        quantity: 1,
        unit: 'piece',
        unitCount: 1,
        unitPrice: 315000,
        discount: 0,
        lineTotal: 315000,
        mobileUnitIds: ['mob-1'],
      },
    ];

    const totals = computeAuthoritativeSaleTotals(rawItems, 0, 320000); // 5,000 return change
    const normalizedItems: SaleItem[] = rawItems.map((it, idx) => ({
      ...it,
      quantity: totals.lines[idx].stockQuantity,
      unitCount: totals.lines[idx].billingCount,
      unitPrice: totals.lines[idx].unitPrice,
      discount: totals.lines[idx].discount,
      lineTotal: totals.lines[idx].lineTotal,
    }));

    const sale: Sale = {
      id: 'sal-1',
      invoiceNumber: 'INV-10001',
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      items: normalizedItems,
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      amountPaid: totals.amountPaid,
      outstandingAmount: totals.outstandingAmount,
      paymentMethod: 'Cash',
      status: totals.status,
      employeeId: 'usr-1',
      employeeName: 'Owner',
      createdAt: '2026-11-25 10:00',
    };

    const payment: Payment = {
      id: 'pay-1',
      paymentNumber: 'PAY-5001',
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: totals.amountPaid,
      paymentMethod: 'Cash',
      referenceNumber: 'INV-DEPOSIT-INV-10001',
      receivedById: 'usr-1',
      receivedByName: 'Owner',
      receivedAt: '2026-11-25 10:00',
      notes: '',
      allocations: [{ saleId: sale.id, invoiceNumber: sale.invoiceNumber, amount: totals.amountPaid }],
    };

    const soldUnit: MobileUnit = {
      id: 'mob-1',
      imei: '356789102345678',
      productId: phoneProduct.id,
      modelName: phoneProduct.name,
      brandName: 'Apple',
      storage: '256GB',
      color: 'Natural Titanium',
      batteryHealth: 96,
      ptaStatus: 'Non-PTA',
      lotNumber: 'DXB-01',
      supplier: 'Dubai Lot',
      shelfId: 'shf-v1',
      shelfNumber: 'V-01',
      purchaseCost: 290000,
      sellingPrice: 315000,
      status: 'sold',
      addedAt: '2026-11-25 09:00',
      addedBy: 'Owner',
      soldSaleId: sale.id,
      soldInvoiceNumber: sale.invoiceNumber,
      soldToDealerId: dealer.id,
      soldToDealerName: dealer.businessName,
      soldAt: sale.createdAt,
      soldPrice: 315000,
    };

    const invLoc: InventoryLocation = {
      id: 'inv-1',
      productId: phoneProduct.id,
      shelfId: 'shf-v1',
      shelfNumber: 'V-01',
      quantity: 0,
    };

    assert.equal(totals.changeDue, 5000);
    assert.equal(computeDealerBalance([sale], [], [payment], dealer.id), 0);
    const ledger = computeDealerLedger([sale], [], [payment], dealer.id);
    assert.equal(ledger[ledger.length - 1].runningBalance, 0);

    const healthyReport = verifyFinancialIntegrity({
      dealers: [dealer],
      sales: [sale],
      loans: [],
      payments: [payment],
      products: [phoneProduct],
      inventoryLocations: [invLoc],
      mobileUnits: [soldUnit],
    });
    assert.equal(healthyReport.isHealthy, true);
    assert.equal(healthyReport.issues.length, 0);

    // If someone manually inflated inventoryLocations for a serialized phone, integrity audit must catch it
    const driftedReport = verifyFinancialIntegrity({
      dealers: [dealer],
      sales: [sale],
      loans: [],
      payments: [payment],
      products: [phoneProduct],
      inventoryLocations: [{ ...invLoc, quantity: 3 }],
      mobileUnits: [soldUnit],
    });
    assert.equal(driftedReport.isHealthy, false);
    assert.ok(driftedReport.issues.length > 0);
  });
});

describe('production audit - native email/password scrypt authentication', () => {
  it('generates unique salted scrypt hashes and verifies passwords safely', async () => {
    const hashA = await hashPassword('MunshiShop#2026');
    const hashB = await hashPassword('MunshiShop#2026');

    assert.ok(hashA.startsWith('scrypt$'));
    assert.notEqual(hashA, hashB, 'Same password must produce distinct salted hashes');

    assert.equal(await verifyPassword('MunshiShop#2026', hashA), true);
    assert.equal(await verifyPassword('MunshiShop#2026', hashB), true);
    assert.equal(await verifyPassword('WrongPassword!99', hashA), false);
    assert.equal(await verifyPassword('MunshiShop#2026', null), false);
    assert.equal(await verifyPassword('MunshiShop#2026', 'plain_unhashed_text'), false);
  });
});
