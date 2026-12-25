import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SAFE_PKR,
  MAX_SAFE_QTY,
  normalizeDigits,
  normalizeSearchText,
  matchesSearch,
  sanitizeMoneyInput,
  sanitizeQuantityInput,
  clampDiscount,
  blockInvalidNumericKeys,
  getExactMetricSizeClass,
  sanitizeDisplayText,
  formatCnic,
  isValidCnic,
  computeAuthoritativeSaleTotals,
  resolvePosCheckoutMode,
} from '../src/lib/hardening';
import { extractCleanImei, parsePhoneQrPayload } from '../src/lib/qrParser';
import {
  validateApiBaseUrl,
  parseRetryAfterMs,
  classifyHttpError,
  classifyFetchError,
  pushOutboxOperation,
} from '../src/lib/apiAdapter';
import {
  computeDealerBalance,
  computeDealerLedger,
  computeDealerRawNetBalance,
  verifyFinancialIntegrity,
} from '../src/lib/financialEngine';
import { generateStressTestDataset } from '../src/lib/stressData';
import {
  getPresetBounds,
  isDateInRange,
  getRangeDisplayLabel,
} from '../src/components/shared/DateRangeFilter';
import type { BackendConnectionConfig, Payment, SyncOutboxOperation } from '../src/types';

describe('hardening utilities — Urdu/Arabic scripts & search resilience', () => {
  it('converts Urdu (۰-۹) and Eastern Arabic (٠-٩) digits to ASCII 0-9', () => {
    assert.equal(normalizeDigits('۰۳۰۰-۱۲۳۴۵۶۷'), '0300-1234567');
    assert.equal(normalizeDigits('٣٥٦٧٨٩١٠٢٣٤٥٦٧٨'), '356789102345678');
    assert.equal(normalizeDigits('Rs. ۱۲۵,۰۰۰'), 'Rs. 125,000');
  });

  it('normalizes Arabic/Urdu Yeh, Kaf, Alef variants, and diacritics for search', () => {
    // Arabic Yeh (ي) and Kaf (ك) should match Urdu Yeh (ی) and Kaf (ک)
    assert.equal(normalizeSearchText('كراچي'), normalizeSearchText('کراچی'));
    // Alef with Madda/Hamza and diacritics (tashkeel) fold cleanly
    assert.equal(normalizeSearchText('بِسمِ اللہ'), normalizeSearchText('بسم اللہ'));
    assert.equal(normalizeSearchText('أحمد'), normalizeSearchText('احمد'));
  });

  it('preserves ZWNJ in display text while ignoring it in search normalization', () => {
    const withZwnj = 'موبائل\u200Cمارکیٹ';
    assert.equal(sanitizeDisplayText(withZwnj), withZwnj);
    assert.equal(normalizeSearchText(withZwnj), normalizeSearchText('موبائلمارکیٹ'));
  });

  it('supports mixed English + Urdu multi-token queries across fields', () => {
    const dealerName = 'الحمدللہ موبائل اینڈ اسیسریز سینٹر لاہور';
    const phone = '0300-1234567';
    assert.equal(matchesSearch('لاہور ۰۳۰۰', dealerName, phone), true);
    assert.equal(matchesSearch('موبائل 1234567', dealerName, phone), true);
    assert.equal(matchesSearch('موبائل کراچی', dealerName, phone), false);
    assert.equal(matchesSearch('', dealerName), true);
    assert.equal(matchesSearch('abc', null, undefined, ''), false);
  });

  it('formats and validates Pakistani 13-digit CNIC with Urdu/Arabic numeral support', () => {
    assert.equal(formatCnic('4210138492013'), '42101-3849201-3');
    assert.equal(formatCnic('۴۲۱۰۱-۳۸۴۹۲۰۱-۳'), '42101-3849201-3');
    assert.equal(formatCnic('42101-1234567-1'), '42101-1234567-1');
    assert.equal(isValidCnic('42101-3849201-3'), true);
    assert.equal(isValidCnic('۴۲۱۰۱۳۸۴۹۲۰۱۳'), true);
    assert.equal(isValidCnic('42101-1234'), false);
    assert.equal(isValidCnic(''), false);
    assert.equal(isValidCnic(null), false);
  });
});

describe('hardening utilities — numeric bounds, discounts & exact PKR display', () => {
  it('sanitizes money inputs and blocks NaN, Infinity, negative, scientific notation, and IMEI dumps', () => {
    assert.equal(sanitizeMoneyInput('125,000'), 125_000);
    assert.equal(sanitizeMoneyInput('۱۲۵,۰۰۰'), 125_000);
    assert.equal(sanitizeMoneyInput(-5000), 0);
    assert.equal(sanitizeMoneyInput(Number.NaN), 0);
    assert.equal(sanitizeMoneyInput(Number.POSITIVE_INFINITY), 0);
    assert.equal(sanitizeMoneyInput('1e15'), 0);
    assert.equal(sanitizeMoneyInput('356789102345678'), MAX_SAFE_PKR);
    assert.equal(sanitizeMoneyInput(999_999_999_999), MAX_SAFE_PKR);
  });

  it('sanitizes quantities within [min, MAX_SAFE_QTY]', () => {
    assert.equal(sanitizeQuantityInput('0', 1), 1);
    assert.equal(sanitizeQuantityInput('-12', 1), 1);
    assert.equal(sanitizeQuantityInput('1e6', 1), 1);
    assert.equal(sanitizeQuantityInput('۲۵', 1), 25);
    assert.equal(sanitizeQuantityInput('5000000', 1), MAX_SAFE_QTY);
  });

  it('clamps discounts strictly within [0, subtotal]', () => {
    assert.equal(clampDiscount(5000, 10000), 5000);
    assert.equal(clampDiscount(25000, 10000), 10000);
    assert.equal(clampDiscount(-300, 10000), 0);
    assert.equal(clampDiscount(500, 0), 0);
  });

  it('blocks e, E, +, - in numeric inputs while allowing digits and Backspace', () => {
    for (const badKey of ['e', 'E', '+', '-']) {
      let prevented = false;
      blockInvalidNumericKeys({ key: badKey, preventDefault: () => { prevented = true; } });
      assert.equal(prevented, true, `Expected ${badKey} to be prevented`);
    }
    let allowedPrevented = false;
    blockInvalidNumericKeys({ key: '5', preventDefault: () => { allowedPrevented = true; } });
    assert.equal(allowedPrevented, false);
  });

  it('steps down exact metric font sizes for large multi-crore PKR figures without abbreviation', () => {
    const shortVal = 'Rs. 125,000';
    const croreVal = 'Rs. 142,850,000';
    const billionVal = 'Rs. 1,420,850,000';
    assert.equal(getExactMetricSizeClass(shortVal), 'text-lg sm:text-xl xl:text-2xl');
    assert.equal(getExactMetricSizeClass(croreVal), 'text-sm sm:text-base xl:text-lg');
    assert.equal(getExactMetricSizeClass(billionVal), 'text-xs sm:text-sm xl:text-base');
  });
});

describe('qrParser — IMEI extraction, Urdu numerals & hostile payloads', () => {
  it('extracts valid 15-digit IMEI written in Urdu numerals', () => {
    const res = extractCleanImei('IMEI: ۳۵۶۷۸۹۱۰۲۳۴۵۶۷۸');
    assert.equal(res.isValidImei, true);
    assert.equal(res.imei, '356789102345678');
  });

  it('parses structured JSON QR and clamps extreme prices and battery health', () => {
    const payload = JSON.stringify({
      imei: '۳۵۶۷۸۹۱۰۲۳۴۵۶۷۸',
      model: 'iPhone 15 Pro <script>',
      storage: '۲۵۶gb',
      battery: 140,
      pta: 'non-pta',
      cost: 999999999999,
      price: 325000,
    });
    const parsed = parsePhoneQrPayload(payload);
    assert.equal(parsed.format, 'structured_json');
    assert.equal(parsed.isValidImei, true);
    assert.equal(parsed.imei, '356789102345678');
    assert.equal(parsed.brandName, 'Apple');
    assert.equal(parsed.storage, '256GB');
    assert.equal(parsed.batteryHealth, 100);
    assert.equal(parsed.ptaStatus, 'Non-PTA');
    assert.equal(parsed.purchaseCost, MAX_SAFE_PKR);
    assert.equal(parsed.sellingPrice, 325000);
    assert.equal(parsed.modelName?.includes('<'), false);
  });

  it('gracefully falls back on malformed JSON, JSON arrays, and oversized strings', () => {
    const malformed = parsePhoneQrPayload('{bad json 356789102345678}');
    assert.equal(malformed.isValidImei, true);
    assert.equal(malformed.imei, '356789102345678');

    const arrayJson = parsePhoneQrPayload('[1,2,3]');
    assert.equal(arrayJson.isValidImei, false);

    const huge = parsePhoneQrPayload('X'.repeat(5000));
    assert.equal(huge.raw.length, 1024);
  });
});

describe('apiAdapter — URL validation & HTTP 400/401/403/404/429/500 error classification', () => {
  it('validates HTTPS and localhost URLs while rejecting insecure or script URLs', () => {
    assert.equal(validateApiBaseUrl('https://api.munshierp.pk/').valid, true);
    assert.equal(validateApiBaseUrl('https://api.munshierp.pk/').normalizedUrl, 'https://api.munshierp.pk');
    assert.equal(validateApiBaseUrl('http://localhost:8080').valid, true);
    assert.equal(validateApiBaseUrl('http://127.0.0.1:4000').valid, true);
    assert.equal(validateApiBaseUrl('http://api.insecure.com').valid, false);
    assert.equal(validateApiBaseUrl('javascript:alert(1)').valid, false);
    assert.equal(validateApiBaseUrl('not-a-valid-url').valid, false);
    assert.equal(validateApiBaseUrl('').valid, true);
    assert.equal(validateApiBaseUrl('').normalizedUrl, '');
  });

  it('classifies HTTP status codes into retryable vs non-retryable categories', () => {
    const e400 = classifyHttpError(400, 'Invalid SKU');
    assert.equal(e400.errorCategory, 'validation');
    assert.equal(e400.retryable, false);

    const e401 = classifyHttpError(401);
    assert.equal(e401.errorCategory, 'auth');
    assert.equal(e401.retryable, false);

    const e403 = classifyHttpError(403);
    assert.equal(e403.errorCategory, 'permission');
    assert.equal(e403.retryable, false);

    const e404 = classifyHttpError(404, undefined, null, '/api/v1/sales');
    assert.equal(e404.errorCategory, 'not_found');
    assert.equal(e404.retryable, false);

    const e429 = classifyHttpError(429, undefined, '45');
    assert.equal(e429.errorCategory, 'rate_limit');
    assert.equal(e429.retryable, true);
    assert.equal(e429.retryAfterMs, 45_000);

    const e500 = classifyHttpError(500);
    assert.equal(e500.errorCategory, 'server');
    assert.equal(e500.retryable, true);

    const e503 = classifyHttpError(503);
    assert.equal(e503.errorCategory, 'server');
    assert.equal(e503.retryable, true);
  });

  it('bounds Retry-After parsing and distinguishes timeout vs network fetch errors', () => {
    assert.equal(parseRetryAfterMs('12'), 12_000);
    assert.equal(parseRetryAfterMs('999999'), 300_000);

    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    assert.equal(classifyFetchError(abortErr, 10).errorCategory, 'timeout');
    assert.equal(classifyFetchError(abortErr, 10).retryable, true);

    const netErr = new TypeError('Failed to fetch');
    assert.equal(classifyFetchError(netErr, 10).errorCategory, 'network');
    assert.equal(classifyFetchError(netErr, 10).retryable, true);
  });

  it('treats 200 idempotent replay as success, 409 conflict as non-retryable rejection, and 401/429 as structured outbox errors', async () => {
    const config: BackendConnectionConfig = {
      mode: 'hybrid',
      apiBaseUrl: 'https://api.example.com',
      autoSyncOnReconnect: true,
    };
    const sampleOp: SyncOutboxOperation = {
      opId: 'op-1',
      idempotencyKey: 'sale_test_1',
      entityType: 'sale',
      action: 'create',
      summary: 'Test Sale',
      payload: { total: 1000 },
      createdAt: '2026-11-24T10:00:00',
      status: 'pending',
      retryCount: 0,
    };

    const originalFetch = globalThis.fetch;
    try {
      // 200 OK with _idempotentReplay = true -> safe idempotent replay success
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ _idempotentReplay: true, sale: { id: 'sal-1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })) as typeof fetch;
      const res200 = await pushOutboxOperation(config, sampleOp);
      assert.equal(res200.success, true);
      assert.equal(res200.httpStatus, 200);

      // 409 Conflict = real duplicate or payload mismatch -> non-retryable validation error
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'Duplicate IMEI already exists' }), {
          status: 409,
          headers: { 'content-type': 'application/json' },
        })) as typeof fetch;
      const res409 = await pushOutboxOperation(config, sampleOp);
      assert.equal(res409.success, false);
      assert.equal(res409.httpStatus, 409);
      assert.equal(res409.errorCategory, 'validation');
      assert.equal(res409.retryable, false);

      // 401 Unauthorized -> non-retryable auth error
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ message: 'Token expired' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        })) as typeof fetch;
      const res401 = await pushOutboxOperation(config, sampleOp);
      assert.equal(res401.success, false);
      assert.equal(res401.httpStatus, 401);
      assert.equal(res401.errorCategory, 'auth');
      assert.equal(res401.retryable, false);

      // 429 Too Many Requests -> retryable rate_limit with Retry-After
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ error: 'Slow down' }), {
          status: 429,
          headers: { 'content-type': 'application/json', 'retry-after': '20' },
        })) as typeof fetch;
      const res429 = await pushOutboxOperation(config, sampleOp);
      assert.equal(res429.success, false);
      assert.equal(res429.httpStatus, 429);
      assert.equal(res429.errorCategory, 'rate_limit');
      assert.equal(res429.retryable, true);
      assert.equal(res429.retryAfterMs, 20_000);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('stressData & financialEngine — 1,000+ records integrity & double-entry ledger parity', () => {
  it('generates 1,000+ stress records with Urdu names, multi-crore invoices, and zero integrity errors', () => {
    const dataset = generateStressTestDataset(new Date('2026-11-24T12:00:00Z'));

    assert.ok(dataset.summary.totalRecords >= 1000, `Expected >= 1000 records, got ${dataset.summary.totalRecords}`);
    assert.equal(dataset.dealers.length, 120);
    assert.equal(dataset.products.length, 256);
    assert.equal(dataset.mobileUnits.length, 360);
    assert.equal(dataset.sales.length, 450);
    assert.equal(dataset.payments.length, 120);
    assert.equal(dataset.dealerLoans.length, 80);

    // Ensure extreme edge-case dealers exist (long >120 chars, single char, Urdu)
    assert.ok(dataset.dealers.some((d) => d.businessName.length > 120));
    assert.ok(dataset.dealers.some((d) => d.businessName === 'A'));
    assert.ok(dataset.dealers.some((d) => /[\u0600-\u06FF]/.test(d.businessName)));

    // Ensure multi-crore invoices exist
    assert.ok(dataset.sales.some((s) => s.total >= 40_000_000));

    // Verify full financial & inventory reconciliation passes with 0 errors and 0 issues
    const report = verifyFinancialIntegrity({
      dealers: dataset.dealers,
      sales: dataset.sales,
      loans: dataset.dealerLoans,
      payments: dataset.payments,
      products: dataset.products,
      inventoryLocations: dataset.inventoryLocations,
      mobileUnits: dataset.mobileUnits,
    });

    assert.equal(report.isHealthy, true);
    assert.equal(report.issues.length, 0);
  });

  it('reconciles reversed sales and multi-crore balances to exact integer PKR', () => {
    const dataset = generateStressTestDataset(new Date('2026-11-24T12:00:00Z'));
    // Pick dealer with multi-crore invoice (sale-st-1 belongs to dealers[2] -> dlr-st-1)
    const megaDealerId = dataset.sales[0].dealerId;
    const ledger = computeDealerLedger(
      dataset.sales,
      dataset.dealerLoans,
      dataset.payments,
      megaDealerId
    );
    const derivedRaw = computeDealerRawNetBalance(
      dataset.sales,
      dataset.dealerLoans,
      dataset.payments,
      megaDealerId
    );
    const displayBal = computeDealerBalance(
      dataset.sales,
      dataset.dealerLoans,
      dataset.payments,
      megaDealerId
    );

    assert.ok(ledger.length > 0);
    assert.equal(ledger[ledger.length - 1].runningBalance, derivedRaw);
    assert.equal(displayBal, Math.max(0, derivedRaw));
  });
});

describe('DateRangeFilter — all presets & custom range bounds', () => {
  const refNow = new Date(2026, 10, 24, 15, 30, 0); // Tue, 2026-11-24 local time

  it('computes accurate local bounds for Today, Yesterday, This Week, Last 7/30 Days, This Month, and All Year', () => {
    assert.deepEqual(getPresetBounds('today', refNow), { startDate: '2026-11-24', endDate: '2026-11-24' });
    assert.deepEqual(getPresetBounds('yesterday', refNow), { startDate: '2026-11-23', endDate: '2026-11-23' });
    assert.deepEqual(getPresetBounds('this_week', refNow), { startDate: '2026-11-23', endDate: '2026-11-29' });
    assert.deepEqual(getPresetBounds('last_7_days', refNow), { startDate: '2026-11-18', endDate: '2026-11-24' });
    assert.deepEqual(getPresetBounds('last_30_days', refNow), { startDate: '2026-10-26', endDate: '2026-11-24' });
    assert.deepEqual(getPresetBounds('this_month', refNow), { startDate: '2026-11-01', endDate: '2026-11-30' });
    assert.deepEqual(getPresetBounds('this_year', refNow), { startDate: '2026-01-01', endDate: '2026-12-31' });
  });

  it('matches dates accurately across presets and normalizes reversed custom ranges', () => {
    assert.equal(isDateInRange('2026-11-23 14:00', { preset: 'yesterday' }, refNow), true);
    assert.equal(isDateInRange('2026-11-24 09:00', { preset: 'yesterday' }, refNow), false);
    assert.equal(isDateInRange('2026-11-18 08:00', { preset: 'last_7_days' }, refNow), true);
    assert.equal(isDateInRange('2026-11-17 23:59', { preset: 'last_7_days' }, refNow), false);
    assert.equal(isDateInRange('2026-02-15 10:00', { preset: 'this_year' }, refNow), true);
    assert.equal(isDateInRange('2025-12-31 23:59', { preset: 'this_year' }, refNow), false);
    // Reversed custom start > end still matches inclusively
    assert.equal(
      isDateInRange('2026-11-10', { preset: 'custom', startDate: '2026-11-20', endDate: '2026-11-05' }, refNow),
      true
    );
    assert.equal(getRangeDisplayLabel({ preset: 'this_year' }), 'All Year');
    assert.equal(getRangeDisplayLabel({ preset: 'last_7_days' }), 'Last 7 Days');
    assert.equal(getRangeDisplayLabel({ preset: 'last_30_days' }), 'Last 30 Days');
    assert.equal(getRangeDisplayLabel({ preset: 'yesterday' }), 'Yesterday');
  });
});

describe('POS Baqi / Credit tender resolution & full-credit ledger behavior', () => {
  it('preserves full Baqi credit bills and blocks F10 instant-cash override', () => {
    const mode = resolvePosCheckoutMode({
      paymentMethod: 'Credit',
      initialCashPaid: 0,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(mode.isCreditMode, true);
    assert.equal(mode.preserveTenderOnF10, true);
    assert.equal(mode.appliedCash, 0);
    assert.equal(mode.balanceDue, 9500);
    assert.equal(mode.effectivePaymentMethod, 'Credit');
    assert.equal(mode.saleStatus, 'outstanding');

    const totals = computeAuthoritativeSaleTotals(
      [{ quantity: 1, unitPrice: 9500, mobileUnitIds: ['mu-burak-1'] }],
      0,
      mode.appliedCash
    );
    assert.equal(totals.total, 9500);
    assert.equal(totals.amountPaid, 0);
    assert.equal(totals.outstandingAmount, 9500);
    assert.equal(totals.status, 'outstanding');

    const creditSale = {
      id: 'sal-burak-1',
      invoiceNumber: 'INV-10001',
      dealerId: 'dlr-burak',
      dealerName: 'Burak Comm',
      employeeId: 'emp-1',
      employeeName: 'Fahad Farooq',
      createdAt: '2026-12-02 00:10',
      items: [
        {
          id: 'sli-1',
          productId: 'prod-1',
          productName: 'Nokia 106 / Android',
          sku: 'MOB-001',
          shelfId: 'shelf-a1',
          shelfNumber: 'Shelf A1',
          quantity: 1,
          unitCount: 1,
          unitPrice: 9500,
          discount: 0,
          lineTotal: 9500,
          mobileUnitIds: ['mu-burak-1'],
        },
      ],
      subtotal: totals.subtotal,
      discount: totals.discount,
      total: totals.total,
      amountPaid: totals.amountPaid,
      outstandingAmount: totals.outstandingAmount,
      paymentMethod: mode.effectivePaymentMethod,
      status: totals.status,
    };

    // Only amountPaid > 0 generates an INV-DEPOSIT payment row
    const payments: Payment[] =
      totals.amountPaid > 0
        ? [
            {
              id: 'pay-5001',
              paymentNumber: 'PAY-5001',
              dealerId: 'dlr-burak',
              dealerName: 'Burak Comm',
              amount: totals.amountPaid,
              paymentMethod: 'Cash',
              referenceNumber: 'INV-DEPOSIT-INV-10001',
              receivedById: 'emp-1',
              receivedByName: 'Fahad Farooq',
              receivedAt: '2026-12-02 00:10',
              notes: 'Upfront payment for INV-10001',
              allocations: [],
            },
          ]
        : [];
    assert.equal(computeDealerBalance([creditSale], [], payments, 'dlr-burak'), 9500);
    const ledger = computeDealerLedger([creditSale], [], payments, 'dlr-burak');
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].type, 'sale');
    assert.equal(ledger[0].debit, 9500);
    assert.equal(ledger[0].credit, 0);
    assert.equal(ledger[0].runningBalance, 9500);
  });

  it('handles partial advance Baqi, non-cash modes, and fast Cash F10 appropriately', () => {
    const partial = resolvePosCheckoutMode({
      paymentMethod: 'Credit',
      initialCashPaid: 2000,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(partial.isCreditMode, true);
    assert.equal(partial.preserveTenderOnF10, true);
    assert.equal(partial.appliedCash, 2000);
    assert.equal(partial.balanceDue, 7500);
    assert.equal(partial.saleStatus, 'partial');

    const partialCashLabel = resolvePosCheckoutMode({
      paymentMethod: 'Cash',
      initialCashPaid: 2000,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(partialCashLabel.isPartialCashSale, true);
    assert.equal(partialCashLabel.preserveTenderOnF10, true);

    const easypaisa = resolvePosCheckoutMode({
      paymentMethod: 'Easypaisa',
      initialCashPaid: 9500,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(easypaisa.isNonCashPaidSale, true);
    assert.equal(easypaisa.preserveTenderOnF10, true);
    assert.equal(easypaisa.effectivePaymentMethod, 'Easypaisa');

    const untouchedCash = resolvePosCheckoutMode({
      paymentMethod: 'Cash',
      initialCashPaid: 0,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(untouchedCash.preserveTenderOnF10, false);

    const creditFullyPaid = resolvePosCheckoutMode({
      paymentMethod: 'Credit',
      initialCashPaid: 9500,
      finalTotal: 9500,
      creditEnabled: true,
    });
    assert.equal(creditFullyPaid.effectivePaymentMethod, 'Cash');
    assert.equal(creditFullyPaid.saleStatus, 'paid');
  });
});
