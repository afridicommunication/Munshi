import React, { useState, useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import {
  CreditCard,
  MessageSquare,
  Download,
  AlertTriangle,
  Banknote,
  Store,
  ChevronDown,
  Trash2,
} from '../components/icons';
import { Button, Tabs } from '../components/ui';
import { StatusBadge } from '../components/shared/StatusBadge';
import { DealerReversalModal, type DealerReversalTarget } from '../components/dealers/DealerReversalModal';
import { DealerSummaryCards, type DealerDetailTabId } from '../components/dealers/DealerSummaryCards';
import { DealerProfileCard } from '../components/dealers/DealerProfileCard';
import {
  buildDealerInvoiceColumns,
  buildDealerLoanColumns,
  buildDealerPaymentColumns,
  buildPayableLedgerColumns,
  buildReceivableLedgerColumns,
  buildSupplierPaymentColumns,
  buildSupplierPurchaseColumns,
} from '../components/dealers/dealerDetailColumns';
import { DetailHeader } from '../components/shared/DetailHeader';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable } from '../components/shared/DataTable';
import { useTableColumns, ColumnViewPopover } from '../components/shared/ColumnViewControl';
import { AddEditDealerDrawer } from '../components/drawers/AddEditDealerDrawer';
import { RecordPaymentDrawer } from '../components/drawers/RecordPaymentDrawer';
import { GiveDealerLoanDrawer } from '../components/drawers/GiveDealerLoanDrawer';
import { RecordSupplierPurchaseDrawer } from '../components/drawers/RecordSupplierPurchaseDrawer';
import { RecordSupplierPaymentDrawer } from '../components/drawers/RecordSupplierPaymentDrawer';
import { PrintInvoiceModal } from '../components/drawers/PrintInvoiceModal';
import { ReceiptModal } from '../components/modals/ReceiptModal';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import {
  DealerLoan,
  LedgerEntry,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../types';
import { isWalkInDealer } from '../lib/customerHelpers';
import { useFeature } from '../hooks/useFeature';
import { FeatureGate } from '../components/shared/FeatureGate';
import { useCachedQuery } from '../hooks/useCachedQuery';
import { fetchDealerSummaryApi, DealerSummaryResponse } from '../lib/apiAdapter';
import { DetailHeaderSkeleton } from '../components/ui/Skeleton';
import { canUserViewBranchFinancials } from '../config/ownerPortal';

export const DealerDetailPage: React.FC<{ dealerId: string }> = ({ dealerId }) => {
  const {
    dealers,
    currentUser,
    getDealerBalance,
    getDealerTotalSales,
    getDealerTotalLoans,
    getDealerTotalPaid,
    getDealerLedger,
    getDealerPayableBalance,
    getDealerTotalTaken,
    getDealerTotalPaidToShop,
    getDealerPayableLedger,
    sales,
    payments,
    dealerLoans,
    supplierPurchases,
    supplierPayments,
    reverseDealerLoan,
    reverseSupplierPurchase,
    reverseSupplierPayment,
    deleteDealer,
    deleteSale,
    deletePayment,
    deleteDealerLoan,
    deleteSupplierPurchase,
    deleteSupplierPayment,
    setActiveRoute,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
    syncOutbox,
  } = useApp();

  const canFetchServerSummary =
    isCloudSession && isOnline && backendConfig.mode === 'hybrid' && Boolean(dealerId);

  const dealerSummaryQuery = useCachedQuery<DealerSummaryResponse>({
    key: `dealer-summary:${dealerId}`,
    enabled: canFetchServerSummary,
    fetcher: () =>
      fetchDealerSummaryApi(backendConfig.apiBaseUrl, dealerId, activeShop?.shopId),
    staleTimeMs: 45_000,
  });

  const hasPendingLocalSync = useMemo(
    () => syncOutbox.some((op) => op.status === 'pending'),
    [syncOutbox]
  );
  const serverSummary =
    canFetchServerSummary && !hasPendingLocalSync
      ? dealerSummaryQuery.data
      : undefined;

  const paymentsReceipts = useFeature('payments.receipts');
  const creditLedger = useFeature('dealers.credit_ledger');
  const cashLoans = useFeature('dealers.cash_loans');
  const invoicePrinting = useFeature('pos.invoice_printing');
  const salesHistory = useFeature('sales.history');

  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const dealer = dealers.find((d) => d.id === dealerId) || serverSummary?.dealer;
  const hasAnyPayables =
    canViewFinancials && dealer
      ? getDealerTotalTaken(dealer.id) > 0 || getDealerTotalPaidToShop(dealer.id) > 0
      : false;
  const hasAnyReceivables = dealer
    ? getDealerTotalSales(dealer.id) > 0 || getDealerTotalLoans(dealer.id) > 0 || getDealerTotalPaid(dealer.id) > 0
    : false;
  const initialDefaultTab =
    canViewFinancials &&
    (dealer?.accountType === 'supplier' || (!hasAnyReceivables && hasAnyPayables))
      ? 'payables'
      : 'ledger';

  const [activeTab, setActiveTab] = useState<DealerDetailTabId>(initialDefaultTab);
  const [ledgerDateFilter, setLedgerDateFilter] = useState<DateRangeValue>({ preset: 'all' });
  const [ledgerTypeFilter, setLedgerTypeFilter] = useState<'all' | 'sale' | 'loan' | 'payment' | 'reversal'>('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isLoanOpen, setIsLoanOpen] = useState(false);
  const [isSupplierPurchaseOpen, setIsSupplierPurchaseOpen] = useState(false);
  const [isSupplierPaymentOpen, setIsSupplierPaymentOpen] = useState(false);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const [confirmDeleteDealerOpen, setConfirmDeleteDealerOpen] = useState(false);
  const [payableSubTab, setPayableSubTab] = useState<'ledger' | 'bills' | 'payments'>('ledger');
  const [statementMode, setStatementMode] = useState<'receivable' | 'payable'>('receivable');
  const [selectedSaleForPrint, setSelectedSaleForPrint] = useState<Sale | null>(null);

  const [reversalTarget, setReversalTarget] = useState<DealerReversalTarget | null>(null);

  const enabledTabIds = useMemo(() => {
    const ids: Array<'ledger' | 'payables' | 'invoices' | 'loans' | 'payments' | 'info'> = [];
    if (creditLedger.enabled) ids.push('ledger');
    if (canViewFinancials && dealer && !isWalkInDealer(dealer)) ids.push('payables');
    if (salesHistory.enabled) ids.push('invoices');
    if (canViewFinancials && cashLoans.enabled) ids.push('loans');
    if (paymentsReceipts.enabled) ids.push('payments');
    ids.push('info');
    return ids;
  }, [
    canViewFinancials,
    creditLedger.enabled,
    salesHistory.enabled,
    cashLoans.enabled,
    paymentsReceipts.enabled,
    dealer,
  ]);

  useEffect(() => {
    if (
      canViewFinancials &&
      (dealer?.accountType === 'supplier' || (!hasAnyReceivables && hasAnyPayables))
    ) {
      setActiveTab('payables');
    }
  }, [canViewFinancials, dealerId, dealer?.accountType, hasAnyReceivables, hasAnyPayables]);

  useEffect(() => {
    if (!enabledTabIds.includes(activeTab)) {
      setActiveTab(enabledTabIds[0]);
    }
  }, [activeTab, enabledTabIds]);

  const canReverse =
    currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canDeleteOrReverse;

  const ledgerColumns = useMemo(() => buildReceivableLedgerColumns(), []);
  const invoiceColumns = useMemo(
    () => buildDealerInvoiceColumns(canReverse, deleteSale),
    [canReverse, deleteSale]
  );
  const loanColumns = useMemo(
    () => buildDealerLoanColumns({ canReverse, onReverse: setReversalTarget, onDeleteLoan: deleteDealerLoan }),
    [canReverse, deleteDealerLoan]
  );
  const paymentColumns = useMemo(
    () => buildDealerPaymentColumns(canReverse, deletePayment),
    [canReverse, deletePayment]
  );

  const ledgerCols = useTableColumns('dealer_ledger', ledgerColumns);
  const invoiceCols = useTableColumns('dealer_invoices', invoiceColumns);
  const loanCols = useTableColumns('dealer_loans', loanColumns);
  const paymentCols = useTableColumns('dealer_payments', paymentColumns);

  const payableLedgerColumns = useMemo(() => buildPayableLedgerColumns(), []);
  const supplierPurchaseColumns = useMemo(
    () =>
      buildSupplierPurchaseColumns({
        canReverse,
        onReverse: setReversalTarget,
        onDeletePurchase: deleteSupplierPurchase,
      }),
    [canReverse, deleteSupplierPurchase]
  );
  const supplierPaymentColumns = useMemo(
    () =>
      buildSupplierPaymentColumns({
        canReverse,
        onReverse: setReversalTarget,
        onDeleteSupplierPayment: deleteSupplierPayment,
      }),
    [canReverse, deleteSupplierPayment]
  );

  if (!dealer) {
    if (dealerSummaryQuery.isLoading) {
      return <DetailHeaderSkeleton />;
    }
    return (
      <div className="p-12 text-center bg-white rounded-2xl border border-[#dde5dc] space-y-4">
        <h2 className="text-lg font-bold text-[#1b1f1c]">Dealer Not Found</h2>
        <Button variant="primary" size="sm" onClick={() => setActiveRoute('/dealers')}>
          Back to Dealers
        </Button>
      </div>
    );
  }

  const balance = serverSummary ? serverSummary.receivable.balance : getDealerBalance(dealer.id);
  const totalPurchases = serverSummary ? serverSummary.receivable.totalSales : getDealerTotalSales(dealer.id);
  const totalLoans = serverSummary ? serverSummary.receivable.totalLoans : getDealerTotalLoans(dealer.id);
  const totalPaid = serverSummary ? serverSummary.receivable.totalPaid : getDealerTotalPaid(dealer.id);
  const ledgerEntries = getDealerLedger(dealer.id);

  const payableBalance = serverSummary ? serverSummary.payable.payableBalance : getDealerPayableBalance(dealer.id);
  const totalTakenFromShop = serverSummary ? serverSummary.payable.totalTaken : getDealerTotalTaken(dealer.id);
  const totalPaidToShop = serverSummary ? serverSummary.payable.totalPaidToShop : getDealerTotalPaidToShop(dealer.id);
  const payableLedgerEntries = getDealerPayableLedger(dealer.id);

  const dealerSupplierPurchases = supplierPurchases.filter((p) => p.dealerId === dealer.id);
  const dealerSupplierPayments = supplierPayments.filter((p) => p.dealerId === dealer.id);
  const isSupplierAccount =
    dealer.accountType === 'supplier' ||
    dealer.accountType === 'both' ||
    totalTakenFromShop > 0 ||
    totalPaidToShop > 0;
  const hasCustomerActivity = totalPurchases > 0 || totalLoans > 0 || totalPaid > 0;

  const dealerSales = sales.filter((s) => s.dealerId === dealer.id);
  const filteredDealerSales = dealerSales.filter((s) =>
    isDateInRange(s.createdAt, ledgerDateFilter)
  );
  const openInvoices = filteredDealerSales.filter((s) => !s.isReversed && s.outstandingAmount > 0);
  const thisDealerLoans = dealerLoans.filter((l) => l.dealerId === dealer.id);
  const filteredDealerLoans = thisDealerLoans.filter((l) =>
    isDateInRange(l.givenAt, ledgerDateFilter)
  );
  const dealerPayments = payments.filter((p) => p.dealerId === dealer.id);
  const filteredDealerPayments = dealerPayments.filter((p) =>
    isDateInRange(p.receivedAt, ledgerDateFilter)
  );

  const canGiveLoan =
    !isWalkInDealer(dealer) &&
    (currentUser.role === 'owner' || currentUser.role === 'manager');

  const filteredLedgerEntries = ledgerEntries.filter((e) => {
    if (!isDateInRange(e.date, ledgerDateFilter)) return false;
    if (ledgerTypeFilter !== 'all' && e.type !== ledgerTypeFilter) return false;
    if (ledgerSearch.trim()) {
      const q = ledgerSearch.toLowerCase();
      if (
        !(e.referenceNumber || '').toLowerCase().includes(q) &&
        !e.description.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const whatsAppUrl = (() => {
    if (!dealer.phone) return '';
    const phoneClean = dealer.phone.replace(/[^0-9]/g, '');
    if (!phoneClean) return '';
    if (activeTab === 'payables' || (isSupplierAccount && !hasCustomerActivity)) {
      const text = encodeURIComponent(
        `*PAYABLE ACCOUNT STATEMENT*\n` +
        `Shop / Supplier: ${dealer.businessName}\n` +
        `Total Stock Taken: Rs. ${totalTakenFromShop.toLocaleString()}\n` +
        `Total Paid to Shop: Rs. ${totalPaidToShop.toLocaleString()}\n` +
        `Remaining Balance Owed: Rs. ${payableBalance.toLocaleString()}`
      );
      return `https://wa.me/${phoneClean}?text=${text}`;
    }
    const loanLine = totalLoans > 0 ? `Cash Loans: Rs. ${totalLoans.toLocaleString()}\n` : '';
    const text = encodeURIComponent(
      `*STATEMENT*\n` +
      `Customer: ${dealer.businessName}\n` +
      `Balance Due: Rs. ${balance.toLocaleString()}\n` +
      `Total Billed: Rs. ${totalPurchases.toLocaleString()}\n` +
      loanLine +
      `Total Paid: Rs. ${totalPaid.toLocaleString()}`
    );
    return `https://wa.me/${phoneClean}?text=${text}`;
  })();

  const handleConfirmReversal = (target: DealerReversalTarget, reason: string) => {
    if (target.kind === 'loan') return reverseDealerLoan(target.item.id, reason);
    if (target.kind === 'purchase') return reverseSupplierPurchase(target.item.id, reason);
    return reverseSupplierPayment(target.item.id, reason);
  };

  return (
    <div className="space-y-5">
      <DetailHeader
        title={dealer.businessName}
        subtitle={`${dealer.accountType === 'supplier'
            ? 'Supplier / Shop'
            : dealer.accountType === 'both'
              ? 'Customer & Supplier'
              : 'Customer'
          }${dealer.contactPerson ? ` · ${dealer.contactPerson}` : ''}${dealer.phone ? ` · ${dealer.phone}` : ''}${dealer.city ? ` · ${dealer.city}` : ''}`}
        badge={<StatusBadge status={dealer.status} />}
        onBack={() => setActiveRoute('/dealers')}
        actions={
          <>
            <FeatureGate
              feature="dealers.whatsapp_statements"
              lockedBehavior="lock-button"
              lockedLabel="Export"
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setStatementMode(
                    activeTab === 'payables' || (isSupplierAccount && !hasCustomerActivity)
                      ? 'payable'
                      : 'receivable'
                  );
                  setIsStatementModalOpen(true);
                }}
                leftIcon={<Download className="w-4 h-4" />}
              >
                Export
              </Button>
            </FeatureGate>

            <FeatureGate
              feature="payments.receipts"
              lockedBehavior="lock-button"
              lockedLabel="Collect Cash"
            >
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsPaymentOpen(true)}
                leftIcon={<CreditCard className="w-4 h-4" />}
              >
                Collect Cash
              </Button>
            </FeatureGate>

            <div className="relative">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionsMenuOpen((prev) => !prev)}
                rightIcon={<ChevronDown className="w-3.5 h-3.5" />}
              >
                Actions
              </Button>
              {actionsMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setActionsMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-[#dde5dc] bg-white shadow-lg py-1.5 z-40 text-xs">
                    {whatsAppUrl && (
                      <a
                        href={whatsAppUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setActionsMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-[#1b1f1c] hover:bg-[#f2f5ef] font-medium"
                      >
                        <MessageSquare className="w-4 h-4 text-[#16a34a]" />
                        <span>Send on WhatsApp</span>
                      </a>
                    )}
                    {canViewFinancials && !isWalkInDealer(dealer) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            setIsSupplierPurchaseOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[#1b1f1c] hover:bg-[#f2f5ef] font-medium cursor-pointer"
                        >
                          <Store className="w-4 h-4 text-[#b45309]" />
                          <span>Take Stock</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionsMenuOpen(false);
                            setIsSupplierPaymentOpen(true);
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[#1b1f1c] hover:bg-[#f2f5ef] font-medium cursor-pointer"
                        >
                          <Banknote className="w-4 h-4 text-[#047857]" />
                          <span>Pay Shop</span>
                        </button>
                      </>
                    )}
                    {canGiveLoan && cashLoans.enabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setActionsMenuOpen(false);
                          setIsLoanOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[#1b1f1c] hover:bg-[#f2f5ef] font-medium cursor-pointer"
                      >
                        <Banknote className="w-4 h-4 text-[#b45309]" />
                        <span>Give Loan</span>
                      </button>
                    )}
                    {canReverse && !dealer.isWalkIn && (
                      <div className="mt-1 pt-1 border-t border-[#eef2ed]">
                        {!confirmDeleteDealerOpen ? (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDealerOpen(true)}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-[#dc2626] hover:bg-[#fef2f2] font-medium cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>Delete Account</span>
                          </button>
                        ) : (
                          <div className="px-3 py-2 space-y-2 bg-[#fef2f2]">
                            <p className="text-[11px] font-semibold text-[#991b1b]">
                              Delete {dealer.businessName}?
                            </p>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDealerOpen(false)}
                                className="flex-1 py-1 rounded-md border border-[#dde5dc] bg-white text-[11px] font-semibold text-[#4b5563] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setActionsMenuOpen(false);
                                  setConfirmDeleteDealerOpen(false);
                                  const res = deleteDealer(dealer.id);
                                  if (res.success) setActiveRoute('/dealers');
                                }}
                                className="flex-1 py-1 rounded-md bg-[#dc2626] text-[11px] font-semibold text-white cursor-pointer"
                              >
                                Confirm
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        }
      />

      <DealerSummaryCards
        dealer={dealer}
        isSupplierAccount={isSupplierAccount}
        hasCustomerActivity={hasCustomerActivity}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onResetLedgerFilter={() => setLedgerTypeFilter('all')}
        payableBalance={payableBalance}
        totalTakenFromShop={totalTakenFromShop}
        totalPaidToShop={totalPaidToShop}
        activePurchaseBillsCount={dealerSupplierPurchases.filter((p) => !p.isReversed).length}
        activeSupplierPaymentsCount={dealerSupplierPayments.filter((p) => !p.isReversed).length}
        balance={balance}
        totalPurchases={totalPurchases}
        totalLoans={totalLoans}
        activeLoansCount={thisDealerLoans.filter((l) => !l.isReversed).length}
        totalPaid={totalPaid}
        canViewFinancials={canViewFinancials}
        creditLedgerEnabled={creditLedger.enabled}
        salesHistoryEnabled={salesHistory.enabled}
        cashLoansEnabled={cashLoans.enabled}
        paymentsReceiptsEnabled={paymentsReceipts.enabled}
      />

      {/* Section Switcher (clean tabs on md+, compact Select on mobile) */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="w-full xl:w-auto overflow-x-auto">
          <Tabs
            autoSelectAbove={10}
            selectOnMobile
            size="sm"
            tabs={[
              ...(creditLedger.enabled
                ? [{ id: 'ledger', label: 'Receivable', count: ledgerEntries.length }]
                : []),
              ...(canViewFinancials && !isWalkInDealer(dealer)
                ? [
                  {
                    id: 'payables',
                    label: 'Payable',
                    count: dealerSupplierPurchases.length + dealerSupplierPayments.length,
                  },
                ]
                : []),
              ...(salesHistory.enabled
                ? [{ id: 'invoices', label: 'Bills', count: dealerSales.length }]
                : []),
              ...(canViewFinancials && cashLoans.enabled
                ? [{ id: 'loans', label: 'Loans', count: thisDealerLoans.length }]
                : []),
              ...(paymentsReceipts.enabled
                ? [{ id: 'payments', label: 'Payments', count: dealerPayments.length }]
                : []),
              { id: 'info', label: 'Profile' },
            ]}
            activeTab={activeTab}
            onChange={(t) => setActiveTab(t as any)}
            ariaLabel="Dealer Section"
          />
        </div>

        {canViewFinancials && activeTab === 'payables' && !isWalkInDealer(dealer) && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              variant="outline"
              size="xs"
              onClick={() => setIsSupplierPurchaseOpen(true)}
              leftIcon={<Store className="w-3.5 h-3.5 text-[#b45309]" />}
            >
              + Stock Taken
            </Button>
            <Button
              variant="primary"
              size="xs"
              onClick={() => setIsSupplierPaymentOpen(true)}
              leftIcon={<Banknote className="w-3.5 h-3.5" />}
            >
              Pay Shop Balance
            </Button>
          </div>
        )}

        {activeTab === 'invoices' && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <DateRangeFilter value={ledgerDateFilter} onChange={setLedgerDateFilter} align="right" />
            <ColumnViewPopover control={invoiceCols.columnControl} align="right" />
          </div>
        )}
        {activeTab === 'loans' && cashLoans.enabled && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <DateRangeFilter value={ledgerDateFilter} onChange={setLedgerDateFilter} align="right" />
            {canGiveLoan && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsLoanOpen(true)}
                leftIcon={<Banknote className="w-3.5 h-3.5" />}
              >
                Give Loan
              </Button>
            )}
            <ColumnViewPopover control={loanCols.columnControl} align="right" />
          </div>
        )}
        {activeTab === 'payments' && paymentsReceipts.enabled && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <DateRangeFilter value={ledgerDateFilter} onChange={setLedgerDateFilter} align="right" />
            <ColumnViewPopover control={paymentCols.columnControl} align="right" />
          </div>
        )}
      </div>

      {/* Tab 1: Combined Statement Ledger */}
      {activeTab === 'ledger' && creditLedger.enabled && (
        <div className="space-y-3">
          <FilterBar
            searchPlaceholder="Search ref # or details..."
            searchValue={ledgerSearch}
            onSearchChange={setLedgerSearch}
            filters={[
              {
                key: 'type',
                label: 'Entries',
                value: ledgerTypeFilter,
                options: [
                  { label: 'All Entries', value: 'all' },
                  { label: 'Sales', value: 'sale' },
                  ...(cashLoans.enabled ? [{ label: 'Cash Loans', value: 'loan' }] : []),
                  { label: 'Payments', value: 'payment' },
                  { label: 'Reversals', value: 'reversal' },
                ],
                onChange: (val) => setLedgerTypeFilter(val as any),
              },
            ]}
            rightActions={
              <DateRangeFilter
                value={ledgerDateFilter}
                onChange={setLedgerDateFilter}
                align="right"
              />
            }
            columnControl={ledgerCols.columnControl}
            totalCount={filteredLedgerEntries.length}
          />

          <DataTable<LedgerEntry>
            columns={ledgerCols.visibleColumns}
            data={filteredLedgerEntries}
            keyExtractor={(e) => e.id}
            emptyTitle="No entries found"
          />
        </div>
      )}

      {/* Tab: Payable Khata (Sub-tabs for clean full-width tables) */}
      {activeTab === 'payables' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tabs
              autoSelectAbove={10}
              size="sm"
              tone="surface"
              ariaLabel="Payable View"
              activeTab={payableSubTab}
              onChange={(next) => setPayableSubTab(next as 'ledger' | 'bills' | 'payments')}
              tabs={[
                { id: 'ledger', label: 'Running Ledger', count: payableLedgerEntries.length },
                { id: 'bills', label: 'Purchase Bills', count: dealerSupplierPurchases.length },
                { id: 'payments', label: 'Payments Made', count: dealerSupplierPayments.length },
              ]}
            />
            <span className="text-xs font-mono font-bold text-[#b45309]">
              We Owe: Rs. {payableBalance.toLocaleString()}
            </span>
          </div>

          {payableSubTab === 'ledger' && (
            <DataTable<LedgerEntry>
              columns={payableLedgerColumns}
              data={payableLedgerEntries}
              keyExtractor={(e) => e.id}
              emptyTitle="No stock taken from this shop yet"
              emptyActionLabel="+ Record Stock Taken"
              onEmptyAction={() => setIsSupplierPurchaseOpen(true)}
            />
          )}

          {payableSubTab === 'bills' && (
            <DataTable<SupplierPurchase>
              columns={supplierPurchaseColumns}
              data={dealerSupplierPurchases}
              keyExtractor={(p) => p.id}
              emptyTitle="No purchase bills yet"
              emptyActionLabel="+ Record Stock Taken"
              onEmptyAction={() => setIsSupplierPurchaseOpen(true)}
            />
          )}

          {payableSubTab === 'payments' && (
            <DataTable<SupplierPayment>
              columns={supplierPaymentColumns}
              data={dealerSupplierPayments}
              keyExtractor={(p) => p.id}
              emptyTitle="No payments recorded yet"
              emptyActionLabel="Pay Shop Balance"
              onEmptyAction={() => setIsSupplierPaymentOpen(true)}
            />
          )}
        </div>
      )}

      {/* Tab 2: Bills */}
      {activeTab === 'invoices' && salesHistory.enabled && (
        <div className="space-y-3">
          {openInvoices.length > 0 && (
            <div className="p-3.5 bg-[#fff8e8] border border-[#fde68a] rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#92400e]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{openInvoices.length} unpaid bill(s)</span>
              </div>
              {paymentsReceipts.enabled && (
                <Button variant="secondary" size="xs" onClick={() => setIsPaymentOpen(true)}>
                  Collect Cash
                </Button>
              )}
            </div>
          )}

          <DataTable<Sale>
            columns={invoiceCols.visibleColumns}
            data={filteredDealerSales}
            keyExtractor={(s) => s.id}
            emptyTitle="No bills found"
            onRowClick={invoicePrinting.enabled ? (s) => setSelectedSaleForPrint(s) : undefined}
          />
        </div>
      )}

      {/* Tab 3: Cash Loans */}
      {activeTab === 'loans' && cashLoans.enabled && (
        <DataTable<DealerLoan>
          columns={loanCols.visibleColumns}
          data={filteredDealerLoans}
          keyExtractor={(l) => l.id}
          emptyTitle="No cash loans found"
        />
      )}

      {/* Tab 4: Payments */}
      {activeTab === 'payments' && paymentsReceipts.enabled && (
        <DataTable<Payment>
          columns={paymentCols.visibleColumns}
          data={filteredDealerPayments}
          keyExtractor={(p) => p.id}
          emptyTitle="No payments found"
        />
      )}

      {/* Tab 5: Dealer Profile */}
      {activeTab === 'info' && (
        <DealerProfileCard dealer={dealer} onEdit={() => setIsEditOpen(true)} />
      )}

      <AddEditDealerDrawer
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        dealer={dealer}
      />

      <RecordPaymentDrawer
        isOpen={isPaymentOpen}
        onClose={() => setIsPaymentOpen(false)}
        dealer={dealer}
      />

      <GiveDealerLoanDrawer
        isOpen={isLoanOpen}
        onClose={() => setIsLoanOpen(false)}
        dealer={dealer}
      />

      <RecordSupplierPurchaseDrawer
        isOpen={isSupplierPurchaseOpen}
        onClose={() => setIsSupplierPurchaseOpen(false)}
        dealer={dealer}
      />

      <RecordSupplierPaymentDrawer
        isOpen={isSupplierPaymentOpen}
        onClose={() => setIsSupplierPaymentOpen(false)}
        dealer={dealer}
      />

      <DealerReversalModal
        target={reversalTarget}
        dealerName={dealer.businessName}
        onClose={() => setReversalTarget(null)}
        onConfirm={handleConfirmReversal}
      />

      <PrintInvoiceModal
        isOpen={!!selectedSaleForPrint}
        onClose={() => setSelectedSaleForPrint(null)}
        sale={selectedSaleForPrint}
      />

      <ReceiptModal
        isOpen={isStatementModalOpen}
        onClose={() => setIsStatementModalOpen(false)}
        type="statement"
        statementData={
          statementMode === 'payable'
            ? {
              dealer,
              entries: payableLedgerEntries,
              totalPurchases: totalTakenFromShop,
              totalPaid: totalPaidToShop,
              balance: payableBalance,
              mode: 'payable',
            }
            : {
              dealer,
              entries: ledgerEntries,
              totalPurchases: totalPurchases + totalLoans,
              totalPaid,
              balance,
              mode: 'receivable',
            }
        }
      />
    </div>
  );
};
