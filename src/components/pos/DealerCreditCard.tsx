import React, { useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Building2,
  Plus,
  ShieldCheck,
  ShieldAlert,
  UserCheck,
  User,
  Phone,
} from '../icons';
import { Button } from '../ui/Button';
import { Select, SelectOption } from '../ui/Select';
import { LockBadge } from '../shared/FeatureGate';
import { findWalkInDealer, isWalkInDealer } from '../../lib/customerHelpers';
import { useFeature } from '../../hooks/useFeature';

interface DealerCreditCardProps {
  selectedDealerId: string;
  onSelectDealer: (dealerId: string) => void;
  onOpenQuickAdd: () => void;
  currentSaleTotal: number;
  initialCashPaid: number;
  walkInCustomerName: string;
  walkInCustomerPhone: string;
  onWalkInCustomerNameChange: (value: string) => void;
  onWalkInCustomerPhoneChange: (value: string) => void;
}

export const DealerCreditCard: React.FC<DealerCreditCardProps> = ({
  selectedDealerId,
  onSelectDealer,
  onOpenQuickAdd,
  currentSaleTotal,
  initialCashPaid,
  walkInCustomerName,
  walkInCustomerPhone,
  onWalkInCustomerNameChange,
  onWalkInCustomerPhoneChange,
}) => {
  const { dealers, getDealerBalance } = useApp();

  const dealersDirFeat = useFeature('dealers.directory');
  const dealerCreditFeat = useFeature('dealers.credit_ledger');
  const walkinCaptureFeat = useFeature('pos.walkin_customer_capture');

  const walkInDealer = useMemo(() => findWalkInDealer(dealers), [dealers]);
  const walkInId = walkInDealer?.id || 'dlr-cash';

  const activeDealers = useMemo(() => {
    if (!dealersDirFeat.enabled) return [];
    return dealers.filter((d) => d.status === 'active' && !isWalkInDealer(d));
  }, [dealers, dealersDirFeat.enabled]);

  const selectedDealer = dealersDirFeat.enabled
    ? dealers.find((d) => d.id === selectedDealerId)
    : walkInDealer;

  const isWalkIn =
    !dealersDirFeat.enabled ||
    !selectedDealerId ||
    selectedDealerId === walkInId ||
    selectedDealerId === 'dlr-cash' ||
    isWalkInDealer(selectedDealer);

  const dealerOptions = useMemo<SelectOption[]>(() => {
    const list: SelectOption[] = [
      {
        value: walkInId,
        label: walkInDealer?.businessName || 'Walk-in / Cash Customer',
        description: 'Counter Cash Sale',
        keywords: 'walk-in walkin cash counter customer default',
      },
    ];

    activeDealers.forEach((dealer) => {
      const bal = dealerCreditFeat.enabled ? getDealerBalance(dealer.id) : 0;
      const isOverLimit =
        dealerCreditFeat.enabled && dealer.creditLimit > 0 && bal > dealer.creditLimit;
      list.push({
        value: dealer.id,
        label: dealer.businessName,
        description: dealer.phone || undefined,
        keywords: [
          dealer.businessName,
          dealer.contactPerson,
          dealer.phone,
          dealer.city,
          dealer.address,
        ]
          .filter(Boolean)
          .join(' '),
        trailing: dealerCreditFeat.enabled ? (
          <span
            className={`text-xs font-mono font-semibold tabular-nums whitespace-nowrap ${isOverLimit
              ? 'text-[#dc2626]'
              : bal > 0
                ? 'text-[#d97706]'
                : 'text-[#16a34a]'
              }`}
          >
            Rs. {bal.toLocaleString()}
          </span>
        ) : undefined,
      });
    });

    return list;
  }, [activeDealers, getDealerBalance, walkInDealer?.businessName, walkInId, dealerCreditFeat.enabled]);

  const currentBalance =
    dealerCreditFeat.enabled && selectedDealer ? getDealerBalance(selectedDealer.id) : 0;
  const creditLimit =
    dealerCreditFeat.enabled && selectedDealer ? selectedDealer.creditLimit : 0;
  const availableCredit = Math.max(0, creditLimit - currentBalance);
  const netInvoiceCredit = Math.max(0, currentSaleTotal - initialCashPaid);
  const projectedBalance = currentBalance + netInvoiceCredit;
  const isCreditExceeded =
    dealerCreditFeat.enabled && creditLimit > 0 && projectedBalance > creditLimit;
  const isNearLimit =
    dealerCreditFeat.enabled &&
    creditLimit > 0 &&
    !isCreditExceeded &&
    projectedBalance >= creditLimit * 0.8;

  return (
    <div className="bg-white p-4 rounded-xl border border-[#dde5dc] shadow-xs space-y-3">
      {/* Dealer Selection Header */}
      <div className="flex items-center justify-between gap-2">
        <label className="text-sm font-bold text-[#1b1f1c] font-heading flex items-center gap-1.5 whitespace-nowrap">
          <Building2 className="w-4 h-4 text-primary shrink-0" />
          <span>{dealersDirFeat.enabled ? 'Customer or Dealer' : 'Cash Customer'}</span>
          {dealersDirFeat.enabled && <span className="text-[#dc2626]">*</span>}
        </label>

        {dealersDirFeat.enabled ? (
          isWalkIn ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onOpenQuickAdd}
              leftIcon={<Plus className="w-3.5 h-3.5 text-primary" />}
              className="text-primary hover:bg-primary-light shrink-0"
            >
              New Dealer
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectDealer(walkInId)}
              leftIcon={<UserCheck className="w-3.5 h-3.5 text-primary" />}
              className="shrink-0"
            >
              Walk-in Cash
            </Button>
          )
        ) : dealersDirFeat.locked ? (
          <button
            type="button"
            onClick={dealersDirFeat.openUpgrade}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            <span>Dealer Accounts</span>
            <LockBadge compact />
          </button>
        ) : null}
      </div>

      {/* Unified Searchable Select (only when dealers directory is enabled) */}
      {dealersDirFeat.enabled && (
        <Select
          searchable
          searchPlaceholder="Search shop name, phone, owner..."
          emptyMessage="No matching customer or dealer"
          aria-label="Customer or Dealer"
          value={isWalkIn ? walkInId : selectedDealerId}
          onChange={(e) => onSelectDealer(e.target.value)}
          options={dealerOptions}
          className="font-semibold"
        />
      )}

      {/* Walk-in Customer Name & Phone Capture (Printed on Invoice & Saved) */}
      {isWalkIn && walkinCaptureFeat.enabled && (
        <div className="p-3 rounded-xl bg-[#f7f8f4] border border-[#dde5dc] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#4b5563] uppercase tracking-wide">
              Walk-in Customer Info
            </span>
            <span className="text-[10px] text-[#6b7280]">
              Printed on invoice &amp; saved
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="relative">
              <User className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={walkInCustomerName}
                onChange={(e) => onWalkInCustomerNameChange(e.target.value)}
                placeholder="Customer Name"
                aria-label="Walk-in Customer Name"
                autoComplete="off"
                maxLength={120}
                className="w-full h-9 pl-8 pr-2.5 bg-white border border-[#dde5dc] rounded-lg text-xs sm:text-sm font-medium text-[#1b1f1c] placeholder:text-[#9ca3af] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
              />
            </div>
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-[#6b7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="tel"
                value={walkInCustomerPhone}
                onChange={(e) => onWalkInCustomerPhoneChange(e.target.value)}
                placeholder="Phone / WhatsApp"
                aria-label="Walk-in Customer Phone"
                autoComplete="off"
                maxLength={40}
                className="w-full h-9 pl-8 pr-2.5 bg-white border border-[#dde5dc] rounded-lg text-xs sm:text-sm font-mono font-medium text-[#1b1f1c] placeholder:font-sans placeholder:text-[#9ca3af] focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all"
              />
            </div>
          </div>
        </div>
      )}

      {/* Surface Ledger & Credit Information (Only for registered dealers) */}
      {!isWalkIn && selectedDealer && (
        <div
          className={`p-3 rounded-xl border transition-all ${isCreditExceeded
            ? 'bg-[#fff5f5] border-[#fecaca]'
            : isNearLimit
              ? 'bg-[#fffbeb] border-[#fde68a]'
              : 'bg-[#f7f8f4] border-[#dde5dc]'
            }`}
        >
          <div className={`flex items-start justify-between gap-3 ${dealerCreditFeat.enabled ? 'mb-2 pb-2 border-b border-[#dde5dc]/60' : ''}`}>
            <div className="min-w-0 flex-1">
              <div className="font-bold text-xs sm:text-sm text-[#1b1f1c] truncate">
                {selectedDealer.businessName}
              </div>
              <div className="text-[10px] text-[#6b7280] flex items-center gap-1.5 mt-0.5 flex-wrap">
                {selectedDealer.contactPerson && (
                  <span className="font-medium text-[#4b5563]">{selectedDealer.contactPerson}</span>
                )}
                {selectedDealer.contactPerson && selectedDealer.phone && <span>•</span>}
                <span className="font-mono">{selectedDealer.phone}</span>
                <span>•</span>
                <span>{selectedDealer.city}</span>
              </div>
            </div>

            {/* Health Badge (Only when Credit Ledger is enabled) */}
            {dealerCreditFeat.enabled && (
              <div className="shrink-0">
                {isCreditExceeded ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#fee2e2] text-[#dc2626] border border-[#fecaca] whitespace-nowrap">
                    <ShieldAlert className="w-3 h-3" />
                    Credit Exceeded
                  </span>
                ) : isNearLimit ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#fef3c7] text-[#92400e] border border-[#fde68a] whitespace-nowrap">
                    <ShieldAlert className="w-3 h-3" />
                    Near Limit (80%+)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#dcfce7] text-[#16a34a] border border-[#bbf7d0] whitespace-nowrap">
                    <ShieldCheck className="w-3 h-3" />
                    Credit Safe
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Key Metrics Grid (Only when Credit Ledger is enabled) */}
          {dealerCreditFeat.enabled && (
            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 text-center text-xs">
              <div className="p-2 sm:p-2.5 bg-white/90 rounded-lg border border-[#dde5dc]/70 shadow-2xs">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wide truncate">Still to Pay</div>
                <div className="font-extrabold text-[#dc2626] mt-0.5 text-xs sm:text-sm font-mono truncate">
                  Rs. {currentBalance.toLocaleString()}
                </div>
              </div>

              <div className="p-2 sm:p-2.5 bg-white/90 rounded-lg border border-[#dde5dc]/70 shadow-2xs">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wide truncate">Allowed Credit</div>
                <div className="font-extrabold text-[#1b1f1c] mt-0.5 text-xs sm:text-sm font-mono truncate">
                  Rs. {creditLimit.toLocaleString()}
                </div>
              </div>

              <div className="p-2 sm:p-2.5 bg-white/90 rounded-lg border border-[#dde5dc]/70 shadow-2xs">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wide truncate">Available Credit</div>
                <div className="font-extrabold text-[#16a34a] mt-0.5 text-xs sm:text-sm font-mono truncate">
                  Rs. {availableCredit.toLocaleString()}
                </div>
              </div>

              <div className="p-2 sm:p-2.5 bg-white/90 rounded-lg border border-[#dde5dc]/70 shadow-2xs">
                <div className="text-[10px] font-bold text-[#6b7280] uppercase tracking-wide truncate">After This Bill</div>
                <div className={`font-extrabold mt-0.5 text-xs sm:text-sm font-mono truncate ${isCreditExceeded ? 'text-[#dc2626]' : 'text-[#1b1f1c]'}`}>
                  Rs. {projectedBalance.toLocaleString()}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
