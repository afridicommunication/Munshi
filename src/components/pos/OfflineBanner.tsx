import React from 'react';
import { useApp } from '../../context/AppContext';
import { computeUniquePendingSyncCount } from '../../lib/outboxHelpers';
import { Wifi, WifiOff, RefreshCw, Layers } from '../icons';
import { Button } from '../ui/Button';

export const OfflineBanner: React.FC = () => {
  const {
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncOutbox,
    pendingSyncCount,
    isSyncingOutbox,
    syncOfflineSales,
    syncOutboxNow,
    setIsSyncDrawerOpen,
  } = useApp();

  const totalPending = computeUniquePendingSyncCount(syncOutbox, offlineQueue);

  if (isOnline && totalPending === 0) {
    return null;
  }

  const handleSyncNow = async () => {
    if (pendingSyncCount > 0) {
      await syncOutboxNow();
    } else if (offlineQueue.length > 0) {
      syncOfflineSales();
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={`mb-4 p-3 rounded-xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs transition-all no-print ${
        !isOnline
          ? 'bg-[#fffbeb] border-[#f59e0b]/40 text-[#92400e]'
          : 'bg-[#eef7f0] border-[#bbf7d0] text-[#1b1f1c]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        {!isOnline ? (
          <div className="p-1.5 bg-[#fef3c7] rounded-lg text-[#b45309] shrink-0">
            <WifiOff animateOnMount variant="bold" className="w-4 h-4" />
          </div>
        ) : (
          <div className="p-1.5 bg-[#dcfce7] rounded-lg text-[#16a34a] shrink-0">
            <Wifi animateOnMount variant="bold" className="w-4 h-4" />
          </div>
        )}

        <div className="min-w-0">
          <div className="font-bold flex items-center flex-wrap gap-2">
            <span>
              {!isOnline
                ? simulatedOffline
                  ? 'Offline Mode Active (Simulated Test) — Working Locally'
                  : 'Offline Mode — Working Locally'
                : 'Connection Restored — Ready to Sync'}
            </span>
            {totalPending > 0 && (
              <span className="text-[11px] font-mono font-bold text-[#b45309]">
                · {totalPending} pending sync
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#4b5563] mt-0.5">
            {!isOnline
              ? 'You can continue creating invoices, scanning IMEIs, giving cash loans, and checking dealer balances. All records save safely and auto-sync when online.'
              : `${totalPending} local operation(s) queued with idempotency protection ready to sync.`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {simulatedOffline && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => setSimulatedOffline(false)}
          >
            Go Back Online
          </Button>
        )}

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => setIsSyncDrawerOpen(true)}
          leftIcon={<Layers className="w-3.5 h-3.5" />}
        >
          Sync Queue
        </Button>

        {totalPending > 0 && isOnline && (
          <Button
            type="button"
            variant="primary"
            size="xs"
            disabled={isSyncingOutbox}
            onClick={handleSyncNow}
            leftIcon={<RefreshCw className={`w-3.5 h-3.5 ${isSyncingOutbox ? 'animate-spin' : ''}`} />}
          >
            {isSyncingOutbox ? 'Syncing...' : `Sync Now (${totalPending})`}
          </Button>
        )}
      </div>
    </div>
  );
};
