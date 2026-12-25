import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  ArrowDown,
  ArrowUp,
  Printer,
  Wallet,
} from '../components/icons';
import { PageHeader, PageSection } from '../components/ui/PageSection';
import { Button } from '../components/ui/Button';
import { Tabs } from '../components/ui/Tabs';
import {
  DateRangeFilter,
  type DateRangeValue,
  getPresetBounds,
} from '../components/shared/DateRangeFilter';
import { DataTable, Column } from '../components/shared/DataTable';
import { FilterBar } from '../components/shared/FilterBar';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { OwnerCapitalDrawer } from '../components/drawers/OwnerCapitalDrawer';
import { DailyRegister, OwnerCapitalEntry, OwnerCapitalEntryType } from '../types';
import { formatLocalDate } from '../lib/dateUtils';
import {
  computeCumulativeProfitAndOwnerBalance,
  computeDailyProfitLoss,
  computeDayCashBreakdown,
  computeDayOwnerCashMovements,
  computeExpectedClosingCash,
  computeExpensesForDate,
  computeSuggestedCarryForward,
  roundPKR,
} from '../lib/financialEngine';
import { useFeature } from '../hooks/useFeature';
import { BRAND_CONFIG } from '../config/brand';
import {
  canUserViewBranchFinancials,
  isRestrictedBranchStaff,
} from '../config/ownerPortal';
import { DailyRegisterKpiStrip } from '../components/register/DailyRegisterKpiStrip';
import { DailyRegisterProfitSection } from '../components/register/DailyRegisterProfitSection';
import { OwnerCapitalSection } from '../components/register/OwnerCapitalSection';
import { DailyRegisterPrintModal } from '../components/register/DailyRegisterPrintModal';
import { OpenCounterSection } from '../components/register/OpenCounterSection';
import { ActiveShiftClosingSection } from '../components/register/ActiveShiftClosingSection';
import { ClosedShiftSummarySection } from '../components/register/ClosedShiftSummarySection';
import {
  buildOwnerLedgerColumns,
  buildRegisterHistoryColumns,
} from '../components/register/registerTableColumns';

export const DailyRegisterPage: React.FC = () => {
  const {
    dailyRegisters,
    sales,
    payments,
    dealerLoans,
    supplierPayments,
    expenses,
    ownerCapitalEntries,
    products,
    mobileUnits,
    currentUser,
    businessSettings,
    activeShop,
    openDailyRegister,
    updateDailyRegisterOpening,
    closeDailyRegister,
    reopenDailyRegister,
    deleteDailyRegister,
    reverseOwnerCapitalEntry,
    deleteOwnerCapitalEntry,
    setActiveRoute,
  } = useApp();

  const expensesFeat = useFeature('expenses.management');
  const ownerDrawingsFeat = useFeature('cash.owner_drawings');
  const expensesEnabled = expensesFeat.enabled;
  const ownerDrawingsEnabled = ownerDrawingsFeat.enabled;

  const todayDate = formatLocalDate(new Date());
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isOwnerDrawerOpen, setIsOwnerDrawerOpen] = useState(false);
  const [ownerDrawerMode, setOwnerDrawerMode] = useState<OwnerCapitalEntryType>('withdrawal');
  const [ownerEntryToReverse, setOwnerEntryToReverse] = useState<OwnerCapitalEntry | null>(null);
  const [isReversingOwner, setIsReversingOwner] = useState(false);

  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const canViewFinancials = canUserViewBranchFinancials(currentUser.role);
  const showOwnerDrawings = ownerDrawingsEnabled && canViewFinancials;

  const canManageRegister =
    !isStaff &&
    (currentUser.role === 'owner' ||
      (currentUser.role === 'manager' &&
        currentUser.permissionOverrides?.canDeleteOrReverse !== false) ||
      !!currentUser.permissionOverrides?.canDeleteOrReverse);

  const canViewProfit =
    canViewFinancials &&
    (currentUser.role === 'owner' || !!currentUser.permissionOverrides?.canViewProfit);

  const tenantLogoUrl =
    businessSettings.logoUrl || activeShop?.logoUrl || BRAND_CONFIG.logoPrimaryBg;
  const shopDisplayName =
    businessSettings.businessName || activeShop?.shopName || BRAND_CONFIG.name;

  const currentRegister = useMemo(
    () => dailyRegisters.find((r) => r.businessDate === selectedDate) || null,
    [dailyRegisters, selectedDate]
  );

  // Latest closed shift strictly before selectedDate (carries forward Actual Counted Cash)
  const priorClosedRegister = useMemo(() => {
    const priorClosed = dailyRegisters
      .filter((r) => r.status === 'closed' && r.businessDate < selectedDate)
      .sort((a, b) => b.businessDate.localeCompare(a.businessDate));
    return priorClosed[0] || null;
  }, [dailyRegisters, selectedDate]);

  const suggestedCarryForward = useMemo(
    () => computeSuggestedCarryForward(dailyRegisters, selectedDate),
    [dailyRegisters, selectedDate]
  );

  // Form states
  const [openingCashInput, setOpeningCashInput] = useState<string>('');
  const [openingNotesInput, setOpeningNotesInput] = useState<string>('');
  const [cashExpensesInput, setCashExpensesInput] = useState<string>('');
  const [actualClosingInput, setActualClosingInput] = useState<string>('');
  const [closingNotesInput, setClosingNotesInput] = useState<string>('');
  const [isEditingOpening, setIsEditingOpening] = useState(false);
  const [editOpeningInput, setEditOpeningInput] = useState<string>('');
  const [editOpeningNotes, setEditOpeningNotes] = useState<string>('');
  const [activeRegisterTab, setActiveRegisterTab] = useState<'counter' | 'profit' | 'owner' | 'history'>('counter');

  // Compute live transactional metrics for the selected businessDate
  const liveDayMetrics = useMemo(() => {
    const breakdown = computeDayCashBreakdown({
      businessDate: selectedDate,
      payments,
      dealerLoans,
      supplierPayments,
    });
    const dayPayments = payments.filter(
      (p) => !p.isReversed && p.receivedAt && p.receivedAt.startsWith(selectedDate)
    );
    const daySales = sales.filter(
      (s) => !s.isReversed && s.createdAt && s.createdAt.startsWith(selectedDate)
    );
    const totalBilledVolume = daySales.reduce((sum, s) => sum + s.total, 0);
    const creditAddedToday = daySales.reduce(
      (sum, s) => sum + Math.max(0, s.outstandingAmount || 0),
      0
    );

    return {
      ...breakdown,
      totalBilledVolume,
      creditAddedToday,
      billsCount: daySales.length,
      receiptsCount: dayPayments.length,
    };
  }, [payments, dealerLoans, supplierPayments, sales, selectedDate]);

  // Pre-open effect: sync suggestedCarryForward only when day counter isn't opened yet
  useEffect(() => {
    if (!currentRegister) {
      setOpeningCashInput(suggestedCarryForward > 0 ? String(suggestedCarryForward) : '');
      setOpeningNotesInput('');
      setCashExpensesInput('');
      setActualClosingInput('');
      setClosingNotesInput('');
      setIsEditingOpening(false);
    }
  }, [currentRegister, selectedDate, suggestedCarryForward]);

  // Open/Closed register switch effect: never wiped by carry-forward updates
  useEffect(() => {
    if (!currentRegister) return;

    setCashExpensesInput(
      currentRegister.cashExpenses ? String(currentRegister.cashExpenses) : ''
    );
    setClosingNotesInput(currentRegister.closingNotes || '');
    setIsEditingOpening(false);
    setEditOpeningInput(String(currentRegister.openingCash));
    setEditOpeningNotes(currentRegister.openingNotes || '');
    if (currentRegister.status === 'closed') {
      setActualClosingInput(
        String(currentRegister.actualClosingCash ?? currentRegister.expectedClosingCash ?? 0)
      );
    } else {
      setActualClosingInput('');
    }
  }, [currentRegister?.id, currentRegister?.status, selectedDate]);

  const parsedExpenses = expensesEnabled
    ? Math.max(0, roundPKR(Number(cashExpensesInput) || 0))
    : 0;
  const parsedCountedCash = Math.max(0, roundPKR(Number(actualClosingInput) || 0));

  const dayExpenseBreakdown = useMemo(
    () =>
      computeExpensesForDate({
        businessDate: selectedDate,
        expenses,
        dailyRegisters,
        overrideRegisterExpenses: currentRegister
          ? currentRegister.status === 'closed'
            ? currentRegister.cashExpenses
            : parsedExpenses
          : 0,
        expensesEnabled,
      }),
    [selectedDate, expenses, dailyRegisters, currentRegister, parsedExpenses, expensesEnabled]
  );

  const dayOwnerCash = useMemo(
    () =>
      showOwnerDrawings
        ? computeDayOwnerCashMovements(ownerCapitalEntries, selectedDate)
        : { ownerCashAdded: 0, ownerDrawingsCash: 0 },
    [showOwnerDrawings, ownerCapitalEntries, selectedDate]
  );

  const displayCashSales =
    currentRegister?.status === 'closed'
      ? currentRegister.cashSalesTotal
      : liveDayMetrics.cashSalesTotal;
  const displayCashCollections =
    currentRegister?.status === 'closed'
      ? currentRegister.cashPaymentsReceived
      : liveDayMetrics.cashPaymentsReceived;
  const displayCashLoans =
    currentRegister?.status === 'closed'
      ? currentRegister.cashLoansGiven
      : liveDayMetrics.cashLoansGiven;
  const displayCashSupplierPayments =
    currentRegister?.status === 'closed'
      ? Number(currentRegister.cashSupplierPayments ?? 0)
      : liveDayMetrics.cashSupplierPayments;
  const displayExpenses = expensesEnabled ? dayExpenseBreakdown.cashExpensesTotal : 0;
  const displayOwnerCashAdded = showOwnerDrawings
    ? currentRegister?.status === 'closed' && currentRegister.ownerCashAdded !== undefined
      ? Number(currentRegister.ownerCashAdded || 0)
      : dayOwnerCash.ownerCashAdded
    : 0;
  const displayOwnerDrawingsCash = showOwnerDrawings
    ? currentRegister?.status === 'closed' && currentRegister.ownerDrawingsCash !== undefined
      ? Number(currentRegister.ownerDrawingsCash || 0)
      : dayOwnerCash.ownerDrawingsCash
    : 0;

  const openingCashAmount = currentRegister ? currentRegister.openingCash : suggestedCarryForward;
  const expectedDrawerCash =
    currentRegister?.status === 'closed'
      ? currentRegister.expectedClosingCash
      : computeExpectedClosingCash({
          openingCash: openingCashAmount,
          cashSalesTotal: displayCashSales,
          cashPaymentsReceived: displayCashCollections,
          ownerCashAdded: displayOwnerCashAdded,
          cashLoansGiven: displayCashLoans,
          cashSupplierPayments: displayCashSupplierPayments,
          cashExpenses: displayExpenses,
          ownerDrawingsCash: displayOwnerDrawingsCash,
        });

  const liveVariance =
    currentRegister?.status === 'closed'
      ? Number(currentRegister.variance ?? 0)
      : parsedCountedCash - expectedDrawerCash;

  const hasClosedSnapshotDrift =
    currentRegister?.status === 'closed' &&
    (currentRegister.cashSalesTotal !== liveDayMetrics.cashSalesTotal ||
      currentRegister.cashPaymentsReceived !== liveDayMetrics.cashPaymentsReceived ||
      currentRegister.cashLoansGiven !== liveDayMetrics.cashLoansGiven ||
      Number(currentRegister.cashSupplierPayments ?? 0) !== liveDayMetrics.cashSupplierPayments ||
      (expensesEnabled && currentRegister.cashExpenses !== dayExpenseBreakdown.cashExpensesTotal) ||
      (ownerDrawingsEnabled &&
        (Number(currentRegister.ownerCashAdded ?? 0) !== dayOwnerCash.ownerCashAdded ||
          Number(currentRegister.ownerDrawingsCash ?? 0) !== dayOwnerCash.ownerDrawingsCash)));

  const dailyPnL = useMemo(
    () =>
      computeDailyProfitLoss({
        businessDate: selectedDate,
        sales,
        products,
        mobileUnits,
        dailyRegisters,
        expenses,
        expensesEnabled,
        overrideExpenses: currentRegister
          ? currentRegister.status === 'closed'
            ? currentRegister.cashExpenses
            : parsedExpenses
          : 0,
      }),
    [
      selectedDate,
      sales,
      products,
      mobileUnits,
      dailyRegisters,
      expenses,
      expensesEnabled,
      currentRegister,
      parsedExpenses,
    ]
  );

  const cumulativeProfitSummary = useMemo(
    () =>
      computeCumulativeProfitAndOwnerBalance({
        sales,
        products,
        mobileUnits,
        expenses,
        dailyRegisters,
        ownerEntries: ownerCapitalEntries,
        expensesEnabled,
      }),
    [sales, products, mobileUnits, expenses, dailyRegisters, ownerCapitalEntries, expensesEnabled]
  );

  const historyPnLByDate = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeDailyProfitLoss>>();
    if (!canViewProfit || activeRegisterTab !== 'history' || dailyRegisters.length === 0) {
      return map;
    }

    // Single-pass O(S + E + P + M) date-grouped P&L calculation
    const productCostMap = new Map<string, number>();
    for (const p of products) productCostMap.set(p.id, Number(p.purchaseCost || 0));

    const mobileCostMap = new Map<string, number>();
    for (const m of mobileUnits) mobileCostMap.set(m.id, Number(m.purchaseCost || 0));

    const salesByDate = new Map<
      string,
      { grossRevenue: number; discounts: number; netRevenue: number; cogs: number; salesCount: number }
    >();
    for (const s of sales) {
      if (s.isReversed) continue;
      const dateStr = (s.createdAt || '').slice(0, 10);
      if (!dateStr) continue;
      let bucket = salesByDate.get(dateStr);
      if (!bucket) {
        bucket = { grossRevenue: 0, discounts: 0, netRevenue: 0, cogs: 0, salesCount: 0 };
        salesByDate.set(dateStr, bucket);
      }
      bucket.grossRevenue += Number(s.subtotal || s.total || 0);
      bucket.discounts += Number(s.discount || 0);
      bucket.netRevenue += Number(s.total || 0);
      bucket.salesCount += 1;
      for (const item of s.items || []) {
        if (item.mobileUnitIds && item.mobileUnitIds.length > 0) {
          for (const uid of item.mobileUnitIds) {
            bucket.cogs += mobileCostMap.get(uid) ?? productCostMap.get(item.productId) ?? 0;
          }
        } else {
          bucket.cogs += (productCostMap.get(item.productId) ?? 0) * (Number(item.quantity) || 0);
        }
      }
    }

    const expensesByDate = new Map<string, { total: number; cash: number; nonCash: number }>();
    if (expensesEnabled) {
      for (const e of expenses) {
        if (e.isReversed) continue;
        const amt = Number(e.amount || 0);
        let eb = expensesByDate.get(e.expenseDate);
        if (!eb) {
          eb = { total: 0, cash: 0, nonCash: 0 };
          expensesByDate.set(e.expenseDate, eb);
        }
        eb.total += amt;
        if (e.paymentMethod === 'Cash') eb.cash += amt;
        else eb.nonCash += amt;
      }
    }

    for (const r of dailyRegisters) {
      const sAgg = salesByDate.get(r.businessDate) || {
        grossRevenue: 0,
        discounts: 0,
        netRevenue: 0,
        cogs: 0,
        salesCount: 0,
      };
      const grossProfit = sAgg.netRevenue - sAgg.cogs;
      const eAgg = expensesByDate.get(r.businessDate);
      const totalExp = expensesEnabled ? (eAgg ? eAgg.total : r.cashExpenses ?? 0) : 0;
      const cashExp = expensesEnabled ? (eAgg ? eAgg.cash : r.cashExpenses ?? 0) : 0;
      const nonCashExp = expensesEnabled ? (eAgg ? eAgg.nonCash : 0) : 0;
      const netProfit = grossProfit - totalExp;
      const grossMarginPct =
        sAgg.netRevenue > 0 ? Math.round((grossProfit / sAgg.netRevenue) * 1000) / 10 : 0;
      const netMarginPct =
        sAgg.netRevenue > 0 ? Math.round((netProfit / sAgg.netRevenue) * 1000) / 10 : 0;
      map.set(r.businessDate, {
        businessDate: r.businessDate,
        salesCount: sAgg.salesCount,
        grossRevenue: sAgg.grossRevenue,
        discounts: sAgg.discounts,
        netRevenue: sAgg.netRevenue,
        cogs: sAgg.cogs,
        grossProfit,
        expenses: totalExp,
        cashExpenses: cashExp,
        nonCashExpenses: nonCashExp,
        netProfit,
        grossMarginPct,
        netMarginPct,
        isLoss: netProfit < 0,
        billBreakdown: [],
      });
    }
    return map;
  }, [canViewProfit, activeRegisterTab, dailyRegisters, sales, products, mobileUnits, expenses, expensesEnabled]);

  const sortedOwnerEntries = useMemo(
    () =>
      [...ownerCapitalEntries].sort((a, b) => {
        const diff = b.entryDate.localeCompare(a.entryDate);
        if (diff !== 0) return diff;
        return b.recordedAt.localeCompare(a.recordedAt);
      }),
    [ownerCapitalEntries]
  );

  const openOwnerCapitalDrawer = (mode: OwnerCapitalEntryType) => {
    setOwnerDrawerMode(mode);
    setIsOwnerDrawerOpen(true);
  };

  const handleConfirmReverseOwnerEntry = (reason?: string) => {
    if (!ownerEntryToReverse) return;
    setIsReversingOwner(true);
    reverseOwnerCapitalEntry(ownerEntryToReverse.id, reason || 'Incorrect owner capital entry');
    setIsReversingOwner(false);
    setOwnerEntryToReverse(null);
  };

  const handleOpenCounter = (e: React.FormEvent) => {
    e.preventDefault();
    const openingAmount = Math.max(0, Number(openingCashInput) || 0);
    openDailyRegister({
      businessDate: selectedDate,
      openingCash: openingAmount,
      openingNotes: openingNotesInput.trim(),
    });
  };

  const handleCloseCounter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentRegister) return;
    closeDailyRegister(currentRegister.id, {
      cashExpenses: parsedExpenses,
      actualClosingCash: parsedCountedCash,
      closingNotes: closingNotesInput.trim(),
    });
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...dailyRegisters]
      .filter((r) => {
        const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
        const matchesQuery =
          !q ||
          r.businessDate.toLowerCase().includes(q) ||
          r.openedByName.toLowerCase().includes(q) ||
          (r.closedByName && r.closedByName.toLowerCase().includes(q)) ||
          (r.openingNotes && r.openingNotes.toLowerCase().includes(q)) ||
          (r.closingNotes && r.closingNotes.toLowerCase().includes(q));
        return matchesStatus && matchesQuery;
      })
      .sort((a, b) => b.businessDate.localeCompare(a.businessDate));
  }, [dailyRegisters, searchQuery, statusFilter]);

  const getHistoryRowFigures = useMemo(() => {
    return (r: DailyRegister) => {
      const rowExp = computeExpensesForDate({
        businessDate: r.businessDate,
        expenses,
        overrideRegisterExpenses: r.cashExpenses,
        expensesEnabled,
      }).cashExpensesTotal;
      const liveRowOwner = showOwnerDrawings
        ? computeDayOwnerCashMovements(ownerCapitalEntries, r.businessDate)
        : { ownerCashAdded: 0, ownerDrawingsCash: 0 };
      const rowOwnerAdded =
        r.status === 'closed' && r.ownerCashAdded !== undefined
          ? (showOwnerDrawings ? Number(r.ownerCashAdded || 0) : 0)
          : liveRowOwner.ownerCashAdded;
      const rowOwnerDrawings =
        r.status === 'closed' && r.ownerDrawingsCash !== undefined
          ? (showOwnerDrawings ? Number(r.ownerDrawingsCash || 0) : 0)
          : liveRowOwner.ownerDrawingsCash;
      const totalIn = r.cashSalesTotal + r.cashPaymentsReceived + rowOwnerAdded;
      const totalOut =
        r.cashLoansGiven + Number(r.cashSupplierPayments ?? 0) + rowExp + rowOwnerDrawings;
      const expected =
        r.status === 'closed'
          ? r.expectedClosingCash
          : r.openingCash + totalIn - totalOut;
      return { totalIn, totalOut, expected };
    };
  }, [expenses, ownerCapitalEntries, expensesEnabled, showOwnerDrawings]);

  const historyColumns: Column<DailyRegister>[] = useMemo(
    () =>
      buildRegisterHistoryColumns({
        todayDate,
        expensesEnabled,
        canViewProfit,
        canManageRegister,
        historyPnLByDate,
        getHistoryRowFigures,
        onSelectDate: setSelectedDate,
        onDeleteRegister: deleteDailyRegister,
      }),
    [
      todayDate,
      canManageRegister,
      deleteDailyRegister,
      canViewProfit,
      historyPnLByDate,
      expensesEnabled,
      getHistoryRowFigures,
    ]
  );

  const ownerLedgerColumns: Column<OwnerCapitalEntry>[] = useMemo(
    () =>
      buildOwnerLedgerColumns({
        selectedDate,
        canManageRegister,
        onReverseEntry: setOwnerEntryToReverse,
        onDeleteEntry: deleteOwnerCapitalEntry,
      }),
    [selectedDate, canManageRegister, deleteOwnerCapitalEntry]
  );

  const yesterdayDate = useMemo(() => getPresetBounds('yesterday').startDate, []);
  const dateFilterValue: DateRangeValue = useMemo(() => {
    if (selectedDate === todayDate) {
      return { preset: 'today', startDate: todayDate, endDate: todayDate };
    }
    if (selectedDate === yesterdayDate) {
      return { preset: 'yesterday', startDate: yesterdayDate, endDate: yesterdayDate };
    }
    return { preset: 'custom', startDate: selectedDate, endDate: selectedDate };
  }, [selectedDate, todayDate, yesterdayDate]);

  const handleDateFilterChange = (val: DateRangeValue) => {
    if (val.preset === 'today') {
      setSelectedDate(todayDate);
      return;
    }
    if (val.preset === 'yesterday') {
      setSelectedDate(yesterdayDate);
      return;
    }
    if (val.preset === 'custom') {
      setSelectedDate(val.startDate || val.endDate || todayDate);
      return;
    }
    const bounds = getPresetBounds(val.preset);
    setSelectedDate(bounds.endDate || todayDate);
  };

  return (
    <div className="space-y-5">
      <div className="no-print space-y-5">
        <PageHeader
          title="Daily Opening & Closing"
          actions={
            <>
              <DateRangeFilter
                value={dateFilterValue}
                onChange={handleDateFilterChange}
                align="right"
                showAllOption={false}
              />
              {selectedDate !== todayDate && (
                <Button size="sm" variant="outline" onClick={() => setSelectedDate(todayDate)}>
                  Jump to Today
                </Button>
              )}
              {ownerDrawingsEnabled && canManageRegister && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<ArrowUp className="w-4 h-4 text-[#d97706]" />}
                    onClick={() => openOwnerCapitalDrawer('withdrawal')}
                  >
                    Withdraw Profit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<ArrowDown className="w-4 h-4 text-[#16a34a]" />}
                    onClick={() => openOwnerCapitalDrawer('deposit')}
                  >
                    Return / Add Cash
                  </Button>
                </>
              )}
              {expensesEnabled && (
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<Wallet className="w-4 h-4 text-[#dc2626]" />}
                  onClick={() => setActiveRoute('/expenses')}
                >
                  Expenses
                </Button>
              )}
              {currentRegister && (
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Printer className="w-4 h-4 text-primary" />}
                  onClick={() => setIsPrintModalOpen(true)}
                >
                  Print A4 Summary
                </Button>
              )}
            </>
          }
        />

        {/* Top KPI Summary Row */}
        <DailyRegisterKpiStrip
          selectedDate={selectedDate}
          currentRegister={currentRegister}
          suggestedCarryForward={suggestedCarryForward}
          isEditingOpening={isEditingOpening}
          onStartEditOpening={() => {
            if (!currentRegister) return;
            setEditOpeningInput(String(currentRegister.openingCash));
            setEditOpeningNotes(currentRegister.openingNotes || '');
            setIsEditingOpening(true);
          }}
          displayCashSales={displayCashSales}
          displayCashCollections={displayCashCollections}
          displayOwnerCashAdded={displayOwnerCashAdded}
          displayCashLoans={displayCashLoans}
          displayCashSupplierPayments={displayCashSupplierPayments}
          displayExpenses={displayExpenses}
          displayOwnerDrawingsCash={displayOwnerDrawingsCash}
          expectedDrawerCash={expectedDrawerCash}
          digitalAndBankTotal={liveDayMetrics.digitalAndBankTotal}
          expensesEnabled={expensesEnabled}
          ownerDrawingsEnabled={showOwnerDrawings}
        />

        {/* Clean Section Tabs so screen stays uncluttered */}
        <Tabs
          autoSelectAbove={10}
          selectOnMobile
          ariaLabel="Daily Register Sections"
          activeTab={activeRegisterTab}
          onChange={(next) =>
            setActiveRegisterTab(next as 'counter' | 'profit' | 'owner' | 'history')
          }
          tabs={[
            { id: 'counter', label: 'Counter' },
            ...(canViewProfit ? [{ id: 'profit', label: 'Daily Profit' }] : []),
            ...(showOwnerDrawings && canViewProfit
              ? [{ id: 'owner', label: 'Owner Cash' }]
              : []),
            { id: 'history', label: 'History', count: filteredHistory.length },
          ]}
        />

        {/* Tab 1: Counter Open / Close & Cash + Wallet Breakdown */}
        {activeRegisterTab === 'counter' && (!currentRegister ? (
          <OpenCounterSection
            selectedDate={selectedDate}
            openingCashInput={openingCashInput}
            onOpeningCashChange={setOpeningCashInput}
            openingNotesInput={openingNotesInput}
            onOpeningNotesChange={setOpeningNotesInput}
            priorClosedRegister={priorClosedRegister}
            suggestedCarryForward={suggestedCarryForward}
            onOpenCounter={handleOpenCounter}
            liveDayMetrics={liveDayMetrics}
            expensesEnabled={expensesEnabled}
            ownerDrawingsEnabled={showOwnerDrawings}
            canViewFinancials={canViewFinancials}
            dayCashExpensesTotal={dayExpenseBreakdown.cashExpensesTotal}
            dayOwnerCash={dayOwnerCash}
          />
        ) : currentRegister.status === 'open' ? (
          <ActiveShiftClosingSection
            selectedDate={selectedDate}
            currentRegister={currentRegister}
            priorClosedRegister={priorClosedRegister}
            suggestedCarryForward={suggestedCarryForward}
            isEditingOpening={isEditingOpening}
            onToggleEditOpening={() => {
              setEditOpeningInput(String(currentRegister.openingCash));
              setEditOpeningNotes(currentRegister.openingNotes || '');
              setIsEditingOpening((prev) => !prev);
            }}
            editOpeningInput={editOpeningInput}
            onEditOpeningInputChange={setEditOpeningInput}
            editOpeningNotes={editOpeningNotes}
            onEditOpeningNotesChange={setEditOpeningNotes}
            onUpdateOpening={(params) => updateDailyRegisterOpening(currentRegister.id, params)}
            expensesEnabled={expensesEnabled}
            ownerDrawingsEnabled={showOwnerDrawings}
            canViewFinancials={canViewFinancials}
            standaloneCashExpenses={dayExpenseBreakdown.standaloneCashExpenses}
            registerExtraCashExpenses={dayExpenseBreakdown.registerExtraCashExpenses}
            cashExpensesInput={cashExpensesInput}
            onCashExpensesChange={setCashExpensesInput}
            actualClosingInput={actualClosingInput}
            onActualClosingChange={setActualClosingInput}
            closingNotesInput={closingNotesInput}
            onClosingNotesChange={setClosingNotesInput}
            expectedDrawerCash={expectedDrawerCash}
            liveVariance={liveVariance}
            displayCashSales={displayCashSales}
            displayCashCollections={displayCashCollections}
            displayOwnerCashAdded={displayOwnerCashAdded}
            displayCashLoans={displayCashLoans}
            displayCashSupplierPayments={displayCashSupplierPayments}
            displayExpenses={displayExpenses}
            displayOwnerDrawingsCash={displayOwnerDrawingsCash}
            digitalAndBankTotal={liveDayMetrics.digitalAndBankTotal}
            methodBreakdown={liveDayMetrics.methodBreakdown}
            externalCashSupplierPayments={liveDayMetrics.externalCashSupplierPayments}
            billsCount={liveDayMetrics.billsCount}
            totalBilledVolume={liveDayMetrics.totalBilledVolume}
            onNavigateExpenses={() => setActiveRoute('/expenses')}
            onCloseCounter={handleCloseCounter}
          />
        ) : (
          <ClosedShiftSummarySection
            currentRegister={currentRegister}
            canManageRegister={canManageRegister}
            hasClosedSnapshotDrift={hasClosedSnapshotDrift}
            liveSupplierCashPayments={liveDayMetrics.cashSupplierPayments}
            expensesEnabled={expensesEnabled}
            ownerDrawingsEnabled={showOwnerDrawings}
            displayExpenses={displayExpenses}
            displayOwnerCashAdded={displayOwnerCashAdded}
            displayOwnerDrawingsCash={displayOwnerDrawingsCash}
            onReopen={() => reopenDailyRegister(currentRegister.id)}
            onOpenPrintModal={() => setIsPrintModalOpen(true)}
          />
        ))}

        {/* Tab 2: Daily Profit */}
        {activeRegisterTab === 'profit' && canViewProfit && (
          <DailyRegisterProfitSection
            selectedDate={selectedDate}
            dailyPnL={dailyPnL}
            expensesEnabled={expensesEnabled}
          />
        )}

        {/* Tab 3: Owner Cash */}
        {activeRegisterTab === 'owner' && ownerDrawingsEnabled && canViewProfit && (
          <OwnerCapitalSection
            canManageRegister={canManageRegister}
            onOpenOwnerCapitalDrawer={openOwnerCapitalDrawer}
            cumulativeProfitSummary={cumulativeProfitSummary}
            ownerLedgerColumns={ownerLedgerColumns}
            sortedOwnerEntries={sortedOwnerEntries}
          />
        )}

        {/* Tab 4: Daily Closing History */}
        {activeRegisterTab === 'history' && (
          <PageSection title="Daily Closing History">
          <div className="space-y-4">
            <FilterBar
              searchPlaceholder="Search date, cashier, notes..."
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              filters={[
                {
                  key: 'status',
                  label: 'Status',
                  value: statusFilter,
                  onChange: setStatusFilter,
                  options: [
                    { label: 'All Days', value: 'all' },
                    { label: 'Open', value: 'open' },
                    { label: 'Closed', value: 'closed' },
                  ],
                },
              ]}
            />

            <DataTable
              columns={historyColumns}
              data={filteredHistory}
              keyExtractor={(r) => r.id}
              emptyTitle="No daily registers recorded yet"
              emptyDescription="Open today's counter above to start tracking daily opening and closing cash."
              onRowClick={(r) => {
                setSelectedDate(r.businessDate);
                setActiveRegisterTab('counter');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          </div>
        </PageSection>
        )}
      </div>

      {/* A4 Print Summary Modal (same A4 design language as PrintInvoiceModal) */}
      {isPrintModalOpen && currentRegister && (
        <DailyRegisterPrintModal
          currentRegister={currentRegister}
          onClose={() => setIsPrintModalOpen(false)}
          tenantLogoUrl={tenantLogoUrl}
          shopDisplayName={shopDisplayName}
          businessSettings={businessSettings}
          displayCashSales={displayCashSales}
          displayCashCollections={displayCashCollections}
          displayOwnerCashAdded={displayOwnerCashAdded}
          displayCashLoans={displayCashLoans}
          displayCashSupplierPayments={displayCashSupplierPayments}
          displayExpenses={displayExpenses}
          displayOwnerDrawingsCash={displayOwnerDrawingsCash}
          digitalAndBankTotal={liveDayMetrics.digitalAndBankTotal}
          billsCount={liveDayMetrics.billsCount}
          totalBilledVolume={liveDayMetrics.totalBilledVolume}
          creditAddedToday={liveDayMetrics.creditAddedToday}
          expectedDrawerCash={expectedDrawerCash}
          parsedCountedCash={parsedCountedCash}
          liveVariance={liveVariance}
          expensesEnabled={expensesEnabled}
          ownerDrawingsEnabled={showOwnerDrawings}
          canViewFinancials={canViewFinancials}
          canViewProfit={canViewProfit}
          dailyPnL={dailyPnL}
        />
      )}
      {isOwnerDrawerOpen && ownerDrawingsEnabled && (
        <OwnerCapitalDrawer
          isOpen={isOwnerDrawerOpen}
          onClose={() => setIsOwnerDrawerOpen(false)}
          initialMode={ownerDrawerMode}
          defaultDate={selectedDate}
          showProfitMetrics={canViewProfit}
          netProfitEarned={cumulativeProfitSummary.netProfitEarned}
          netWithdrawn={cumulativeProfitSummary.netOwnerWithdrawn}
          availableRetainedProfit={cumulativeProfitSummary.availableRetainedProfit}
        />
      )}

      <ConfirmDialog
        isOpen={!!ownerEntryToReverse}
        onClose={() => setOwnerEntryToReverse(null)}
        onConfirm={handleConfirmReverseOwnerEntry}
        title="Reverse Owner Entry"
        message={
          ownerEntryToReverse
            ? `Reverse ${ownerEntryToReverse.entryNumber} (${ownerEntryToReverse.entryType === 'withdrawal' ? 'Profit Withdrawn' : 'Cash Returned'} of Rs. ${ownerEntryToReverse.amount.toLocaleString()})? Daily Closing Cash Drawer & Retained Profit will adjust automatically.`
            : ''
        }
        confirmLabel="Reverse Entry"
        confirmVariant="destructive"
        requireReason={true}
        reasonPlaceholder="e.g. Entered wrong cash amount or duplicate entry..."
        isLoading={isReversingOwner}
      />
    </div>
  );
};
