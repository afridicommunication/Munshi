import type {
  CashOutflowSource,
  ClosedShiftPostingMode,
  PaymentBreakdownPart,
  SupplierPurchase,
} from '../../types/index.ts';
import { roundPKR } from './money.ts';
import {
  getCashPortionFromPayment,
  normalizePaymentBreakdown,
  sumPaymentBreakdown,
} from './paymentMethods.ts';

export interface SupplierUpfrontPaymentEvaluation {
  paidNum: number;
  effectiveMethod: SupplierPurchase['paymentMethod'];
  splitParts: PaymentBreakdownPart[];
  cashPortion: number;
  affectsDrawerCash: boolean;
  validationError: string | null;
}

/**
 * Shared client validation & split resolution for upfront supplier payments across
 * RecordSupplierPurchaseDrawer, AddEditProductDrawer, ProductsPage, and MobileLotScanModal.
 */
export function evaluateSupplierUpfrontPayment(params: {
  totalAmount: number;
  paidInput: number | string;
  paymentMethod: SupplierPurchase['paymentMethod'];
  paymentBreakdown?: PaymentBreakdownPart[];
  cashSource: CashOutflowSource;
  hasClosedRegister: boolean;
  closedShiftMode?: ClosedShiftPostingMode | null;
  closedShiftMessage?: string;
}): SupplierUpfrontPaymentEvaluation {
  const cleanTotal = Math.max(0, roundPKR(Number(params.totalAmount) || 0));
  const paidNum = Math.min(cleanTotal, Math.max(0, roundPKR(Number(params.paidInput) || 0)));
  const effectiveMethod: SupplierPurchase['paymentMethod'] =
    paidNum > 0
      ? params.paymentMethod === 'Credit'
        ? 'Cash'
        : params.paymentMethod
      : 'Credit';
  const splitParts =
    effectiveMethod === 'Split' ? normalizePaymentBreakdown(params.paymentBreakdown) : [];

  if (paidNum > 0 && effectiveMethod === 'Split') {
    if (splitParts.length === 0) {
      return {
        paidNum,
        effectiveMethod,
        splitParts,
        cashPortion: 0,
        affectsDrawerCash: false,
        validationError: 'Enter Cash and/or Online amounts in Split Payment breakdown.',
      };
    }
    const splitSum = sumPaymentBreakdown(splitParts);
    if (splitSum !== paidNum) {
      return {
        paidNum,
        effectiveMethod,
        splitParts,
        cashPortion: getCashPortionFromPayment(effectiveMethod, paidNum, splitParts),
        affectsDrawerCash: false,
        validationError: `Split breakdown (Rs. ${splitSum.toLocaleString()}) must equal Paid Now (Rs. ${paidNum.toLocaleString()}).`,
      };
    }
  }

  const cashPortion =
    paidNum > 0
      ? getCashPortionFromPayment(
          effectiveMethod,
          paidNum,
          effectiveMethod === 'Split' ? splitParts : undefined
        )
      : 0;
  const affectsDrawerCash = cashPortion > 0 && params.cashSource === 'drawer';

  if (affectsDrawerCash && params.hasClosedRegister && !params.closedShiftMode) {
    return {
      paidNum,
      effectiveMethod,
      splitParts,
      cashPortion,
      affectsDrawerCash,
      validationError:
        params.closedShiftMessage ||
        'Today’s register is closed. Select Post to Next Day, Reopen Today, or switch Pay Now Cash From to Safe / Personal Cash.',
    };
  }

  return {
    paidNum,
    effectiveMethod,
    splitParts,
    cashPortion,
    affectsDrawerCash,
    validationError: null,
  };
}
