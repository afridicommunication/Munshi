import type { MobileUnitSpecSnapshot, ProductPackagingUnit } from './inventory.ts';

export type CashOutflowSource = 'drawer' | 'external';
export type ClosedShiftPostingMode = 'reopen_today' | 'next_business_day';
export type SingleTenderMode = 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash' | 'Cheque';

export interface PaymentBreakdownPart {
  paymentMethod: SingleTenderMode;
  amount: number;
  referenceNumber?: string;
}

export interface DealerLoan {
  id: string;
  loanNumber: string;
  dealerId: string;
  dealerName: string;
  amount: number;
  paymentMethod: SingleTenderMode;
  referenceNumber: string;
  dueDate?: string;
  notes: string;
  givenById: string;
  givenByName: string;
  givenAt: string;
  idempotencyKey: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  shelfId: string;
  shelfNumber: string;
  quantity: number;
  unit?: ProductPackagingUnit;
  unitCount?: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
  mobileUnitIds?: string[];
  imeis?: MobileUnitSpecSnapshot[];
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  dealerId: string;
  dealerName: string;
  customerName?: string;
  customerPhone?: string;
  employeeId: string;
  employeeName: string;
  createdAt: string;
  items: SaleItem[];
  subtotal: number;
  discount: number;
  total: number;
  amountPaid: number;
  outstandingAmount: number;
  paymentMethod: SingleTenderMode | 'Split' | 'Credit';
  paymentBreakdown?: PaymentBreakdownPart[];
  status: 'paid' | 'partial' | 'outstanding';
  notes?: string;
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}

export interface OfflineQueuedSale {
  queueId: string;
  queuedAt: string;
  saleData: Omit<Sale, 'id' | 'invoiceNumber' | 'employeeId' | 'employeeName' | 'createdAt'>;
  temporaryInvoiceNumber: string;
}

export interface PaymentAllocation {
  saleId: string;
  invoiceNumber: string;
  amount: number;
}

export interface Payment {
  id: string;
  paymentNumber: string;
  dealerId: string;
  dealerName: string;
  amount: number;
  paymentMethod: SingleTenderMode | 'Split' | 'Other';
  paymentBreakdown?: PaymentBreakdownPart[];
  referenceNumber: string;
  receivedById: string;
  receivedByName: string;
  receivedAt: string;
  notes: string;
  allocations: PaymentAllocation[];
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}
