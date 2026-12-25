import React from 'react';
import { RotateCcw } from '../icons';
import { Badge, Button } from '../ui';
import { Column } from '../shared/DataTable';
import { ConfirmDeleteButton } from '../shared/ConfirmDeleteButton';
import { DailyRegister, OwnerCapitalEntry } from '../../types';
import { computeDailyProfitLoss } from '../../lib/financialEngine';

type DailyPnLResult = ReturnType<typeof computeDailyProfitLoss>;

export function buildRegisterHistoryColumns(params: {
  todayDate: string;
  expensesEnabled: boolean;
  canViewProfit: boolean;
  canManageRegister: boolean;
  historyPnLByDate: Map<string, DailyPnLResult>;
  getHistoryRowFigures: (r: DailyRegister) => { totalIn: number; totalOut: number; expected: number };
  onSelectDate: (date: string) => void;
  onDeleteRegister: (id: string) => void;
}): Column<DailyRegister>[] {
  const {
    todayDate,
    expensesEnabled,
    canViewProfit,
    canManageRegister,
    historyPnLByDate,
    getHistoryRowFigures,
    onSelectDate,
    onDeleteRegister,
  } = params;

  return [
    {
      key: 'businessDate',
      header: 'Business Date',
      sortable: true,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-mono font-bold text-xs text-[#1b1f1c]">{r.businessDate}</span>
          {r.businessDate === todayDate && (
            <Badge variant="accent" size="sm">
              Today
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'openingCash',
      header: 'Opening',
      align: 'right',
      sortable: true,
      sortValue: (r) => r.openingCash,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums text-[#1b1f1c]">
          Rs. {r.openingCash.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'cashIn',
      header: 'Cash In',
      align: 'right',
      sortable: true,
      sortValue: (r) => getHistoryRowFigures(r).totalIn,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums font-semibold text-[#16a34a]">
          +Rs. {getHistoryRowFigures(r).totalIn.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'cashOut',
      header: expensesEnabled ? 'Out + Exp' : 'Cash Out',
      align: 'right',
      sortable: true,
      sortValue: (r) => getHistoryRowFigures(r).totalOut,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums text-[#dc2626]">
          -Rs. {getHistoryRowFigures(r).totalOut.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'expectedClosingCash',
      header: 'Expected',
      align: 'right',
      sortable: true,
      sortValue: (r) => getHistoryRowFigures(r).expected,
      render: (r) => (
        <span className="font-mono text-xs tabular-nums font-semibold text-[#1b1f1c]">
          Rs. {getHistoryRowFigures(r).expected.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actualClosingCash',
      header: 'Counted',
      align: 'right',
      sortable: true,
      sortValue: (r) => Number(r.actualClosingCash ?? 0),
      render: (r) => (
        <span className="font-mono text-xs tabular-nums font-bold text-[#1b1f1c]">
          {r.actualClosingCash !== null && r.actualClosingCash !== undefined
            ? `Rs. ${r.actualClosingCash.toLocaleString()}`
            : '—'}
        </span>
      ),
    },
    {
      key: 'variance',
      header: 'Variance',
      align: 'right',
      sortable: true,
      sortValue: (r) => Number(r.variance ?? 0),
      render: (r) => {
        if (r.variance === null || r.variance === undefined) {
          return <span className="text-xs text-[#6b7280]">—</span>;
        }
        const color =
          r.variance === 0
            ? 'text-[#16a34a]'
            : r.variance > 0
              ? 'text-[#0284c7]'
              : 'text-[#dc2626]';
        return (
          <span className={`font-mono text-xs tabular-nums font-bold ${color}`}>
            {r.variance > 0 ? '+' : ''}
            Rs. {r.variance.toLocaleString()}
          </span>
        );
      },
    },
    ...(canViewProfit
      ? [
          {
            key: 'netProfit',
            header: 'Net P&L',
            align: 'right' as const,
            sortable: true,
            sortValue: (r: DailyRegister) => historyPnLByDate.get(r.businessDate)?.netProfit ?? 0,
            render: (r: DailyRegister) => {
              const pnl = historyPnLByDate.get(r.businessDate);
              const net = pnl?.netProfit ?? 0;
              const isLoss = net < 0;
              return (
                <span
                  className={`font-mono text-xs tabular-nums font-bold ${
                    isLoss ? 'text-[#dc2626]' : net > 0 ? 'text-[#16a34a]' : 'text-[#6b7280]'
                  }`}
                >
                  {net > 0 ? '+' : net < 0 ? '-' : ''}Rs. {Math.abs(net).toLocaleString()}
                </span>
              );
            },
          },
        ]
      : []),
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      sortable: true,
      render: (r) => (
        <Badge variant={r.status === 'closed' ? 'success' : 'warning'} size="sm">
          {r.status === 'closed' ? 'Closed' : 'Open'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      sortable: false,
      render: (r) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              onSelectDate(r.businessDate);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            View
          </Button>
          {canManageRegister && (
            <ConfirmDeleteButton
              ariaLabel={`Delete register for ${r.businessDate}`}
              onConfirm={() => onDeleteRegister(r.id)}
            />
          )}
        </div>
      ),
    },
  ];
}

export function buildOwnerLedgerColumns(params: {
  selectedDate: string;
  canManageRegister: boolean;
  onReverseEntry: (entry: OwnerCapitalEntry) => void;
  onDeleteEntry: (id: string) => void;
}): Column<OwnerCapitalEntry>[] {
  const { selectedDate, canManageRegister, onReverseEntry, onDeleteEntry } = params;

  return [
    {
      key: 'entryNumber',
      header: 'Voucher #',
      sortable: true,
      render: (o) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-xs text-[#1b1f1c]">{o.entryNumber}</span>
          {o.isReversed && (
            <span className="text-[10px] font-bold uppercase text-[#dc2626]">Reversed</span>
          )}
        </div>
      ),
    },
    {
      key: 'entryDate',
      header: 'Date',
      sortable: true,
      render: (o) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs tabular-nums text-[#6b7280]">{o.entryDate}</span>
          {o.entryDate === selectedDate && (
            <Badge variant="accent" size="sm">
              Selected Day
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: 'entryType',
      header: 'Type',
      sortable: true,
      render: (o) => (
        <Badge variant={o.entryType === 'withdrawal' ? 'warning' : 'success'} size="sm">
          {o.entryType === 'withdrawal' ? 'Profit Withdrawn' : 'Cash Returned'}
        </Badge>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Mode',
      sortable: true,
      render: (o) => (
        <Badge variant="default" size="sm">
          {o.paymentMethod}
        </Badge>
      ),
    },
    {
      key: 'notes',
      header: 'Details / Recorded By',
      sortable: false,
      render: (o) => (
        <div className="min-w-0 max-w-[280px]">
          <p
            className={`text-xs truncate ${
              o.isReversed ? 'line-through text-[#9ca3af]' : 'text-[#1b1f1c]'
            }`}
            title={o.notes || ''}
          >
            {o.isReversed && o.reversalReason ? `Reversed: ${o.reversalReason}` : o.notes || '—'}
          </p>
          <p className="text-[11px] text-[#6b7280] truncate">{o.recordedByName}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortable: true,
      render: (o) => (
        <span
          className={`font-mono font-bold text-xs tabular-nums ${
            o.isReversed
              ? 'line-through text-[#9ca3af]'
              : o.entryType === 'withdrawal'
                ? 'text-[#d97706]'
                : 'text-[#16a34a]'
          }`}
        >
          {o.entryType === 'withdrawal' ? '-' : '+'}Rs. {o.amount.toLocaleString()}
        </span>
      ),
    },
    ...(canManageRegister
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            sortable: false,
            render: (o: OwnerCapitalEntry) => (
              <div
                className="flex items-center justify-end gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                {!o.isReversed && (
                  <Button
                    size="xs"
                    variant="outline"
                    leftIcon={<RotateCcw className="w-3 h-3" />}
                    onClick={() => onReverseEntry(o)}
                  >
                    Reverse
                  </Button>
                )}
                <ConfirmDeleteButton
                  ariaLabel={`Delete owner entry ${o.entryNumber}`}
                  onConfirm={() => onDeleteEntry(o.id)}
                />
              </div>
            ),
          },
        ]
      : []),
  ];
}
