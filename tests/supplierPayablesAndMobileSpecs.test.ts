import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDealerPayableBalance,
  computeDealerRawPayableBalance,
  computeDealerTotalPaidToShop,
  computeDealerTotalTakenFromShop,
  computeSupplierPayableLedger,
  countOtherMobileUnitsForPurchase,
  findLinkedSupplierPurchaseForMobileUnit,
  planMobileUnitPurchaseReconciliation,
  verifyFinancialIntegrity,
} from '../src/lib/financialEngine.ts';
import {
  formatImeiSnapshotLine,
  formatMobileSpecs,
  formatMobileUnitTitle,
  hasBatteryHealth,
  inferBrandNameFromText,
  inferPhoneTypeFromModel,
  shouldDefaultLotPayableRecording,
} from '../src/lib/mobileHelpers.ts';
import { parsePhoneQrPayload } from '../src/lib/qrParser.ts';
import { computeAuthoritativeSaleTotals, findUnpricedMobileCartItem } from '../src/lib/hardening.ts';
import {
  generateDynamicPayments,
  generateDynamicSales,
  generateInitialDealerLoans,
  generateInitialMobileDemoSales,
  generateInitialMobileUnits,
  generateInitialSupplierPayments,
  generateInitialSupplierPurchases,
  initialDealers,
  initialInventoryLocations,
  initialMobileInventoryLocations,
  initialMobileProducts,
  initialProducts,
} from '../src/data/mockData.ts';
import type { Dealer, SupplierPayment, SupplierPurchase } from '../src/types/index.ts';

test('Supplier payable math matches real-world example: take 80,000, pay 45,900 -> owe 34,100', () => {
  const dealer: Dealer = {
    id: 'dlr-shop-1',
    businessName: 'Al-Madina Telecom',
    accountType: 'supplier',
    contactPerson: 'Bilal Ahmed',
    phone: '0300-1112233',
    whatsapp: '0300-1112233',
    address: 'Hall Road',
    city: 'Lahore',
    notes: '',
    creditLimit: 0,
    status: 'active',
    createdAt: '2026-12-01',
  };

  const purchases: SupplierPurchase[] = [
    {
      id: 'spur-1',
      purchaseNumber: 'PUR-3001',
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      totalAmount: 80000,
      amountPaid: 45900,
      balanceOwed: 34100,
      status: 'partial',
      paymentMethod: 'Cash',
      itemsSummary: '10x Keypad & Android Stock',
      recordedById: 'usr-1',
      recordedByName: 'Owner',
      purchasedAt: '2026-12-01 10:00:00',
    },
  ];

  const payments: SupplierPayment[] = [
    {
      id: 'spay-1',
      paymentNumber: 'SPAY-6001',
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: 45900,
      paymentMethod: 'Cash',
      referenceNumber: 'PUR-PAID-PUR-3001',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 10:00:00',
      notes: 'Upfront payment',
      purchaseId: 'spur-1',
      allocations: [{ purchaseId: 'spur-1', purchaseNumber: 'PUR-3001', amount: 45900 }],
    },
    {
      id: 'spay-2',
      paymentNumber: 'SPAY-6002',
      dealerId: dealer.id,
      dealerName: dealer.businessName,
      amount: 20000,
      paymentMethod: 'Bank Transfer',
      referenceNumber: 'MBL-9981',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-02 15:30:00',
      notes: 'Partial settlement',
      allocations: [{ purchaseId: 'spur-1', purchaseNumber: 'PUR-3001', amount: 20000 }],
    },
  ];

  // After first payment (only upfront 45,900)
  assert.equal(computeDealerTotalTakenFromShop(purchases, dealer.id), 80000);
  assert.equal(computeDealerTotalPaidToShop([payments[0]], dealer.id), 45900);
  assert.equal(computeDealerPayableBalance(purchases, [payments[0]], dealer.id), 34100);

  // After second payment of 20,000 -> 14,100 remaining
  assert.equal(computeDealerTotalPaidToShop(payments, dealer.id), 65900);
  assert.equal(computeDealerPayableBalance(purchases, payments, dealer.id), 14100);

  // Ledger reconciliation
  const ledger = computeSupplierPayableLedger(purchases, payments, dealer.id);
  assert.equal(ledger.length, 3);
  assert.equal(ledger[0].type, 'supplier_purchase');
  assert.equal(ledger[0].credit, 80000);
  assert.equal(ledger[0].runningBalance, 80000);
  assert.equal(ledger[1].type, 'supplier_payment');
  assert.equal(ledger[1].debit, 45900);
  assert.equal(ledger[1].runningBalance, 34100);
  assert.equal(ledger[2].runningBalance, 14100);

  // Integrity check should pass when purchase balance reflects both payments
  purchases[0].amountPaid = 65900;
  purchases[0].balanceOwed = 14100;
  const report = verifyFinancialIntegrity({
    dealers: [dealer],
    sales: [],
    loans: [],
    payments: [],
    products: [],
    inventoryLocations: [],
    mobileUnits: [],
    supplierPurchases: purchases,
    supplierPayments: payments,
  });
  assert.equal(report.isHealthy, true);
  assert.equal(report.issues.length, 0);
});

test('Supplier payable reversals maintain exact double-entry zero offset', () => {
  const purchases: SupplierPurchase[] = [
    {
      id: 'spur-r1',
      purchaseNumber: 'PUR-3002',
      dealerId: 'dlr-s2',
      dealerName: 'Saddar Mobile Hub',
      totalAmount: 50000,
      amountPaid: 10000,
      balanceOwed: 40000,
      status: 'partial',
      paymentMethod: 'Cash',
      recordedById: 'usr-1',
      recordedByName: 'Owner',
      purchasedAt: '2026-12-01 11:00:00',
      isReversed: true,
      reversedAt: '2026-12-01 12:00:00',
      reversedBy: 'Owner',
      reversalReason: 'Returned stock',
    },
  ];
  const payments: SupplierPayment[] = [
    {
      id: 'spay-r1',
      paymentNumber: 'SPAY-6003',
      dealerId: 'dlr-s2',
      dealerName: 'Saddar Mobile Hub',
      amount: 10000,
      paymentMethod: 'Cash',
      referenceNumber: '',
      paidById: 'usr-1',
      paidByName: 'Owner',
      paidAt: '2026-12-01 11:00:00',
      notes: '',
      isReversed: true,
      reversedAt: '2026-12-01 12:00:00',
      reversedBy: 'Owner',
      reversalReason: 'Returned stock',
      allocations: [],
    },
  ];

  assert.equal(computeDealerRawPayableBalance(purchases, payments, 'dlr-s2'), 0);
  const ledger = computeSupplierPayableLedger(purchases, payments, 'dlr-s2');
  assert.equal(ledger.length, 4);
  assert.equal(ledger[ledger.length - 1].runningBalance, 0);
});

test('Mobile helpers format keypad, Android, and iPhone specs without fake defaults', () => {
  assert.equal(hasBatteryHealth(null), false);
  assert.equal(hasBatteryHealth(undefined), false);
  assert.equal(hasBatteryHealth(0), false);
  assert.equal(hasBatteryHealth(92), true);

  // Keypad phone with empty storage, empty color, null batteryHealth
  assert.equal(
    formatMobileSpecs(
      {
        phoneType: 'keypad',
        storage: '',
        color: '',
        batteryHealth: null,
        ptaStatus: 'PTA Approved',
      },
      { includePhoneType: true, includePta: true }
    ),
    'Keypad · PTA Approved'
  );

  // Android phone with storage & color but no batteryHealth
  assert.equal(
    formatMobileSpecs({
      phoneType: 'android',
      storage: '128GB',
      color: 'Blue',
      batteryHealth: null,
      ptaStatus: 'PTA Approved',
    }),
    '128GB · Blue · PTA Approved'
  );

  // Snapshot formatting never prints "null% BH" or "0% BH"
  const snapLine = formatImeiSnapshotLine({
    imei: '356789012345678',
    phoneType: 'keypad',
    brandName: 'Nokia',
    storage: '',
    color: '',
    batteryHealth: null,
    ptaStatus: 'PTA Approved',
  });
  assert.equal(snapLine.includes('BH'), false);
  assert.equal(snapLine.includes('null'), false);
  assert.equal(snapLine, 'IMEI 356789012345678 (Keypad · PTA Approved)');

  // Brand title avoids duplication
  assert.equal(formatMobileUnitTitle({ brandName: 'Samsung', modelName: 'Samsung Galaxy A15' }), 'Samsung Galaxy A15');
  assert.equal(formatMobileUnitTitle({ brandName: 'Nokia', modelName: '105 Dual SIM' }), 'Nokia 105 Dual SIM');
  assert.equal(formatMobileUnitTitle({ brandName: '', modelName: 'iPhone 13' }), 'iPhone 13');

  // Phone type & brand inference
  assert.equal(inferPhoneTypeFromModel('Nokia 105', 'Nokia'), 'keypad');
  assert.equal(inferPhoneTypeFromModel('Galaxy A15', 'Samsung'), 'android');
  assert.equal(inferPhoneTypeFromModel('iPhone 14 Pro', 'Apple'), 'iphone');
  assert.equal(inferBrandNameFromText('Itel 2160'), 'Itel');
  assert.equal(inferBrandNameFromText('Infinix Hot 40'), 'Infinix');
});

test('Updated Demo Mode mock data includes suppliers, keypad/android phones, payables, and passes financial integrity check', () => {
  const now = new Date('2026-12-01T12:00:00');
  const supplierAccounts = initialDealers.filter(
    (d) => d.accountType === 'supplier' || d.accountType === 'both'
  );
  assert.ok(supplierAccounts.length >= 2, 'Expected supplier accounts in demo dealers');

  const mobileUnits = generateInitialMobileUnits(now);
  assert.ok(mobileUnits.some((u) => (u.phoneType || 'iphone') === 'iphone'));
  assert.ok(mobileUnits.some((u) => u.brandName === 'Samsung' || u.brandName === 'Xiaomi'));
  assert.ok(mobileUnits.some((u) => Boolean(u.supplierDealerId)));

  const supplierPurchases = generateInitialSupplierPurchases(now);
  const supplierPayments = generateInitialSupplierPayments(now);
  assert.equal(computeDealerTotalTakenFromShop(supplierPurchases, 'dlr-sup-1'), 112000);
  assert.equal(computeDealerTotalPaidToShop(supplierPayments, 'dlr-sup-1'), 112000);
  assert.equal(computeDealerPayableBalance(supplierPurchases, supplierPayments, 'dlr-sup-1'), 0);
  assert.equal(computeDealerTotalTakenFromShop(supplierPurchases, 'dlr-sup-2'), 25000);
  assert.equal(computeDealerTotalPaidToShop(supplierPayments, 'dlr-sup-2'), 10000);
  assert.equal(computeDealerPayableBalance(supplierPurchases, supplierPayments, 'dlr-sup-2'), 15000);

  const report = verifyFinancialIntegrity({
    dealers: initialDealers,
    sales: [...generateInitialMobileDemoSales(now), ...generateDynamicSales(now)],
    loans: generateInitialDealerLoans(now),
    payments: generateDynamicPayments(now),
    products: [...initialProducts, ...initialMobileProducts],
    inventoryLocations: [...initialInventoryLocations, ...initialMobileInventoryLocations],
    mobileUnits,
    supplierPurchases,
    supplierPayments,
  });
  assert.equal(report.isHealthy, true, `Expected demo financial integrity to pass: ${JSON.stringify(report.issues)}`);

  // Android phone with RAM + storage + color, no batteryHealth
  assert.equal(
    formatMobileSpecs({
      phoneType: 'android',
      ram: '8GB',
      storage: '128GB',
      color: 'Blue',
      batteryHealth: null,
      ptaStatus: 'PTA Approved',
    }),
    '8GB / 128GB · Blue · PTA Approved'
  );

  // RAM only without storage
  assert.equal(
    formatMobileSpecs({
      phoneType: 'android',
      ram: '6GB',
      storage: '',
      color: '',
      batteryHealth: null,
      ptaStatus: 'PTA Approved',
    }),
    '6GB RAM · PTA Approved'
  );

  // QR parser parses RAM in JSON and delimited labels
  const jsonQr = parsePhoneQrPayload('{"imei":"356789012345678","model":"Galaxy A15","ram":"6gb","storage":"128gb","pta":"PTA"}');
  assert.equal(jsonQr.ram, '6GB');
  assert.equal(jsonQr.storage, '128GB');

  const delimitedQr = parsePhoneQrPayload('IMEI:356789012345678|MODEL:Redmi Note 13|RAM:8GB|STORAGE:256GB|PTA:PTA');
  assert.equal(delimitedQr.ram, '8GB');
  assert.equal(delimitedQr.storage, '256GB');

  assert.equal(report.isHealthy, true, `Expected healthy demo dataset, got: ${JSON.stringify(report.issues)}`);
  assert.equal(report.issues.length, 0);
  assert.ok(mobileUnits.some((u) => u.storage === '128GB'));
  assert.ok(mobileUnits.some((u) => u.storage === '256GB'));
});

test('Phones added with optional sellingPrice = 0 prompt for rate in POS cart and finalize cleanly when priced', () => {
  const unpricedPhoneCart = [
    { productName: 'Samsung Galaxy A15', unitPrice: 0, mobileUnitIds: ['mob-unpriced-1'] },
    { productName: 'Fast Cable', unitPrice: 500 },
  ];
  const flagged = findUnpricedMobileCartItem(unpricedPhoneCart);
  assert.equal(flagged?.productName, 'Samsung Galaxy A15');

  const pricedPhoneCart = [
    { productName: 'Samsung Galaxy A15', unitPrice: 38500, mobileUnitIds: ['mob-unpriced-1'] },
    { productName: 'Fast Cable', unitPrice: 500 },
  ];
  assert.equal(findUnpricedMobileCartItem(pricedPhoneCart), undefined);

  const saleTotals = computeAuthoritativeSaleTotals(
    [
      { quantity: 1, unitPrice: 38500, mobileUnitIds: ['mob-unpriced-1'] },
      { quantity: 1, unitPrice: 500 },
    ],
    0,
    0
  );
  assert.equal(saleTotals.total, 39000);
  assert.equal(saleTotals.outstandingAmount, 39000);
  assert.equal(saleTotals.status, 'outstanding');
});

test('Copy phone defaults Payable Khata recording ON when supplier matches, while Edit defaults OFF', () => {
  assert.equal(
    shouldDefaultLotPayableRecording({ isEditMode: false, matchedSupplierDealerId: 'dlr-a1-comm' }),
    true
  );
  assert.equal(
    shouldDefaultLotPayableRecording({ isEditMode: false, matchedSupplierDealerId: '' }),
    false
  );
  assert.equal(
    shouldDefaultLotPayableRecording({ isEditMode: true, matchedSupplierDealerId: 'dlr-a1-comm' }),
    false
  );
});

test('Deleting a 1-unit phone matches explicit ID, IMEI summary, or legacy lot+timestamp and deletes linked purchase bill', () => {
  const purExplicit = {
    id: 'spur-explicit',
    purchaseNumber: 'PUR-3027',
    dealerId: 'dlr-a1',
    totalAmount: 50000,
    amountPaid: 10000,
    balanceOwed: 40000,
    status: 'partial',
    lotNumber: 'LOT-2026-12-05',
    itemsSummary: '1x INFINIX Hot 50',
    purchasedAt: '2026-12-05 18:15',
  };
  const unitExplicit = {
    id: 'mob-explicit',
    imei: '351111111111111',
    modelName: 'Hot 50',
    lotNumber: 'LOT-2026-12-05',
    supplierDealerId: 'dlr-a1',
    supplierPurchaseId: 'spur-explicit',
    purchaseCost: 50000,
    addedAt: '2026-12-05 18:15',
  };

  const matchedExplicit = findLinkedSupplierPurchaseForMobileUnit(unitExplicit, [purExplicit]);
  assert.equal(matchedExplicit?.id, 'spur-explicit');
  assert.deepEqual(
    planMobileUnitPurchaseReconciliation({
      unit: unitExplicit,
      purchase: matchedExplicit!,
      otherLinkedUnitsCount: countOtherMobileUnitsForPurchase(unitExplicit, matchedExplicit!, [unitExplicit]),
    }),
    { mode: 'delete_purchase' }
  );

  // Legacy bill with IMEI inside itemsSummary
  const purImei = {
    id: 'spur-imei',
    purchaseNumber: 'PUR-3024',
    dealerId: 'dlr-a1',
    totalAmount: 57000,
    amountPaid: 0,
    balanceOwed: 57000,
    status: 'unpaid',
    lotNumber: 'LOT-2026-12-05',
    itemsSummary: '1x TECNO SPARK 50 (350986944336847)',
    purchasedAt: '2026-12-05 18:12',
  };
  const unitImei = {
    id: 'mob-imei',
    imei: '350986944336847',
    modelName: 'SPARK 50',
    lotNumber: 'LOT-2026-12-05',
    supplierDealerId: 'dlr-a1',
    purchaseCost: 57000,
    addedAt: '2026-12-05 17:27',
  };
  const matchedImei = findLinkedSupplierPurchaseForMobileUnit(unitImei, [purImei]);
  assert.equal(matchedImei?.id, 'spur-imei');
  assert.deepEqual(
    planMobileUnitPurchaseReconciliation({
      unit: unitImei,
      purchase: matchedImei!,
      otherLinkedUnitsCount: countOtherMobileUnitsForPurchase(unitImei, matchedImei!, [unitImei]),
    }),
    { mode: 'delete_purchase' }
  );

  // Legacy 1x VIVO Y 05 (PUR-3008 Rs. 47,500 vs unit cost Rs. 47,000, matched via dealer+lot+timestamp+model)
  const purLegacyVivo = {
    id: 'spur-pur-3008',
    purchaseNumber: 'PUR-3008',
    dealerId: 'dlr-a1',
    totalAmount: 47500,
    amountPaid: 0,
    balanceOwed: 47500,
    status: 'unpaid',
    lotNumber: 'LOT-2026-12-05',
    itemsSummary: '1x VIVO Y 05',
    purchasedAt: '2026-12-05 17:18',
  };
  const unitLegacyVivo = {
    id: 'mob-vivo-1',
    imei: '369479084559935',
    modelName: 'Y 05',
    lotNumber: 'LOT-2026-12-05',
    supplierDealerId: 'dlr-a1',
    purchaseCost: 47000,
    addedAt: '2026-12-05 17:18',
  };
  const matchedLegacy = findLinkedSupplierPurchaseForMobileUnit(unitLegacyVivo, [purLegacyVivo]);
  assert.equal(matchedLegacy?.id, 'spur-pur-3008');
  assert.deepEqual(
    planMobileUnitPurchaseReconciliation({
      unit: unitLegacyVivo,
      purchase: matchedLegacy!,
      otherLinkedUnitsCount: countOtherMobileUnitsForPurchase(unitLegacyVivo, matchedLegacy!, [unitLegacyVivo]),
    }),
    { mode: 'delete_purchase' }
  );
});

test('Deleting 1 phone from a 2-unit lot reduces the purchase bill, and deleting the 2nd removes it completely (with excess payment trim)', () => {
  const purMulti = {
    id: 'spur-pur-3009',
    purchaseNumber: 'PUR-3009',
    dealerId: 'dlr-a1',
    totalAmount: 83000,
    amountPaid: 60000,
    balanceOwed: 23000,
    status: 'partial',
    lotNumber: 'LOT-2026-12-05',
    itemsSummary: '2x VIVO Y 05',
    purchasedAt: '2026-12-05 17:20',
  };
  const unitA = {
    id: 'mob-vivo-a',
    imei: '861257084072135',
    modelName: 'Y 05',
    lotNumber: 'LOT-2026-12-05',
    supplierDealerId: 'dlr-a1',
    purchaseCost: 41500,
    addedAt: '2026-12-05 17:20',
  };
  const unitB = {
    id: 'mob-vivo-b',
    imei: '861257084075914',
    modelName: 'Y 05',
    lotNumber: 'LOT-2026-12-05',
    supplierDealerId: 'dlr-a1',
    purchaseCost: 41500,
    addedAt: '2026-12-05 17:20',
  };

  const matched = findLinkedSupplierPurchaseForMobileUnit(unitA, [purMulti]);
  assert.equal(matched?.id, 'spur-pur-3009');

  const otherCountFirst = countOtherMobileUnitsForPurchase(unitA, purMulti, [unitA, unitB]);
  assert.equal(otherCountFirst, 1);

  const firstPlan = planMobileUnitPurchaseReconciliation({
    unit: unitA,
    purchase: purMulti,
    otherLinkedUnitsCount: otherCountFirst,
  });
  assert.deepEqual(firstPlan, {
    mode: 'reduce_purchase',
    deductAmount: 41500,
    nextTotal: 41500,
    nextAmountPaid: 41500,
    nextBalanceOwed: 0,
    nextStatus: 'paid',
    excessPaid: 18500,
    nextSummary: '1x VIVO Y 05',
  });

  // Now simulate 2nd unit deletion against updated purchase
  const updatedPur = {
    ...purMulti,
    totalAmount: firstPlan.nextTotal,
    amountPaid: firstPlan.nextAmountPaid,
    balanceOwed: firstPlan.nextBalanceOwed,
    status: firstPlan.nextStatus,
    itemsSummary: firstPlan.nextSummary,
  };
  const otherCountSecond = countOtherMobileUnitsForPurchase(unitB, updatedPur, [unitB]);
  assert.equal(otherCountSecond, 0);
  const secondPlan = planMobileUnitPurchaseReconciliation({
    unit: unitB,
    purchase: updatedPur,
    otherLinkedUnitsCount: otherCountSecond,
  });
  assert.deepEqual(secondPlan, { mode: 'delete_purchase' });
});
