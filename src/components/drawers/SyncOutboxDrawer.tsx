import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Server,
  Trash2,
  Settings,
  Clock,
  CloudOff,
  Database,
} from '../icons';
import { Drawer } from '../ui/Drawer';
import { Button } from '../ui/Button';
import { FinancialIntegrityReport } from '../../types';
import { FeatureGate, LockBadge } from '../shared/FeatureGate';
import { useFeature } from '../../hooks/useFeature';
import {
  computeUniquePendingSyncCount,
  filterLegacyOnlyOfflineSales,
} from '../../lib/outboxHelpers';

interface SyncOutboxDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SyncOutboxDrawer: React.FC<SyncOutboxDrawerProps> = ({ isOpen, onClose }) => {
  const {
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncOutbox,
    isSyncingOutbox,
    backendConfig,
    syncOfflineSales,
    syncOutboxNow,
    clearSyncedOutbox,
    runFinancialIntegrityCheck,
    setActiveRoute,
  } = useApp();

  const integrityAudit = useFeature('platform.integrity_audit');
  const [integrityReport, setIntegrityReport] = useState<FinancialIntegrityReport | null>(null);

  const pendingOps = syncOutbox.filter((o) => o.status === 'pending' || o.status === 'failed' || o.status === 'syncing');
  const syncedOps = syncOutbox.filter((o) => o.status === 'synced');
  const legacyOfflineQueue = filterLegacyOnlyOfflineSales(syncOutbox, offlineQueue);
  const totalPending = computeUniquePendingSyncCount(syncOutbox, offlineQueue);

  const handleSyncAll = async () => {
    if (pendingOps.length > 0) {
      await syncOutboxNow();
    } else if (offlineQueue.length > 0) {
      syncOfflineSales();
    }
  };

  const handleRunAudit = () => {
    const report = runFinancialIntegrityCheck();
    setIntegrityReport(report);
  };

  const handleGoToBackendSettings = () => {
    onClose();
    setActiveRoute('/settings');
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title="Hybrid Sync & Offline Queue"
      subtitle="Live connectivity status, pending offline ledger operations, and financial integrity verification"
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full gap-3 flex-wrap">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleGoToBackendSettings}
            leftIcon={<Settings className="w-4 h-4" />}
          >
            Backend API Settings
          </Button>
          <div className="flex items-center gap-2">
            {syncedOps.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={clearSyncedOutbox}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                Clear Synced ({syncedOps.length})
              </Button>
            )}
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!isOnline || isSyncingOutbox || totalPending === 0}
              onClick={handleSyncAll}
              leftIcon={<RefreshCw className={`w-4 h-4 ${isSyncingOutbox ? 'animate-spin' : ''}`} />}
            >
              {isSyncingOutbox ? 'Syncing...' : `Sync Pending (${totalPending})`}
            </Button>
          </div>
        </div>
      }
    >
      {/* Connection & Backend Mode Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          className={`p-4 rounded-xl border ${
            isOnline
              ? 'bg-[#eef7f0] border-[#bbf7d0]'
              : 'bg-[#fffbeb] border-[#fde68a]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4b5563]">
              Network Status
            </span>
            {isOnline ? (
              <Wifi className="w-4 h-4 text-[#16a34a]" />
            ) : (
              <WifiOff className="w-4 h-4 text-[#b45309]" />
            )}
          </div>
          <div className={`text-base font-bold mt-1 ${isOnline ? 'text-[#166534]' : 'text-[#92400e]'}`}>
            {isOnline ? 'Online' : simulatedOffline ? 'Offline (Simulated Test)' : 'Offline Mode'}
          </div>
          <p className="text-[11px] text-[#4b5563] mt-1 leading-relaxed">
            {isOnline
              ? 'Sales, IMEI scans, cash loans, and payments sync immediately.'
              : 'All invoicing, IMEI lookup, and dealer balances continue saving locally.'}
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#dde5dc] bg-[#f7f8f4]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4b5563]">
              Storage Engine
            </span>
            <Server className="w-4 h-4 text-primary" />
          </div>
          <div className="text-base font-bold text-[#1b1f1c] mt-1">
            {backendConfig.mode === 'hybrid' ? 'Hybrid Live REST API' : 'Local-First (Browser DB)'}
          </div>
          <p className="text-[11px] text-[#6b7280] mt-1 font-mono truncate">
            {backendConfig.mode === 'hybrid' && backendConfig.apiBaseUrl
              ? backendConfig.apiBaseUrl
              : 'Ready to switch to your API in Settings'}
          </p>
        </div>
      </div>

      {/* Offline Resilience Test Switch */}
      <div className="p-4 rounded-xl border border-[#dde5dc] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-[#fffbeb] border border-[#fde68a] text-[#b45309] shrink-0">
            <CloudOff className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#1b1f1c]">
              Simulate Internet Outage (Offline Test)
            </div>
            <p className="text-[11px] text-[#6b7280] mt-0.5">
              Test creating invoices, scanning IMEIs, and giving cash loans while offline, then reconnect to verify idempotent sync.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant={simulatedOffline ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setSimulatedOffline(!simulatedOffline)}
          className="shrink-0 whitespace-nowrap"
        >
          {simulatedOffline ? 'Go Back Online' : 'Simulate Offline'}
        </Button>
      </div>

      {/* Financial & IMEI Integrity Audit */}
      <FeatureGate
        feature="platform.integrity_audit"
        lockedBehavior="custom"
        lockedFallback={
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-lg bg-amber-100 text-amber-700 shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-[#1b1f1c]">
                    Financial Ledger &amp; IMEI Integrity Audit
                  </h3>
                  <LockBadge compact />
                </div>
                <p className="text-[11px] text-[#6b7280] mt-0.5">
                  Available with the Cloud &amp; Enterprise Pack.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={integrityAudit.openUpgrade}
              className="shrink-0"
            >
              Upgrade
            </Button>
          </div>
        }
      >
        <div className="p-4 rounded-xl border border-[#dde5dc] bg-white space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="p-2 rounded-lg bg-primary-light text-primary shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-[#1b1f1c]">
                  Financial Ledger &amp; IMEI Integrity Audit
                </h3>
                <p className="text-[11px] text-[#6b7280] mt-0.5">
                  Verifies double-entry dealer balances (Sales + Loans − Payments), duplicate IMEIs, and invoice math.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={handleRunAudit}
              leftIcon={<Database className="w-3.5 h-3.5" />}
              className="shrink-0"
            >
              Run Audit Now
            </Button>
          </div>

          {integrityReport && (
            <div
              className={`p-3 rounded-lg border text-xs space-y-2 ${
                integrityReport.isHealthy
                  ? 'bg-[#eef7f0] border-[#bbf7d0] text-[#166534]'
                  : 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <div className="flex items-center gap-1.5">
                  {integrityReport.isHealthy ? (
                    <CheckCircle2 className="w-4 h-4 text-[#16a34a]" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#dc2626]" />
                  )}
                  <span>
                    {integrityReport.isHealthy
                      ? 'All Financial Ledgers & Serialized IMEIs Verified (0 Discrepancies)'
                      : `${integrityReport.issues.length} Integrity Issue(s) Detected`}
                  </span>
                </div>
                <span className="text-[10px] font-mono opacity-80">{integrityReport.checkedAt}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono pt-1">
                <div className="bg-white/80 rounded px-2 py-1 border border-black/5">
                  <span className="text-[#6b7280] block text-[10px] font-sans">Dealers</span>
                  <strong>{integrityReport.dealersChecked}</strong>
                </div>
                <div className="bg-white/80 rounded px-2 py-1 border border-black/5">
                  <span className="text-[#6b7280] block text-[10px] font-sans">Sales</span>
                  <strong>{integrityReport.salesChecked}</strong>
                </div>
                <div className="bg-white/80 rounded px-2 py-1 border border-black/5">
                  <span className="text-[#6b7280] block text-[10px] font-sans">Cash Loans</span>
                  <strong>{integrityReport.loansChecked}</strong>
                </div>
                <div className="bg-white/80 rounded px-2 py-1 border border-black/5">
                  <span className="text-[#6b7280] block text-[10px] font-sans">Payments</span>
                  <strong>{integrityReport.paymentsChecked}</strong>
                </div>
                <div className="bg-white/80 rounded px-2 py-1 border border-black/5">
                  <span className="text-[#6b7280] block text-[10px] font-sans">IMEI Units</span>
                  <strong>{integrityReport.mobileUnitsChecked}</strong>
                </div>
              </div>

              {integrityReport.issues.length > 0 && (
                <ul className="space-y-1 pt-1 list-disc list-inside text-[11px]">
                  {integrityReport.issues.map((issue, idx) => (
                    <li key={`${issue.code}-${idx}`}>
                      <span className="font-mono font-bold">[{issue.code}]</span> {issue.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </FeatureGate>

      {/* Offline POS Queued Invoices (if any un-outboxed legacy items remain) */}
      {legacyOfflineQueue.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#92400e]">
            Queued Offline POS Invoices ({legacyOfflineQueue.length})
          </h3>
          <div className="border border-[#fde68a] rounded-xl divide-y divide-[#fde68a]/60 bg-[#fffbeb]">
            {legacyOfflineQueue.map((item) => (
              <div key={item.queueId} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-[#1b1f1c] truncate">
                    {item.saleData.dealerName} · {item.saleData.items.length} item(s)
                  </div>
                  <div className="text-[11px] text-[#6b7280] font-mono mt-0.5">
                    Queued {item.queuedAt}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-[#1b1f1c]">
                    Rs. {item.saleData.total.toLocaleString()}
                  </div>
                  <span className="text-[10px] font-semibold text-[#b45309] uppercase">
                    Pending Sync
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Idempotent Sync Outbox Log */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#4b5563]">
            Idempotent Sync Outbox ({syncOutbox.length})
          </h3>
          {backendConfig.lastSyncedAt && (
            <span className="text-[11px] text-[#6b7280] flex items-center gap-1 font-mono">
              <Clock className="w-3 h-3" />
              Last sync: {backendConfig.lastSyncedAt}
            </span>
          )}
        </div>

        {syncOutbox.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-[#dde5dc] rounded-xl bg-[#f7f8f4]">
            <CheckCircle2 className="w-7 h-7 text-primary mx-auto mb-2" />
            <div className="text-xs font-bold text-[#1b1f1c]">Sync Outbox is Clean</div>
            <p className="text-[11px] text-[#6b7280] mt-1">
              Every invoice, cash loan, payment, and Dubai IMEI batch created offline or in Hybrid API mode is tracked here with a unique Idempotency-Key so double entries can never occur.
            </p>
          </div>
        ) : (
          <div className="border border-[#dde5dc] rounded-xl divide-y divide-[#dde5dc] overflow-hidden bg-white">
            {syncOutbox.slice(0, 50).map((op) => {
              const needsAttention = op.status === 'failed' && op.retryable === false;
              const statusColor =
                op.status === 'synced'
                  ? 'text-[#16a34a]'
                  : needsAttention
                  ? 'text-[#dc2626]'
                  : 'text-[#b45309]';
              const statusLabel =
                op.status === 'synced'
                  ? 'Synced'
                  : needsAttention
                  ? 'Needs Attention'
                  : op.status === 'failed'
                  ? 'Waiting to Retry'
                  : op.status === 'syncing'
                  ? 'Syncing'
                  : 'Pending';

              return (
                <div key={op.opId} className="p-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-[#1b1f1c] leading-snug break-words">{op.summary}</div>
                    <div className="flex items-center flex-wrap gap-2 mt-1 text-[10px] text-[#6b7280] font-mono">
                      <span className="uppercase font-sans font-bold text-[#4b5563]">
                        {op.entityType.replace('_', ' ')} · {op.action}
                      </span>
                      {op.httpStatus && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-[#dc2626]">HTTP {op.httpStatus}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>Key: {op.idempotencyKey.slice(0, 22)}</span>
                      <span>·</span>
                      <span>{op.createdAt}</span>
                    </div>
                    {op.lastError && (
                      <div
                        className={`mt-1 text-[11px] px-2 py-1 rounded border break-words ${
                          needsAttention
                            ? 'text-[#991b1b] bg-[#fef2f2] border-[#fecaca]'
                            : 'text-[#92400e] bg-[#fffbeb] border-[#fde68a]'
                        }`}
                      >
                        {op.lastError}
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-[11px] font-bold uppercase tracking-wide ${statusColor}`}>
                      {statusLabel}
                    </span>
                    {op.retryCount > 0 && (
                      <div className="text-[10px] text-[#6b7280] font-mono">
                        Attempts: {op.retryCount}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Drawer>
  );
};
