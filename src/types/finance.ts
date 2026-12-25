import type { SingleTenderMode } from './sales.ts';

export type ExpenseCategory =
  | 'Utility Bills'
  | 'Wi-Fi & Internet'
  | 'Food & Tea'
  | 'Shop Rent'
  | 'Salaries & Wages'
  | 'Courier & Rider'
  | 'Repair & Maintenance'
  | 'Other';

export interface Expense {
  id: string;
  expenseNumber: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  paymentMethod: SingleTenderMode;
  expenseDate: string;
  recordedAt: string;
  recordedById: string;
  recordedByName: string;
  referenceNumber?: string;
  notes?: string;
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}

export type OwnerCapitalEntryType = 'withdrawal' | 'deposit';

export interface OwnerCapitalEntry {
  id: string;
  entryNumber: string;
  entryType: OwnerCapitalEntryType;
  amount: number;
  paymentMethod: SingleTenderMode;
  entryDate: string;
  recordedAt: string;
  recordedById: string;
  recordedByName: string;
  notes?: string;
  idempotencyKey?: string;
  syncStatus?: 'local' | 'pending_sync' | 'synced';
  isReversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reversalReason?: string;
}

export interface DailyRegister {
  id: string;
  businessDate: string;
  status: 'open' | 'closed';
  openingCash: number;
  openedById: string;
  openedByName: string;
  openedAt: string;
  openingNotes: string;
  cashSalesTotal: number;
  cashPaymentsReceived: number;
  cashLoansGiven: number;
  cashSupplierPayments?: number;
  cashExpenses: number;
  ownerCashAdded?: number;
  ownerDrawingsCash?: number;
  expectedClosingCash: number;
  actualClosingCash?: number | null;
  variance?: number | null;
  closedById?: string | null;
  closedByName?: string | null;
  closedAt?: string | null;
  closingNotes?: string | null;
}

export interface FinancialIntegrityIssue {
  code: string;
  severity: 'error' | 'warning';
  message: string;
  entityId?: string;
}

export interface FinancialIntegrityReport {
  checkedAt: string;
  isHealthy: boolean;
  dealersChecked: number;
  salesChecked: number;
  loansChecked: number;
  paymentsChecked: number;
  mobileUnitsChecked: number;
  issues: FinancialIntegrityIssue[];
}
