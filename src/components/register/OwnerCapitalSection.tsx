import React from 'react';
import { ArrowDown, ArrowUp } from '../icons';
import { Button, MetricTile, PageSection } from '../ui';
import { DataTable, Column } from '../shared/DataTable';
import { OwnerCapitalEntry, OwnerCapitalEntryType } from '../../types';
import { computeCumulativeProfitAndOwnerBalance } from '../../lib/financialEngine';

type CumulativeProfitSummary = ReturnType<typeof computeCumulativeProfitAndOwnerBalance>;

interface OwnerCapitalSectionProps {
  canManageRegister: boolean;
  onOpenOwnerCapitalDrawer: (mode: OwnerCapitalEntryType) => void;
  cumulativeProfitSummary: CumulativeProfitSummary;
  ownerLedgerColumns: Column<OwnerCapitalEntry>[];
  sortedOwnerEntries: OwnerCapitalEntry[];
}

export const OwnerCapitalSection: React.FC<OwnerCapitalSectionProps> = ({
  canManageRegister,
  onOpenOwnerCapitalDrawer,
  cumulativeProfitSummary,
  ownerLedgerColumns,
  sortedOwnerEntries,
}) => {
  return (
    <PageSection
      title="Owner Profit Drawings & Returned Capital"
      actions={
        canManageRegister ? (
          <div className="flex items-center gap-2">
            <Button
              size="xs"
              variant="outline"
              leftIcon={<ArrowUp className="w-3.5 h-3.5 text-[#d97706]" />}
              onClick={() => onOpenOwnerCapitalDrawer('withdrawal')}
            >
              Withdraw Profit
            </Button>
            <Button
              size="xs"
              variant="outline"
              leftIcon={<ArrowDown className="w-3.5 h-3.5 text-[#16a34a]" />}
              onClick={() => onOpenOwnerCapitalDrawer('deposit')}
            >
              Return / Add Cash
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MetricTile
            label="Earned Net Profit (All-Time)"
            tone={cumulativeProfitSummary.netProfitEarned < 0 ? 'danger' : 'neutral'}
            value={`Rs. ${cumulativeProfitSummary.netProfitEarned.toLocaleString()}`}
            hint="Never drops when owner withdraws"
          />

          <MetricTile
            label="Profit Withdrawn (Personal)"
            tone="warning"
            value={`-Rs. ${cumulativeProfitSummary.totalWithdrawn.toLocaleString()}`}
            hint="Owner personal drawings"
          />

          <MetricTile
            label="Cash Returned / Capital Added"
            tone="success"
            value={`+Rs. ${cumulativeProfitSummary.totalDeposited.toLocaleString()}`}
            hint="Put back into shop"
          />

          <MetricTile
            label="Remaining Retained Profit"
            tone={cumulativeProfitSummary.availableRetainedProfit < 0 ? 'danger' : 'white'}
            valueClassName={
              cumulativeProfitSummary.availableRetainedProfit < 0
                ? 'font-extrabold text-[#dc2626]'
                : 'font-extrabold text-[#0d9488]'
            }
            value={`Rs. ${cumulativeProfitSummary.availableRetainedProfit.toLocaleString()}`}
            hint={`Net withdrawn: Rs. ${cumulativeProfitSummary.netOwnerWithdrawn.toLocaleString()}`}
          />
        </div>

        <DataTable<OwnerCapitalEntry>
          columns={ownerLedgerColumns}
          data={sortedOwnerEntries}
          keyExtractor={(o) => o.id}
          emptyTitle="No owner profit withdrawals or capital returns yet"
          emptyDescription="Withdraw earned profit for personal use or return cash back into the counter drawer cleanly."
        />
      </div>
    </PageSection>
  );
};
