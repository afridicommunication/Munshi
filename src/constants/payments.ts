import type { SingleTenderMode, SupplierPayment, SupplierPurchase } from '../types/index.ts';

export const SINGLE_TENDER_MODES: SingleTenderMode[] = [
  'Cash',
  'Bank Transfer',
  'Easypaisa',
  'JazzCash',
  'Cheque',
];

export const SUPPLIER_PURCHASE_PAYMENT_OPTIONS: Array<{
  value: SupplierPurchase['paymentMethod'];
  label: string;
}> = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Split', label: 'Split (Cash + Online)' },
  { value: 'Credit', label: 'Credit (Pay Later)' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'JazzCash', label: 'JazzCash' },
  { value: 'Easypaisa', label: 'Easypaisa' },
  { value: 'Cheque', label: 'Cheque' },
];

export const SUPPLIER_PAYMENT_METHOD_OPTIONS: Array<{
  value: SupplierPayment['paymentMethod'];
  label: string;
}> = [
  { value: 'Cash', label: 'Cash' },
  { value: 'Split', label: 'Split (Cash + Online)' },
  { value: 'Bank Transfer', label: 'Bank Transfer' },
  { value: 'JazzCash', label: 'JazzCash' },
  { value: 'Easypaisa', label: 'Easypaisa' },
  { value: 'Cheque', label: 'Cheque' },
  { value: 'Other', label: 'Other' },
];

export const PAYMENT_METHOD_FILTER_OPTIONS = [
  { label: 'All Methods', value: 'all' },
  { label: 'Cash', value: 'Cash' },
  { label: 'Split (Cash + Online)', value: 'Split' },
  { label: 'Bank Transfer', value: 'Bank Transfer' },
  { label: 'JazzCash', value: 'JazzCash' },
  { label: 'Easypaisa', value: 'Easypaisa' },
  { label: 'Cheque', value: 'Cheque' },
];

export const SALE_PAYMENT_METHOD_FILTER_OPTIONS = [
  { label: 'All Modes', value: 'all' },
  { label: 'Cash', value: 'Cash' },
  { label: 'Split (Cash + Online)', value: 'Split' },
  { label: 'Bank Transfer', value: 'Bank Transfer' },
  { label: 'Easypaisa', value: 'Easypaisa' },
  { label: 'JazzCash', value: 'JazzCash' },
  { label: 'Cheque', value: 'Cheque' },
  { label: 'Baqi / Credit', value: 'Credit' },
];
