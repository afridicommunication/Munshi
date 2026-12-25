import type { PaymentBreakdownPart, SingleTenderMode } from '../../types/index.ts';
import { SINGLE_TENDER_MODES } from '../../constants/payments.ts';
import { roundPKR } from './money.ts';

export { SINGLE_TENDER_MODES };

const SINGLE_TENDER_SET = new Set<string>(SINGLE_TENDER_MODES);

/**
 * Drops zero/invalid rows and normalizes amounts & optional reference numbers.
 */
export function normalizePaymentBreakdown(
  parts?: Array<{ paymentMethod: string; amount: number; referenceNumber?: string }> | null
): PaymentBreakdownPart[] {
  if (!Array.isArray(parts) || parts.length === 0) return [];
  const cleaned: PaymentBreakdownPart[] = [];
  for (const part of parts) {
    if (!part || !SINGLE_TENDER_SET.has(part.paymentMethod)) continue;
    const amt = Math.max(0, roundPKR(Number(part.amount || 0)));
    if (amt <= 0) continue;
    const ref = typeof part.referenceNumber === 'string' ? part.referenceNumber.trim() : '';
    cleaned.push({
      paymentMethod: part.paymentMethod as SingleTenderMode,
      amount: amt,
      ...(ref ? { referenceNumber: ref } : {}),
    });
  }
  return cleaned;
}

export function sumPaymentBreakdown(parts?: PaymentBreakdownPart[] | null): number {
  return normalizePaymentBreakdown(parts).reduce((sum, p) => sum + p.amount, 0);
}

export function getCashPortionFromPayment(
  paymentMethod: string,
  amount: number,
  paymentBreakdown?: PaymentBreakdownPart[] | null
): number {
  const parts = normalizePaymentBreakdown(paymentBreakdown);
  if (parts.length > 0) {
    return roundPKR(
      parts
        .filter((p) => p.paymentMethod === 'Cash')
        .reduce((sum, p) => sum + roundPKR(p.amount), 0)
    );
  }
  if (paymentMethod === 'Cash') return Math.max(0, roundPKR(amount));
  return 0;
}

export function getNonCashPortionFromPayment(
  paymentMethod: string,
  amount: number,
  paymentBreakdown?: PaymentBreakdownPart[] | null
): number {
  const parts = normalizePaymentBreakdown(paymentBreakdown);
  if (parts.length > 0) {
    return roundPKR(
      parts
        .filter((p) => p.paymentMethod !== 'Cash')
        .reduce((sum, p) => sum + roundPKR(p.amount), 0)
    );
  }
  if (paymentMethod !== 'Cash' && paymentMethod !== 'Credit') {
    return Math.max(0, roundPKR(amount));
  }
  return 0;
}

/**
 * When POS tenders exceed the net bill (e.g., over-tendered cash change returned to customer),
 * deduct excess from Cash parts first so stored breakdown matches net applied revenue.
 */
export function adjustPaymentBreakdownToAppliedAmount(
  parts: PaymentBreakdownPart[] | null | undefined,
  appliedTotal: number
): PaymentBreakdownPart[] {
  const cleanApplied = Math.max(0, roundPKR(appliedTotal));
  if (cleanApplied <= 0) return [];
  const normalized = normalizePaymentBreakdown(parts).map((p) => ({ ...p }));
  let excess = Math.max(0, normalized.reduce((s, p) => s + p.amount, 0) - cleanApplied);
  if (excess <= 0) return normalized;

  for (let i = 0; i < normalized.length && excess > 0; i++) {
    if (normalized[i].paymentMethod !== 'Cash') continue;
    const deduct = Math.min(normalized[i].amount, excess);
    normalized[i].amount -= deduct;
    excess -= deduct;
  }
  for (let i = normalized.length - 1; i >= 0 && excess > 0; i--) {
    const deduct = Math.min(normalized[i].amount, excess);
    normalized[i].amount -= deduct;
    excess -= deduct;
  }
  return normalized.filter((p) => p.amount > 0);
}

/**
 * Collapses a 1-part split down to its single tender method and keeps 2+ parts as 'Split'.
 */
export function resolveEffectivePaymentSelection<TMethod extends string>(
  selectedMethod: TMethod,
  parts?: PaymentBreakdownPart[] | null,
  fallbackRef?: string
): {
  paymentMethod: TMethod;
  paymentBreakdown?: PaymentBreakdownPart[];
  referenceNumber: string;
} {
  const clean = normalizePaymentBreakdown(parts);
  const cleanFallbackRef = fallbackRef?.trim() || '';
  if (clean.length >= 2) {
    const joinedRefs = clean
      .map((p) => p.referenceNumber)
      .filter((r): r is string => Boolean(r && r.trim()))
      .join(', ');
    return {
      paymentMethod: 'Split' as TMethod,
      paymentBreakdown: clean,
      referenceNumber: joinedRefs || cleanFallbackRef,
    };
  }
  if (clean.length === 1) {
    return {
      paymentMethod: clean[0].paymentMethod as TMethod,
      paymentBreakdown: undefined,
      referenceNumber: clean[0].referenceNumber || cleanFallbackRef,
    };
  }
  return {
    paymentMethod: selectedMethod,
    paymentBreakdown: undefined,
    referenceNumber: cleanFallbackRef,
  };
}

export function formatPaymentBreakdownShort(
  paymentMethod: string,
  paymentBreakdown?: PaymentBreakdownPart[] | null
): string {
  const clean = normalizePaymentBreakdown(paymentBreakdown);
  if (clean.length >= 2) {
    const uniqueLabels: string[] = [];
    for (const part of clean) {
      if (!uniqueLabels.includes(part.paymentMethod)) {
        uniqueLabels.push(part.paymentMethod);
      }
    }
    return uniqueLabels.join(' + ');
  }
  if (clean.length === 1) return clean[0].paymentMethod;
  return paymentMethod;
}

export function formatPaymentBreakdownDetail(
  paymentMethod: string,
  paymentBreakdown?: PaymentBreakdownPart[] | null
): string {
  const clean = normalizePaymentBreakdown(paymentBreakdown);
  if (clean.length >= 2) {
    return clean
      .map(
        (p) =>
          `${p.paymentMethod}: Rs. ${roundPKR(p.amount).toLocaleString()}${
            p.referenceNumber ? ` (Ref: ${p.referenceNumber})` : ''
          }`
      )
      .join(' + ');
  }
  if (clean.length === 1) {
    return `${clean[0].paymentMethod}: Rs. ${roundPKR(clean[0].amount).toLocaleString()}${
      clean[0].referenceNumber ? ` (Ref: ${clean[0].referenceNumber})` : ''
    }`;
  }
  return paymentMethod;
}

export function formatPaymentMethodWithFallbackRef(
  paymentMethod: string,
  paymentBreakdown?: PaymentBreakdownPart[] | null,
  referenceNumber?: string
): string {
  const hasSplit = (paymentBreakdown?.length || 0) >= 2;
  const partHasRef = Boolean(paymentBreakdown?.some((b) => Boolean(b.referenceNumber)));
  const fallbackRef = referenceNumber && !(hasSplit && partHasRef) ? ` (Ref: ${referenceNumber})` : '';
  return hasSplit
    ? `${formatPaymentBreakdownDetail(paymentMethod, paymentBreakdown)}${fallbackRef}`
    : `${paymentMethod}${referenceNumber ? ` (Ref: ${referenceNumber})` : ''}`;
}

export function matchesPaymentMethodFilter(
  filter: string,
  paymentMethod: string,
  paymentBreakdown?: PaymentBreakdownPart[] | null
): boolean {
  if (!filter || filter === 'ALL') return true;
  const clean = normalizePaymentBreakdown(paymentBreakdown);
  if (filter === 'Split') {
    return paymentMethod === 'Split' || clean.length >= 2;
  }
  if (paymentMethod === filter) return true;
  return clean.some((p) => p.paymentMethod === filter);
}
