import React from 'react';
import { AlertTriangle, CheckCircle2, Printer, RotateCcw } from '../icons';
import { AlertBanner, Badge, Button, PageSection, SectionHeading } from '../ui';
import { DailyRegister } from '../../types';
import { buildRegisterCashLines } from './registerCashLines';

interface ClosedShiftSummarySectionProps {
  currentRegister: DailyRegister;
  canManageRegister: boolean;
  hasClosedSnapshotDrift: boolean;
  liveSupplierCashPayments: number;
  expensesEnabled: boolean;
  ownerDrawingsEnabled: boolean;
  displayExpenses: number;
  displayOwnerCashAdded: number;
  displayOwnerDrawingsCash: number;
  onReopen: () => void;
  onOpenPrintModal: () => void;
}

export const ClosedShiftSummarySection: React.FC<ClosedShiftSummarySectionProps> = ({
  currentRegister,
  canManageRegister,
  hasClosedSnapshotDrift,
  liveSupplierCashPayments,
  expensesEnabled,
  ownerDrawingsEnabled,
  displayExpenses,
  displayOwnerCashAdded,
  displayOwnerDrawingsCash,
  onReopen,
  onOpenPrintModal,
}) => {
  const cashLines = buildRegisterCashLines({
    openingCash: currentRegister.openingCash,
    cashSales: currentRegister.cashSalesTotal,
    cashCollections: currentRegister.cashPaymentsReceived,
    ownerCashAdded: displayOwnerCashAdded,
    cashLoans: currentRegister.cashLoansGiven,
    cashSupplierPayments: Number(currentRegister.cashSupplierPayments ?? 0),
    cashExpenses: displayExpenses,
    ownerDrawingsCash: displayOwnerDrawingsCash,
    expensesEnabled,
    ownerDrawingsEnabled,
  });

  const variance = Number(currentRegister.variance ?? 0);

  return (
    <PageSection
      title={`Closed Register Summary (${currentRegister.businessDate})`}
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="success" size="sm">
            Closed
          </Badge>
          {canManageRegister && (
            <Button
              size="xs"
              variant="outline"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={onReopen}
            >
              Reopen
            </Button>
          )}
          <Button
            size="xs"
            variant="primary"
            leftIcon={<Printer className="w-3.5 h-3.5" />}
            onClick={onOpenPrintModal}
          >
            Print A4 Report
          </Button>
        </div>
      }
    >
      {hasClosedSnapshotDrift && (
        <AlertBanner
          variant="warning"
          className="mb-4"
          icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
          actions={
            canManageRegister ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                onClick={onReopen}
              >
                Reopen to Recalculate
              </Button>
            ) : undefined
          }
        >
          Transactions recorded on <strong>{currentRegister.businessDate}</strong> (live supplier cash
          payments: <strong>Rs. {liveSupplierCashPayments.toLocaleString()}</strong>) differ from this
          locked snapshot. Reopen and re-close to include updated cash entries.
        </AlertBanner>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="space-y-2 text-xs bg-[#f8faf7] p-4 rounded-xl border border-[#edf2ec]">
          <SectionHeading title="Cash Drawer Reconciliation" />
          {cashLines.map((line) => (
            <div key={line.label} className="flex justify-between py-1">
              <span className="text-[#4b5563]">
                {line.sign ? `${line.sign} ` : ''}
                {line.label}
              </span>
              <span className={`font-mono font-semibold ${line.toneClass}`}>
                Rs. {line.amount.toLocaleString()}
              </span>
            </div>
          ))}
        </div>

        <div className="space-y-2.5 text-xs bg-[#f8faf7] p-4 rounded-xl border border-[#edf2ec]">
          <SectionHeading title="Closing Totals" />
          <div className="flex justify-between py-1 border-b border-[#dde5dc]">
            <span className="text-[#4b5563]">Expected Closing Cash</span>
            <span className="font-mono font-bold text-[#1b1f1c]">
              Rs. {currentRegister.expectedClosingCash.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[#dde5dc]">
            <span className="text-[#4b5563]">Actual Counted Cash</span>
            <span className="font-mono font-bold text-[#0d9488] text-sm">
              Rs. {Number(currentRegister.actualClosingCash ?? 0).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-[#4b5563]">Variance</span>
            <span
              className={`font-mono font-bold ${
                variance === 0
                  ? 'text-[#16a34a]'
                  : variance > 0
                    ? 'text-[#0284c7]'
                    : 'text-[#dc2626]'
              }`}
            >
              {variance > 0 ? '+' : ''}
              Rs. {variance.toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#15803d] pt-1 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Carry forward ready for next day opening</span>
          </div>
        </div>

        <div className="space-y-2 text-xs bg-[#f8faf7] p-4 rounded-xl border border-[#edf2ec]">
          <SectionHeading title="Shift Sign-off & Notes" />
          <div>
            <span className="text-[#6b7280]">Opened:</span>{' '}
            <span className="font-semibold text-[#1b1f1c]">{currentRegister.openedByName}</span>{' '}
            <span className="font-mono text-[11px] text-[#6b7280]">({currentRegister.openedAt})</span>
          </div>
          <div>
            <span className="text-[#6b7280]">Closed:</span>{' '}
            <span className="font-semibold text-[#1b1f1c]">
              {currentRegister.closedByName || '—'}
            </span>{' '}
            <span className="font-mono text-[11px] text-[#6b7280]">
              ({currentRegister.closedAt || '—'})
            </span>
          </div>
          {currentRegister.openingNotes && (
            <p className="text-[#4b5563]">
              <span className="font-semibold">Open Note:</span> {currentRegister.openingNotes}
            </p>
          )}
          {currentRegister.closingNotes && (
            <p className="text-[#4b5563]">
              <span className="font-semibold">Close Note:</span> {currentRegister.closingNotes}
            </p>
          )}
        </div>
      </div>
    </PageSection>
  );
};
