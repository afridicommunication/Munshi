import React from 'react';
import { RotateCcw } from '../icons';
import { Button } from '../ui';
import { Column } from '../shared/DataTable';
import { ConfirmDeleteButton } from '../shared/ConfirmDeleteButton';
import { PaymentMethodBadge } from '../shared/PaymentMethodBadge';
import { StatusBadge } from '../shared/StatusBadge';
import {
  formatPaymentBreakdownDetail,
  formatPaymentBreakdownShort,
} from '../../lib/financialEngine';
import {
  DealerLoan,
  LedgerEntry,
  Payment,
  Sale,
  SupplierPayment,
  SupplierPurchase,
} from '../../types';
import { DealerReversalTarget } from './DealerReversalModal';

function makeLedgerBaseColumns(
  getTypeMeta: (entry: LedgerEntry) => { label: string; cls: string }
): Column<LedgerEntry>[] {
  return [
    {
      key: 'date',
      header: 'Date',
      sortable: true,
      render: (entry) => (
        <span className="text-xs font-mono tabular-nums text-[#6b7280]">{entry.date}</span>
      ),
    },
    {
      key: 'referenceNumber',
      header: 'Ref #',
      sortable: true,
      render: (entry) => {
        const typeMeta = getTypeMeta(entry);
        return (
          <div className="flex flex-col">
            <span className="font-mono font-bold text-xs text-[#1b1f1c]">
              {entry.referenceNumber || '—'}
            </span>
            <span className={`text-[10px] font-semibold uppercase tracking-wide ${typeMeta.cls}`}>
              {typeMeta.label}
            </span>
          </div>
        );
      },
    },
    {
      key: 'description',
      header: 'Details',
      sortable: true,
      render: (entry) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-xs text-[#1b1f1c]">{entry.description}</div>
          <div className="text-[10px] text-[#6b7280]">{entry.performedBy}</div>
        </div>
      ),
    },
  ];
}

export function buildReceivableLedgerColumns(): Column<LedgerEntry>[] {
  return [
    ...makeLedgerBaseColumns((entry) =>
      entry.type === 'loan'
        ? { label: 'Loan', cls: 'text-[#b45309]' }
        : entry.type === 'payment'
          ? { label: 'Payment', cls: 'text-[#15803d]' }
          : entry.type === 'reversal'
            ? { label: 'Reversal', cls: 'text-[#6b7280]' }
            : { label: 'Sale', cls: 'text-[#1b1f1c]' }
    ),
    {
      key: 'debit',
      header: 'Added (+)',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.debit,
      render: (entry) =>
        entry.debit > 0 ? (
          <span
            className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
              entry.type === 'loan' ? 'text-[#b45309]' : 'text-[#dc2626]'
            }`}
          >
            +Rs. {entry.debit.toLocaleString()}
          </span>
        ) : (
          <span className="text-[#9ca3af]">—</span>
        ),
    },
    {
      key: 'credit',
      header: 'Received (-)',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.credit,
      render: (entry) =>
        entry.credit > 0 ? (
          <span className="font-bold font-mono tabular-nums text-xs text-[#16a34a] whitespace-nowrap">
            -Rs. {entry.credit.toLocaleString()}
          </span>
        ) : (
          <span className="text-[#9ca3af]">—</span>
        ),
    },
    {
      key: 'runningBalance',
      header: 'Balance',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.runningBalance,
      render: (entry) => (
        <span
          className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
            entry.runningBalance > 0 ? 'text-[#1b1f1c]' : 'text-[#16a34a]'
          }`}
        >
          Rs. {entry.runningBalance.toLocaleString()}
        </span>
      ),
    },
  ];
}

export function buildPayableLedgerColumns(): Column<LedgerEntry>[] {
  return [
    ...makeLedgerBaseColumns((entry) =>
      entry.type === 'supplier_purchase'
        ? { label: 'Stock Taken', cls: 'text-[#b45309]' }
        : entry.type === 'supplier_payment'
          ? { label: 'Paid Shop', cls: 'text-[#15803d]' }
          : { label: 'Reversal', cls: 'text-[#6b7280]' }
    ),
    {
      key: 'credit',
      header: 'Taken (+Owe)',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.credit,
      render: (entry) =>
        entry.credit > 0 ? (
          <span className="font-bold font-mono tabular-nums text-xs text-[#b45309] whitespace-nowrap">
            +Rs. {entry.credit.toLocaleString()}
          </span>
        ) : (
          <span className="text-[#9ca3af]">—</span>
        ),
    },
    {
      key: 'debit',
      header: 'Paid (-Owe)',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.debit,
      render: (entry) =>
        entry.debit > 0 ? (
          <span className="font-bold font-mono tabular-nums text-xs text-[#16a34a] whitespace-nowrap">
            -Rs. {entry.debit.toLocaleString()}
          </span>
        ) : (
          <span className="text-[#9ca3af]">—</span>
        ),
    },
    {
      key: 'runningBalance',
      header: 'Balance Owed',
      align: 'right',
      sortable: true,
      sortValue: (entry) => entry.runningBalance,
      render: (entry) => (
        <span
          className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
            entry.runningBalance > 0 ? 'text-[#b45309]' : 'text-[#16a34a]'
          }`}
        >
          Rs. {entry.runningBalance.toLocaleString()}
        </span>
      ),
    },
  ];
}

export function buildDealerInvoiceColumns(
  canReverse: boolean,
  onDeleteSale: (id: string) => void
): Column<Sale>[] {
  return [
    {
      key: 'invoiceNumber',
      header: 'Bill #',
      sortable: true,
      render: (s) => (
        <div>
          <div className="font-bold font-mono text-xs text-[#1b1f1c]">{s.invoiceNumber}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">{s.createdAt.split(' ')[0]}</div>
          {(s.customerName || s.customerPhone) && (
            <div className="text-[10px] text-[#1b1f1c] font-medium mt-0.5 truncate max-w-[210px]">
              {s.customerName || 'Walk-in'}
              {s.customerPhone ? <span className="font-mono text-[#4b5563]"> · {s.customerPhone}</span> : null}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Items',
      sortable: true,
      sortValue: (s) => s.items.reduce((sum, i) => sum + i.quantity, 0),
      render: (s) => (
        <span className="text-xs font-mono tabular-nums text-[#4b5563]">
          {s.items.length} ({s.items.reduce((sum, i) => sum + i.quantity, 0)} pcs)
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.total,
      render: (s) => (
        <div>
          <span className="font-bold font-mono tabular-nums text-xs text-[#1b1f1c] whitespace-nowrap">
            Rs. {s.total.toLocaleString()}
          </span>
          {s.amountPaid > 0 && (
            <div className="text-[10px] text-[#047857] font-mono">
              {formatPaymentBreakdownShort(s.paymentMethod, s.paymentBreakdown)}
              {(s.paymentBreakdown?.length || 0) >= 2
                ? ` · ${formatPaymentBreakdownDetail(s.paymentMethod, s.paymentBreakdown)}`
                : ''}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'outstandingAmount',
      header: 'Due',
      align: 'right',
      sortable: true,
      sortValue: (s) => s.outstandingAmount,
      render: (s) => (
        <span className="font-bold font-mono tabular-nums text-xs text-[#dc2626] whitespace-nowrap">
          Rs. {s.outstandingAmount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      sortable: true,
      sortValue: (s) => (s.isReversed ? 'reversed' : s.status),
      render: (s) => <StatusBadge status={s.isReversed ? 'reversed' : s.status} />,
    },
    ...(canReverse
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            sortable: false,
            render: (s: Sale) => (
              <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                <ConfirmDeleteButton
                  ariaLabel={`Delete ${s.invoiceNumber}`}
                  onConfirm={() => onDeleteSale(s.id)}
                />
              </div>
            ),
          },
        ]
      : []),
  ];
}

export function buildDealerLoanColumns(params: {
  canReverse: boolean;
  onReverse: (target: DealerReversalTarget) => void;
  onDeleteLoan: (id: string) => void;
}): Column<DealerLoan>[] {
  const { canReverse, onReverse, onDeleteLoan } = params;
  return [
    {
      key: 'loanNumber',
      header: 'Loan #',
      sortable: true,
      render: (l) => (
        <div>
          <div className="font-bold font-mono text-xs text-[#1b1f1c]">{l.loanNumber}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">{l.givenAt}</div>
        </div>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Method',
      sortable: true,
      render: (l) => (
        <div>
          <div className="font-semibold text-xs text-[#1b1f1c]">{l.paymentMethod}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">
            {l.referenceNumber || '—'}
            {l.dueDate ? ` · Due ${l.dueDate}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'notes',
      header: 'Notes',
      sortable: true,
      render: (l) => (
        <div className="text-xs text-[#4b5563] max-w-[260px]">
          <div>{l.notes || 'Cash loan'}</div>
          {l.isReversed && (
            <div className="text-[10px] text-[#dc2626] mt-0.5">Reversed: {l.reversalReason}</div>
          )}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortable: true,
      sortValue: (l) => l.amount,
      render: (l) => (
        <span
          className={`font-bold font-mono tabular-nums text-xs whitespace-nowrap ${
            l.isReversed ? 'line-through text-[#9ca3af]' : 'text-[#b45309]'
          }`}
        >
          +Rs. {l.amount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Status',
      align: 'right',
      sortable: false,
      render: (l) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          {l.isReversed ? (
            <StatusBadge status="reversed" />
          ) : canReverse ? (
            <Button
              variant="danger"
              size="xs"
              onClick={() => onReverse({ kind: 'loan', item: l })}
              leftIcon={<RotateCcw className="w-3 h-3" />}
            >
              Reverse
            </Button>
          ) : (
            <span className="text-xs font-semibold text-[#b45309]">Active</span>
          )}
          {canReverse && (
            <ConfirmDeleteButton
              ariaLabel={`Delete ${l.loanNumber}`}
              onConfirm={() => onDeleteLoan(l.id)}
            />
          )}
        </div>
      ),
    },
  ];
}

export function buildDealerPaymentColumns(
  canReverse: boolean,
  onDeletePayment: (id: string) => void
): Column<Payment>[] {
  return [
    {
      key: 'paymentNumber',
      header: 'Receipt #',
      sortable: true,
      render: (p) => (
        <div>
          <div className="font-bold font-mono text-xs text-[#1b1f1c]">{p.paymentNumber}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">{p.receivedAt.split(' ')[0]}</div>
        </div>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Method',
      sortable: true,
      render: (p) => (
        <PaymentMethodBadge
          paymentMethod={p.paymentMethod}
          paymentBreakdown={p.paymentBreakdown}
          referenceNumber={p.referenceNumber}
          showEmptyRefDash
        />
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortable: true,
      sortValue: (p) => p.amount,
      render: (p) => (
        <span className="font-bold font-mono tabular-nums text-xs text-[#16a34a] whitespace-nowrap">
          Rs. {p.amount.toLocaleString()}
        </span>
      ),
    },
    ...(canReverse
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            sortable: false,
            render: (p: Payment) => (
              <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                <ConfirmDeleteButton
                  ariaLabel={`Delete ${p.paymentNumber}`}
                  onConfirm={() => onDeletePayment(p.id)}
                />
              </div>
            ),
          },
        ]
      : []),
  ];
}

export function buildSupplierPurchaseColumns(params: {
  canReverse: boolean;
  onReverse: (target: DealerReversalTarget) => void;
  onDeletePurchase: (id: string) => void;
}): Column<SupplierPurchase>[] {
  const { canReverse, onReverse, onDeletePurchase } = params;
  return [
    {
      key: 'purchaseNumber',
      header: 'Bill #',
      sortable: true,
      render: (p) => (
        <div>
          <div className="font-bold font-mono text-xs text-[#1b1f1c]">{p.purchaseNumber}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">
            {p.purchasedAt.split(' ')[0]}
            {p.lotNumber ? ` · ${p.lotNumber}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'itemsSummary',
      header: 'Details',
      render: (p) => (
        <div className="text-xs text-[#1b1f1c] max-w-[240px]">
          <div className="font-medium truncate">{p.itemsSummary || p.notes || 'Stock taken from shop'}</div>
          <div className="text-[10px] text-[#6b7280]">{p.recordedByName}</div>
        </div>
      ),
    },
    {
      key: 'totalAmount',
      header: 'Taken',
      align: 'right',
      sortable: true,
      render: (p) => (
        <span className="font-bold font-mono text-xs text-[#1b1f1c]">
          Rs. {p.totalAmount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'amountPaid',
      header: 'Paid',
      align: 'right',
      sortable: true,
      render: (p) => (
        <div>
          <span className="font-bold font-mono text-xs text-[#16a34a]">
            Rs. {p.amountPaid.toLocaleString()}
          </span>
          {p.amountPaid > 0 && (
            <PaymentMethodBadge
              paymentMethod={p.paymentMethod}
              paymentBreakdown={p.paymentBreakdown}
              compact
            />
          )}
        </div>
      ),
    },
    {
      key: 'balanceOwed',
      header: 'We Owe',
      align: 'right',
      sortable: true,
      render: (p) => (
        <span
          className={`font-bold font-mono text-xs ${
            p.balanceOwed > 0 && !p.isReversed ? 'text-[#b45309]' : 'text-[#16a34a]'
          }`}
        >
          Rs. {p.balanceOwed.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) =>
        p.isReversed ? (
          <StatusBadge status="reversed" />
        ) : (
          <StatusBadge status={p.status === 'unpaid' ? 'outstanding' : p.status} />
        ),
    },
    ...(canReverse
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (p: SupplierPurchase) => (
              <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {!p.isReversed && (
                  <Button
                    variant="danger"
                    size="xs"
                    onClick={() => onReverse({ kind: 'purchase', item: p })}
                    leftIcon={<RotateCcw className="w-3 h-3" />}
                  >
                    Reverse
                  </Button>
                )}
                <ConfirmDeleteButton
                  ariaLabel={`Delete ${p.purchaseNumber}`}
                  onConfirm={() => onDeletePurchase(p.id)}
                />
              </div>
            ),
          },
        ]
      : []),
  ];
}

export function buildSupplierPaymentColumns(params: {
  canReverse: boolean;
  onReverse: (target: DealerReversalTarget) => void;
  onDeleteSupplierPayment: (id: string) => void;
}): Column<SupplierPayment>[] {
  const { canReverse, onReverse, onDeleteSupplierPayment } = params;
  return [
    {
      key: 'paymentNumber',
      header: 'Voucher #',
      sortable: true,
      render: (p) => (
        <div>
          <div className="font-bold font-mono text-xs text-[#1b1f1c]">{p.paymentNumber}</div>
          <div className="text-[10px] text-[#6b7280] font-mono">{p.paidAt.split(' ')[0]}</div>
        </div>
      ),
    },
    {
      key: 'paymentMethod',
      header: 'Method',
      render: (p) => (
        <PaymentMethodBadge
          paymentMethod={p.paymentMethod}
          paymentBreakdown={p.paymentBreakdown}
          amount={p.amount}
          cashSource={p.cashSource}
          showCashSource
          referenceNumber={p.referenceNumber}
          showEmptyRefDash
        />
      ),
    },
    {
      key: 'amount',
      header: 'Paid to Shop',
      align: 'right',
      sortable: true,
      render: (p) => (
        <span className="font-bold font-mono text-xs text-[#16a34a]">
          Rs. {p.amount.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (p) => (p.isReversed ? <StatusBadge status="reversed" /> : <StatusBadge status="paid" />),
    },
    ...(canReverse
      ? [
          {
            key: 'actions',
            header: 'Actions',
            align: 'right' as const,
            render: (p: SupplierPayment) => (
              <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {!p.isReversed && (
                  <Button
                    variant="danger"
                    size="xs"
                    onClick={() => onReverse({ kind: 'supplierPayment', item: p })}
                    leftIcon={<RotateCcw className="w-3 h-3" />}
                  >
                    Reverse
                  </Button>
                )}
                <ConfirmDeleteButton
                  ariaLabel={`Delete ${p.paymentNumber}`}
                  onConfirm={() => onDeleteSupplierPayment(p.id)}
                />
              </div>
            ),
          },
        ]
      : []),
  ];
}
