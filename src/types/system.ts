import type { UserRole } from './auth.ts';

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  actionVerb: 'Created' | 'Updated' | 'Adjusted' | 'Moved' | 'Reversed' | 'Deleted' | 'Logged In' | 'Approved';
  entityType:
    | 'Sale'
    | 'Payment'
    | 'Loan'
    | 'SupplierPurchase'
    | 'SupplierPayment'
    | 'Product'
    | 'MobileUnit'
    | 'Dealer'
    | 'Inventory'
    | 'Employee'
    | 'Settings'
    | 'Category'
    | 'Brand'
    | 'Shelf'
    | 'DailyRegister'
    | 'Expense'
    | 'OwnerCapital';
  entityId: string;
  summary: string;
  beforeState?: string;
  afterState?: string;
}

export interface AppNotification {
  id: string;
  type: 'low_stock' | 'credit_limit' | 'large_balance' | 'stock_adjustment' | 'system';
  title: string;
  message: string;
  linkUrl: string;
  timestamp: string;
  read: boolean;
  severity: 'info' | 'warning' | 'danger';
}

export interface BusinessSettings {
  businessName: string;
  logoUrl?: string;
  address: string;
  phone: string;
  email: string;
  currency: string;
  invoiceFooterText: string;
  termsConditions: string;
  tagline?: string;
  ntn?: string;
  taxNumber?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
  undoAuditId?: string;
}
