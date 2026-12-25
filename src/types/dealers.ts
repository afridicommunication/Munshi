export type DealerAccountType = 'customer' | 'supplier' | 'both';

export interface Dealer {
  id: string;
  businessName: string;
  accountType?: DealerAccountType;
  contactPerson: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  notes: string;
  creditLimit: number;
  status: 'active' | 'inactive';
  createdAt: string;
  isWalkIn?: boolean;
}

export interface CreditPolicySettings {
  defaultCreditLimit: number;
  creditExceededBehavior: 'block' | 'manager_approval' | 'owner_approval';
  allowNegativeInventory: boolean;
  largeOutstandingThreshold: number;
  allowExceedWithApproval?: boolean;
  requireManagerOverrideReason?: boolean;
  maxOverLimitPercentage?: number;
}

export interface LedgerEntry {
  id: string;
  dealerId: string;
  date: string;
  type: 'sale' | 'loan' | 'payment' | 'reversal' | 'adjustment' | 'supplier_purchase' | 'supplier_payment';
  referenceId: string;
  referenceNumber: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  performedBy: string;
  isReversed?: boolean;
}
