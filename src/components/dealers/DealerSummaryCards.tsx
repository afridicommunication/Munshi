import React from 'react';
import { StatCard } from '../ui/StatCard';
import { Dealer } from '../../types';

export type DealerDetailTabId = 'ledger' | 'payables' | 'invoices' | 'loans' | 'payments' | 'info';

interface DealerSummaryCardsProps {
  dealer: Dealer;
  isSupplierAccount: boolean;
  hasCustomerActivity: boolean;
  activeTab: DealerDetailTabId;
  onSelectTab: (tab: DealerDetailTabId) => void;
  onResetLedgerFilter: () => void;
  payableBalance: number;
  totalTakenFromShop: number;
  totalPaidToShop: number;
  activePurchaseBillsCount: number;
  activeSupplierPaymentsCount: number;
  balance: number;
  totalPurchases: number;
  totalLoans: number;
  activeLoansCount: number;
  totalPaid: number;
  canViewFinancials?: boolean;
  creditLedgerEnabled: boolean;
  salesHistoryEnabled: boolean;
  cashLoansEnabled: boolean;
  paymentsReceiptsEnabled: boolean;
}

export const DealerSummaryCards: React.FC<DealerSummaryCardsProps> = ({
  dealer,
  isSupplierAccount,
  hasCustomerActivity,
  activeTab,
  onSelectTab,
  onResetLedgerFilter,
  payableBalance,
  totalTakenFromShop,
  totalPaidToShop,
  activePurchaseBillsCount,
  activeSupplierPaymentsCount,
  balance,
  totalPurchases,
  totalLoans,
  activeLoansCount,
  totalPaid,
  canViewFinancials = true,
  creditLedgerEnabled,
  salesHistoryEnabled,
  cashLoansEnabled,
  paymentsReceiptsEnabled,
}) => {
  return (
    <>
      {canViewFinancials && isSupplierAccount && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#92400e]">
              Payable Account (Goods Taken from Shop)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <StatCard
              label="We Owe Balance"
              value={payableBalance}
              isCurrency
              tone={payableBalance > 0 ? 'warning' : 'success'}
              hint={payableBalance > 0 ? 'Remaining balance owed' : 'Account settled'}
              active={activeTab === 'payables'}
              onClick={() => onSelectTab('payables')}
            />
            <StatCard
              label="Total Stock Taken"
              value={totalTakenFromShop}
              isCurrency
              hint={`${activePurchaseBillsCount} purchase bill(s)`}
              active={activeTab === 'payables'}
              onClick={() => onSelectTab('payables')}
            />
            <StatCard
              label="Total Paid to Shop"
              value={totalPaidToShop}
              isCurrency
              tone="success"
              hint={`${activeSupplierPaymentsCount} payment(s)`}
              active={activeTab === 'payables'}
              onClick={() => onSelectTab('payables')}
            />
          </div>
        </div>
      )}

      {(dealer.accountType !== 'supplier' || hasCustomerActivity) &&
        (creditLedgerEnabled || salesHistoryEnabled || cashLoansEnabled || paymentsReceiptsEnabled) && (
          <div className={`grid grid-cols-1 ${canViewFinancials ? 'sm:grid-cols-2 lg:grid-cols-4' : 'max-w-xs'} gap-3 sm:gap-4`}>
            {creditLedgerEnabled && (
              <StatCard
                label="Balance Due"
                value={balance}
                isCurrency
                tone={balance > 0 ? 'danger' : 'success'}
                active={activeTab === 'ledger'}
                onClick={() => {
                  onSelectTab('ledger');
                  onResetLedgerFilter();
                }}
              />
            )}
            {canViewFinancials && salesHistoryEnabled && (
              <StatCard
                label="Total Billed"
                value={totalPurchases}
                isCurrency
                active={activeTab === 'invoices'}
                onClick={() => onSelectTab('invoices')}
              />
            )}
            {canViewFinancials && cashLoansEnabled && (
              <StatCard
                label="Cash Loans"
                value={totalLoans}
                isCurrency
                tone="warning"
                hint={`${activeLoansCount} active`}
                active={activeTab === 'loans'}
                onClick={() => onSelectTab('loans')}
              />
            )}
            {canViewFinancials && paymentsReceiptsEnabled && (
              <StatCard
                label="Total Paid"
                value={totalPaid}
                isCurrency
                tone="success"
                active={activeTab === 'payments'}
                onClick={() => onSelectTab('payments')}
              />
            )}
          </div>
        )}
    </>
  );
};
