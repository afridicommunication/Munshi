import type { CashOutflowSource, PaymentBreakdownPart, SingleTenderMode } from './sales.ts';

export interface SupplierPurchase {
  id: string;
  purchaseNumber: string;
  dealerId: string;
  dealerName: string;
  totalAmount: number;
  amountPaid: number;
  balanceOwed: number;
  status: 'paid' | 'partial' | 'unpaid';
  paymentMethod: SingleTenderMode | 'Split' | 'Credit';
  paymentBreakdown?: PaymentBreakdownPart[];
  cashSource?: CashOutflowSource;
  referenceNumber?: string;
  lotNumber?: string;
  itemsSummary?: string;
  notes?: string;
  recordedById: string;
  recordedByName: string;
  purchasedAt: string;
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}

export interface SupplierPaymentAllocation {
  purchaseId: string;
  purchaseNumber: string;
  amount: number;
}

export interface SupplierPayment {
  id: string;
  paymentNumber: string;
  dealerId: string;
  dealerName: string;
  amount: number;
  paymentMethod: SingleTenderMode | 'Split' | 'Other';
  paymentBreakdown?: PaymentBreakdownPart[];
  cashSource?: CashOutflowSource;
  referenceNumber: string;
  paidById: string;
  paidByName: string;
  paidAt: string;
  notes: string;
  purchaseId?: string;
  allocations: SupplierPaymentAllocation[];
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}
