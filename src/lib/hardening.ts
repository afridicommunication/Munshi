/**
 * Production hardening utilities:
 * - Urdu / Arabic digit & character normalization for LTR mixed-script search
 * - Safe integer PKR money, quantity & discount clamping (blocks IMEI dumps & NaN/Infinity)
 * - Dynamic exact-number sizing for multi-crore PKR figures
 */

export const MAX_SAFE_PKR = 999_999_999; // ~1 Billion PKR per line/entry
export const MAX_SAFE_QTY = 99_999;

const URDU_ARABIC_DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

/**
 * Converts Urdu (۰-۹) and Eastern Arabic (٠-٩) digits to standard ASCII 0-9.
 * Leaves all other characters (including ZWNJ) untouched.
 */
export function normalizeDigits(input: string): string {
  if (!input) return '';
  return input.replace(/[۰-۹٠-٩]/g, (ch) => URDU_ARABIC_DIGIT_MAP[ch] ?? ch);
}

/**
 * Normalizes mixed English/Urdu/Arabic strings for resilient search matching:
 * - Converts Urdu & Arabic numerals to ASCII 0-9 (so IMEIs & phone numbers match)
 * - Folds Arabic/Urdu Yeh (ي/ى/ئ/ے -> ی), Kaf (ك -> ک), Alef variants (أ/إ/آ -> ا), Heh/Teh Marbuta (ة/ۀ -> ہ)
 * - Strips Arabic/Urdu diacritics (tashkeel), tatweel, and zero-width joiners ONLY for search matching
 *   (stored display values always keep original characters & ZWNJ intact)
 */
export function normalizeSearchText(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return '';
  return normalizeDigits(String(input))
    .normalize('NFKC')
    .replace(/[\u064B-\u065F\u0670\u0640\u200C\u200D]/g, '')
    .replace(/[يیىئ]/g, 'ی')
    .replace(/[كک]/g, 'ک')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ةۀه]/g, 'ہ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if the normalized query matches any of the provided fields.
 * Supports multi-token queries (every space-separated token must match at least one field).
 */
export function matchesSearch(
  query: string,
  ...fields: Array<string | number | null | undefined>
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const haystack = fields
    .filter((f) => f !== null && f !== undefined && f !== '')
    .map((f) => normalizeSearchText(f))
    .join(' ');

  if (!haystack) return false;
  if (haystack.includes(normalizedQuery)) return true;

  // Support multi-word queries like "iphone 13 لاہور" across different fields
  const tokens = normalizedQuery.split(' ').filter(Boolean);
  if (tokens.length <= 1) return false;
  return tokens.every((t) => haystack.includes(t));
}

/**
 * Sanitizes a user-typed money value into a safe non-negative integer PKR amount.
 * Rejects NaN, Infinity, negative numbers, scientific notation, and accidental 15-digit IMEI dumps.
 */
export function sanitizeMoneyInput(raw: string | number, max: number = MAX_SAFE_PKR): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return Math.min(max, Math.round(raw));
  }

  const normalized = normalizeDigits(String(raw || '')).trim();
  if (!normalized) return 0;

  // Strip commas/spaces, reject scientific notation letters
  const cleaned = normalized.replace(/[\s,]/g, '');
  if (/[eE]/.test(cleaned)) return 0;

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(max, Math.round(parsed));
}

/**
 * Sanitizes a quantity count into a safe bounded integer.
 */
export function sanitizeQuantityInput(
  raw: string | number,
  min: number = 1,
  max: number = MAX_SAFE_QTY
): number {
  const normalized = normalizeDigits(String(raw ?? '')).trim();
  if (!normalized || /[eE]/.test(normalized)) return min;
  const parsed = parseInt(normalized, 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}

/**
 * Ensures discount is always an integer in [0, subtotal].
 */
export function clampDiscount(discount: number, subtotal: number): number {
  const safeSub = Number.isFinite(subtotal) && subtotal > 0 ? Math.round(subtotal) : 0;
  const safeDisc = sanitizeMoneyInput(discount, safeSub);
  return Math.min(safeSub, Math.max(0, safeDisc));
}

/**
 * Blocks invalid keys (scientific notation 'e'/'E', signs '+'/'-') in positive numeric inputs.
 */
export function blockInvalidNumericKeys(e: { key: string; preventDefault: () => void }): void {
  if (e.key === 'e' || e.key === 'E' || e.key === '+' || e.key === '-') {
    e.preventDefault();
  }
}

/**
 * Computes responsive font-size classes for exact PKR StatCard values
 * so full multi-crore / billion PKR numbers stay readable without clipping or K/M/B abbreviations.
 */
export function getExactMetricSizeClass(formattedValue: string): string {
  const len = formattedValue.length;
  if (len >= 17) return 'text-xs sm:text-sm xl:text-base';
  if (len >= 15) return 'text-sm sm:text-base xl:text-lg';
  if (len >= 12) return 'text-base sm:text-lg xl:text-xl';
  return 'text-lg sm:text-xl xl:text-2xl';
}

/**
 * Safely trims user-entered text without stripping ZWNJ (needed for Urdu typography).
 */
export function sanitizeDisplayText(raw: string | null | undefined, maxLen = 240): string {
  if (!raw) return '';
  return String(raw).trim().slice(0, maxLen);
}

/**
 * Normalizes phone numbers into a canonical digit key so duplicate detection catches
 * formatting and script variants: e.g. "+92 300-1234567", "00923001234567", "03001234567",
 * and "۰۳۰۰-۱۲۳۴۵۶۷" all normalize to "03001234567".
 */
export function normalizePhoneKey(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = normalizeDigits(String(raw)).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00923') && digits.length === 14) {
    return `0${digits.slice(4)}`;
  }
  if (digits.startsWith('923') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith('3') && digits.length === 10) {
    return `0${digits}`;
  }
  return digits;
}

/**
 * Formats Pakistani 13-digit CNIC into standard XXXXX-XXXXXXX-X format.
 * Converts Eastern Arabic/Urdu numerals to ASCII and strips extra symbols.
 */
export function formatCnic(raw: string | null | undefined): string {
  if (!raw) return '';
  const digits = normalizeDigits(String(raw)).replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12, 13)}`;
}

/**
 * Validates whether a raw string is a valid 13-digit Pakistani CNIC.
 */
export function isValidCnic(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const digits = normalizeDigits(String(raw)).replace(/\D/g, '');
  return digits.length === 13;
}

/**
 * Normalizes a SKU for strict case-insensitive uniqueness checks.
 */
export function normalizeSkuKey(raw: string | null | undefined): string {
  if (!raw) return '';
  return normalizeDigits(String(raw)).trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Normalizes a barcode string for strict case-insensitive uniqueness checks.
 */
export function normalizeBarcodeKey(raw: string | null | undefined): string {
  if (!raw) return '';
  return normalizeDigits(String(raw)).trim().toLowerCase();
}

/**
 * Normalizes IMEI strings (including Urdu/Arabic digits) into pure ASCII digits.
 */
export function normalizeImeiDigits(raw: string | null | undefined): string {
  if (!raw) return '';
  return normalizeDigits(String(raw)).replace(/\D/g, '');
}

/**
 * Validates that a normalized IMEI digit string has standard 14-16 digit length.
 */
export function isValidImeiDigits(cleanImei: string): boolean {
  return /^\d{14,16}$/.test(cleanImei);
}

export interface AuthoritativeSaleLineInput {
  quantity: number;
  unitCount?: number;
  unitPrice: number;
  discount?: number;
  mobileUnitIds?: string[];
}

export interface AuthoritativeSaleLineResult {
  billingCount: number;
  stockQuantity: number;
  unitPrice: number;
  lineGross: number;
  discount: number;
  lineTotal: number;
}

export interface AuthoritativeSaleTotals {
  lines: AuthoritativeSaleLineResult[];
  subtotal: number;
  discount: number;
  total: number;
  cashTendered: number;
  amountPaid: number;
  changeDue: number;
  outstandingAmount: number;
  status: 'paid' | 'partial' | 'outstanding';
}

/**
 * Authoritative integer-PKR sale calculator shared by POS UI and Express API.
 * - Recomputes each line total from unitPrice * billingCount - clampedLineDiscount
 * - Enforces serialized IMEI lines to bill by exact IMEI count
 * - Clamps applied payment to invoice total and returns changeDue for over-tendered cash
 */
export function computeAuthoritativeSaleTotals(
  items: AuthoritativeSaleLineInput[],
  invoiceDiscountRaw: number,
  cashTenderedRaw: number
): AuthoritativeSaleTotals {
  const lines: AuthoritativeSaleLineResult[] = items.map((item) => {
    const isSerialized = Array.isArray(item.mobileUnitIds) && item.mobileUnitIds.length > 0;
    const stockQuantity = isSerialized
      ? item.mobileUnitIds!.length
      : Math.max(1, Math.round(Number(item.quantity) || 1));
    const billingCount = isSerialized
      ? item.mobileUnitIds!.length
      : Math.max(1, Math.round(Number(item.unitCount ?? item.quantity) || 1));
    const unitPrice = sanitizeMoneyInput(item.unitPrice);
    const lineGross = Math.min(MAX_SAFE_PKR * 10, Math.round(unitPrice * billingCount));
    const discount = clampDiscount(item.discount ?? 0, lineGross);
    const lineTotal = Math.max(0, lineGross - discount);
    return {
      billingCount,
      stockQuantity,
      unitPrice,
      lineGross,
      discount,
      lineTotal,
    };
  });

  const subtotal = Math.round(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const discount = clampDiscount(invoiceDiscountRaw, subtotal);
  const total = Math.max(0, subtotal - discount);
  const cashTendered = sanitizeMoneyInput(cashTenderedRaw, MAX_SAFE_PKR * 10);
  const amountPaid = Math.min(total, cashTendered);
  const changeDue = Math.max(0, cashTendered - total);
  const outstandingAmount = Math.max(0, total - amountPaid);
  const status: 'paid' | 'partial' | 'outstanding' =
    outstandingAmount === 0 ? 'paid' : amountPaid > 0 ? 'partial' : 'outstanding';

  return {
    lines,
    subtotal,
    discount,
    total,
    cashTendered,
    amountPaid,
    changeDue,
    outstandingAmount,
    status,
  };
}

export type PosPaymentMethod =
  | 'Cash'
  | 'Bank Transfer'
  | 'Easypaisa'
  | 'JazzCash'
  | 'Cheque'
  | 'Split'
  | 'Credit';

export interface PosCheckoutMode {
  isCreditMode: boolean;
  isPartialCashSale: boolean;
  isNonCashPaidSale: boolean;
  preserveTenderOnF10: boolean;
  appliedCash: number;
  balanceDue: number;
  effectivePaymentMethod: PosPaymentMethod;
  saleStatus: 'paid' | 'partial' | 'outstanding';
}

/**
 * Resolves POS payment mode and Baqi / Credit execution behavior consistently across
 * tender actions, keyboard shortcuts (F10), and invoice submission.
 */
export function resolvePosCheckoutMode(params: {
  paymentMethod: PosPaymentMethod;
  initialCashPaid: number;
  finalTotal: number;
  creditEnabled: boolean;
}): PosCheckoutMode {
  const finalTotal = Math.max(0, Math.round(params.finalTotal || 0));
  const safeCash = sanitizeMoneyInput(params.initialCashPaid);
  const appliedCash = Math.min(finalTotal, safeCash);
  const balanceDue = Math.max(0, finalTotal - appliedCash);
  const isCreditMode = params.creditEnabled && params.paymentMethod === 'Credit';
  const isPartialCashSale =
    params.creditEnabled && !isCreditMode && safeCash > 0 && balanceDue > 0;
  const isNonCashPaidSale =
    params.paymentMethod !== 'Cash' && params.paymentMethod !== 'Credit' && safeCash > 0;
  const preserveTenderOnF10 =
    isCreditMode || isPartialCashSale || isNonCashPaidSale || params.paymentMethod === 'Split';

  const effectivePaymentMethod: PosPaymentMethod =
    appliedCash >= finalTotal && finalTotal > 0 && params.paymentMethod === 'Credit'
      ? 'Cash'
      : !params.creditEnabled && params.paymentMethod === 'Credit'
      ? 'Cash'
      : params.paymentMethod;

  const saleStatus: 'paid' | 'partial' | 'outstanding' =
    appliedCash >= finalTotal ? 'paid' : appliedCash > 0 ? 'partial' : 'outstanding';

  return {
    isCreditMode,
    isPartialCashSale,
    isNonCashPaidSale,
    preserveTenderOnF10,
    appliedCash,
    balanceDue,
    effectivePaymentMethod,
    saleStatus,
  };
}

/**
 * Returns the first serialized IMEI phone line in cart that has no selling rate entered yet.
 */
export function findUnpricedMobileCartItem<
  T extends { productName: string; unitPrice: number; mobileUnitIds?: string[] }
>(items: T[]): T | undefined {
  return items.find(
    (item) => (item.mobileUnitIds?.length || 0) > 0 && sanitizeMoneyInput(item.unitPrice) <= 0
  );
}

export interface ProductNumericInputsResult {
  purchaseCost: number;
  sellingPrice: number;
  cartonPackSize: number;
  dozenPrice: number;
  cartonPrice: number;
  minStockLevel: number;
  errors: Partial<Record<'purchaseCost' | 'sellingPrice' | 'minStockLevel', string>>;
}

/**
 * Parses and validates Add/Edit Product numeric fields cleanly:
 * - Preserves explicit `0` for `minStockLevel` (defaulting to `10` only when left blank)
 * - Rejects negative `purchaseCost`, `sellingPrice`, and negative/non-integer `minStockLevel`
 */
export function parseProductNumericInputs(params: {
  purchaseCostRaw: string;
  sellingPriceRaw: string;
  cartonPackSizeRaw: string;
  dozenPriceRaw: string;
  cartonPriceRaw: string;
  minStockLevelRaw: string;
  isPhoneCatalogProduct: boolean;
  skipPurchaseCost?: boolean;
  fallbackPurchaseCost?: number;
}): ProductNumericInputsResult {
  const errors: ProductNumericInputsResult['errors'] = {};

  let purchaseCost = Math.max(0, Number(params.fallbackPurchaseCost || 0));
  if (!params.skipPurchaseCost) {
    const trimmedCost = normalizeDigits(String(params.purchaseCostRaw || '')).trim();
    if (trimmedCost === '') {
      purchaseCost = 0;
    } else {
      const n = Number(trimmedCost);
      if (!Number.isFinite(n) || n < 0) {
        errors.purchaseCost = 'Purchase cost cannot be negative.';
      } else {
        purchaseCost = n;
      }
    }
  }

  const trimmedSell = normalizeDigits(String(params.sellingPriceRaw || '')).trim();
  let sellingPrice = 0;
  if (trimmedSell === '') {
    if (!params.isPhoneCatalogProduct) {
      errors.sellingPrice = 'Enter selling price (PKR).';
    }
  } else {
    const n = Number(trimmedSell);
    if (!Number.isFinite(n) || n < 0 || (!params.isPhoneCatalogProduct && n <= 0)) {
      errors.sellingPrice = params.isPhoneCatalogProduct
        ? 'Selling price cannot be negative.'
        : 'Enter selling price (PKR).';
    } else {
      sellingPrice = n;
    }
  }

  const rawPack = parseInt(normalizeDigits(String(params.cartonPackSizeRaw || '')).trim(), 10);
  const cartonPackSize = Number.isFinite(rawPack) && rawPack >= 1 ? rawPack : 50;

  const parsedDozen = Number(normalizeDigits(String(params.dozenPriceRaw || '')).trim());
  const dozenPrice =
    Number.isFinite(parsedDozen) && parsedDozen > 0 ? parsedDozen : sellingPrice * 12;

  const parsedCarton = Number(normalizeDigits(String(params.cartonPriceRaw || '')).trim());
  const cartonPrice =
    Number.isFinite(parsedCarton) && parsedCarton > 0
      ? parsedCarton
      : sellingPrice * cartonPackSize;

  const trimmedMin = normalizeDigits(String(params.minStockLevelRaw || '')).trim();
  let minStockLevel = 10;
  if (trimmedMin !== '') {
    const parsedMin = Number(trimmedMin);
    if (!Number.isFinite(parsedMin) || !Number.isInteger(parsedMin) || parsedMin < 0) {
      errors.minStockLevel = 'Low stock level must be 0 or a positive whole number.';
    } else {
      minStockLevel = parsedMin;
    }
  }

  return {
    purchaseCost,
    sellingPrice,
    cartonPackSize,
    dozenPrice,
    cartonPrice,
    minStockLevel,
    errors,
  };
}

/**
 * Shared client-side reversal/hard-delete authorization matching server `canReverseTransactions`:
 * - Owner: always allowed
 * - Manager: allowed unless `permissionOverrides.canDeleteOrReverse === false`
 * - Sales Worker: never allowed
 */
export function canUserReverseOrDeleteTransactions(
  user: { role?: string; permissionOverrides?: { canDeleteOrReverse?: boolean } | null } | null | undefined
): boolean {
  if (!user) return false;
  if (user.role === 'owner') return true;
  if (user.role === 'manager') {
    return user.permissionOverrides?.canDeleteOrReverse !== false;
  }
  return false;
}

