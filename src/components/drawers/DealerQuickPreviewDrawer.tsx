import React from 'react';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { StatusBadge, CreditLimitMeter } from '../shared/StatusBadge';
import { useApp } from '../../context/AppContext';
import { Dealer } from '../../types';
import { Phone, MessageSquare, MapPin, ArrowRight, ShoppingCart, Store, Banknote } from '../icons';
import { useFeature } from '../../hooks/useFeature';
import { canUserViewBranchFinancials } from '../../config/ownerPortal';

export interface DealerQuickPreviewDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  dealer: Dealer | null;
  onOpenFullProfile: (dealerId: string) => void;
  onRecordPayment: (dealer: Dealer) => void;
  onNewSale: (dealerId: string) => void;
  onTakeStock?: (dealer: Dealer) => void;
  onPaySupplier?: (dealer: Dealer) => void;
}

export const DealerQuickPreviewDrawer: React.FC<DealerQuickPreviewDrawerProps> = ({
  isOpen,
  onClose,
  dealer,
  onOpenFullProfile,
  onRecordPayment,
  onNewSale,
  onTakeStock,
  onPaySupplier,
}) => {
  const {
    currentUser,
    getDealerBalance,
    getDealerTotalSales,
    getDealerLedger,
    getDealerPayableBalance,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
  } = useApp();
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const paymentsReceipts = useFeature('payments.receipts');
  const posCheckout = useFeature('pos.checkout');
  const creditLedger = useFeature('dealers.credit_ledger');

  if (!dealer) return null;

  const balance = getDealerBalance(dealer.id);
  const totalPurchases = getDealerTotalSales(dealer.id);
  const payableBalance = getDealerPayableBalance(dealer.id);
  const totalTaken = getDealerTotalTaken(dealer.id);
  const totalPaidToShop = getDealerTotalPaidToShop(dealer.id);
  const isSupplier =
    dealer.accountType === 'supplier' ||
    dealer.accountType === 'both' ||
    totalTaken > 0 ||
    totalPaidToShop > 0;
  const ledger = getDealerLedger(dealer.id);
  const recentEntries = [...ledger].reverse().slice(0, 4);

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={dealer.businessName}
      subtitle={`${
        dealer.accountType === 'supplier'
          ? 'Supplier / Shop Account'
          : dealer.accountType === 'both'
            ? 'Customer & Supplier Account'
            : 'Customer Account Overview'
      }${dealer.city ? ` • ${dealer.city}` : ''}`}
      size="md"
      footer={
        <div className="flex items-center justify-between w-full flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          <div className="flex items-center gap-2 flex-wrap">
            {canViewFinancials && onTakeStock && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onTakeStock(dealer)}
                leftIcon={<Store className="w-3.5 h-3.5" />}
              >
                Take Stock
              </Button>
            )}
            {canViewFinancials && onPaySupplier && payableBalance > 0 && (
              <Button
                variant="warning"
                size="sm"
                onClick={() => onPaySupplier(dealer)}
                leftIcon={<Banknote className="w-3.5 h-3.5" />}
              >
                Pay Shop
              </Button>
            )}
            {paymentsReceipts.enabled && (!isSupplier || dealer.accountType === 'both' || balance > 0) && (
              <Button variant="secondary" size="sm" onClick={() => onRecordPayment(dealer)}>
                Record Payment
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onOpenFullProfile(dealer.id)}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              {creditLedger.enabled ? 'Full Ledger' : 'Full Profile'}
            </Button>
            {posCheckout.enabled && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onNewSale(dealer.id)}
                leftIcon={<ShoppingCart className="w-4 h-4" />}
              >
                New Sale
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        {/* Contact Info Card */}
        <div className="p-4 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">{dealer.contactPerson}</span>
            <StatusBadge status={dealer.status} />
          </div>
          <div className="space-y-1.5 text-xs text-[#4b5563]">
            <div className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-primary" />
              <span>{dealer.phone}</span>
            </div>
            {dealer.whatsapp && (
              <div className="flex items-center gap-2">
                <MessageSquare className="w-3.5 h-3.5 text-[#16a34a]" />
                <span>WhatsApp: {dealer.whatsapp}</span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#6b7280]" />
              <span>{dealer.address}, {dealer.city}</span>
            </div>
          </div>
        </div>

        {/* Financial Stat Cards */}
        <div className={`grid ${creditLedger.enabled && canViewFinancials ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
          {creditLedger.enabled && (
            <div className="p-4 bg-white border border-[#dde5dc] rounded-xl shadow-xs">
              <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
                Due from Them
              </div>
              <div className={`text-xl font-bold font-['IBM_Plex_Sans'] mt-1 ${balance > 0 ? 'text-[#dc2626]' : 'text-[#16a34a]'}`}>
                Rs. {balance.toLocaleString()}
              </div>
            </div>
          )}
          {canViewFinancials && (
            <div className="p-4 bg-white border border-[#dde5dc] rounded-xl shadow-xs">
              <div className="text-[11px] font-semibold text-[#6b7280] uppercase tracking-wider">
                Total Billed
              </div>
              <div className="text-xl font-bold font-['IBM_Plex_Sans'] text-[#1b1f1c] mt-1">
                Rs. {totalPurchases.toLocaleString()}
              </div>
            </div>
          )}
        </div>

        {canViewFinancials && isSupplier && (
          <div className="p-4 bg-[#fffbeb] border border-[#fde68a] rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#92400e]">
                Shop Payable (We Owe Them)
              </span>
              <span className="text-base font-bold font-mono text-[#b45309]">
                Rs. {payableBalance.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#6b7280] font-mono">
              <span>Taken: Rs. {totalTaken.toLocaleString()}</span>
              <span>Paid: Rs. {totalPaidToShop.toLocaleString()}</span>
            </div>
          </div>
        )}

        {/* Credit Limit Meter */}
        {creditLedger.enabled && (
          <div className="p-4 bg-white border border-[#dde5dc] rounded-xl shadow-xs space-y-2">
            <div className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">Credit Limit Status</div>
            <CreditLimitMeter outstanding={balance} creditLimit={dealer.creditLimit} />
          </div>
        )}

        {/* Recent Ledger Activity */}
        {creditLedger.enabled && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider">Recent Transactions</h3>
              <span className="text-[11px] text-[#6b7280]">{ledger.length} total entries</span>
            </div>

            {recentEntries.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#6b7280] bg-[#f7f8f4] border border-[#dde5dc] rounded-lg">
                No transactions recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#dde5dc]/60 border border-[#dde5dc] rounded-xl overflow-hidden bg-white">
                {recentEntries.map((entry) => (
                  <div key={entry.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#1b1f1c]">{entry.description}</div>
                      <div className="text-[11px] text-[#6b7280] mt-0.5">{entry.date} • By {entry.performedBy}</div>
                    </div>
                    <div className="text-right">
                      {entry.debit > 0 ? (
                        <div className="font-bold text-[#dc2626]">+Rs. {entry.debit.toLocaleString()}</div>
                      ) : (
                        <div className="font-bold text-[#16a34a]">-Rs. {entry.credit.toLocaleString()}</div>
                      )}
                      <div className="text-[10px] text-[#6b7280]">Bal: Rs. {entry.runningBalance.toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
};
