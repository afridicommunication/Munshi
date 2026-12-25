import React, { useState, useMemo, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/PageSection';
import { FilterBar } from '../components/shared/FilterBar';
import { DataTable, Column } from '../components/shared/DataTable';
import { useTableColumns } from '../components/shared/ColumnViewControl';
import { ConfirmDeleteButton } from '../components/shared/ConfirmDeleteButton';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { AuditLog } from '../types';
import { useDebouncedValue } from '../hooks/useHardening';
import { useServerPaginatedQuery } from '../hooks/useServerPaginatedQuery';
import { fetchPaginatedAuditLogsApi } from '../lib/apiAdapter';
import { ServerHistoryBar } from '../components/shared/ServerHistoryBar';

export const AuditLogPage: React.FC = () => {
  const {
    auditLogs,
    deleteAuditLog,
    clearAuditLogs,
    currentUser,
    isCloudSession,
    isOnline,
    backendConfig,
    activeShop,
  } = useApp();
  const canDelete =
    currentUser.role === 'owner' ||
    (currentUser.role === 'manager' && currentUser.permissionOverrides?.canDeleteOrReverse !== false);

  const [searchQuery, setSearchQuery] = useState('');
  const [moduleFilter, setModuleFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });

  const debouncedQuery = useDebouncedValue(searchQuery, 150);
  const canUseServerAudit =
    isCloudSession &&
    isOnline &&
    backendConfig.mode === 'hybrid' &&
    dateFilter.preset === 'all';

  const fetchServerAudit = useCallback(
    (page: number) =>
      fetchPaginatedAuditLogsApi(backendConfig.apiBaseUrl, {
        page,
        limit: 20,
        q: debouncedQuery.trim() || undefined,
        entityType: moduleFilter !== 'all' ? moduleFilter : undefined,
        shopId: activeShop?.shopId,
      }),
    [backendConfig.apiBaseUrl, debouncedQuery, moduleFilter, activeShop?.shopId]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return auditLogs.filter((log) => {
      const matchesSearch =
        !q ||
        log.actorName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.actionVerb.toLowerCase().includes(q) ||
        (log.entityId && log.entityId.toLowerCase().includes(q));

      const matchesModule = moduleFilter === 'all' || log.entityType === moduleFilter;
      const matchesDate = isDateInRange(log.timestamp, dateFilter);

      return matchesSearch && matchesModule && matchesDate;
    });
  }, [auditLogs, searchQuery, moduleFilter, dateFilter]);

  const serverAudit = useServerPaginatedQuery<AuditLog>({
    canFetch: canUseServerAudit,
    fetcher: fetchServerAudit,
    cachePrefix: 'audit-logs',
    defaultServerMode: true,
    optimisticItems: filteredLogs,
    getId: (l) => l.id,
    deps: [debouncedQuery, moduleFilter, activeShop?.shopId],
  });

  const usingServerAudit = canUseServerAudit && serverAudit.serverMode;

  const columns: Column<AuditLog>[] = useMemo(
    () => [
      {
        key: 'timestamp',
        header: 'Date',
        sortable: true,
        render: (log) => (
          <span className="text-xs font-mono tabular-nums text-[#6b7280]">
            {log.timestamp.split(' ')[0]}
          </span>
        ),
      },
      {
        key: 'actorName',
        header: 'User',
        sortable: true,
        render: (log) => (
          <div>
            <div className="font-bold text-xs text-[#1b1f1c]">{log.actorName}</div>
            <div className="text-[10px] text-primary font-semibold uppercase">
              {log.actorRole.replace('_', ' ')}
            </div>
          </div>
        ),
      },
      {
        key: 'actionVerb',
        header: 'Action',
        sortable: true,
        render: (log) => (
          <span className="font-mono text-xs font-semibold text-[#1b1f1c]">
            {log.actionVerb}
          </span>
        ),
      },
      {
        key: 'entityType',
        header: 'Module',
        sortable: true,
        render: (log) => (
          <span className="text-xs text-[#4b5563] capitalize font-medium">{log.entityType}</span>
        ),
      },
      {
        key: 'summary',
        header: 'Details',
        sortable: true,
        render: (log) => (
          <div className="text-xs text-[#1b1f1c] max-w-md">
            {log.summary}
            {log.entityId && (
              <span className="text-[10px] text-[#6b7280] font-mono block">{log.entityId}</span>
            )}
          </div>
        ),
      },
      ...(canDelete
        ? [
            {
              key: 'actions',
              header: 'Actions',
              align: 'right' as const,
              sortable: false,
              render: (log: AuditLog) => (
                <div className="flex items-center justify-end" onClick={(e) => e.stopPropagation()}>
                  <ConfirmDeleteButton
                    ariaLabel="Delete audit log entry"
                    onConfirm={() => {
                      deleteAuditLog(log.id);
                    }}
                  />
                </div>
              ),
            },
          ]
        : []),
    ],
    [canDelete, deleteAuditLog]
  );

  const { visibleColumns, columnControl } = useTableColumns('audit_log', columns);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Log"
        actions={
          canDelete && auditLogs.length > 0 ? (
            <ConfirmDeleteButton
              ariaLabel="Clear all audit history"
              label="Clear All History"
              onConfirm={() => {
                clearAuditLogs();
              }}
            />
          ) : undefined
        }
      />

      <FilterBar
        searchPlaceholder="Search user, action, details, ref..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'module',
            label: 'Module',
            value: moduleFilter,
            options: [
              { label: 'All Modules', value: 'all' },
              { label: 'Sales', value: 'Sale' },
              { label: 'Payments', value: 'Payment' },
              { label: 'Inventory', value: 'Inventory' },
              { label: 'Dealers', value: 'Dealer' },
              { label: 'Products', value: 'Product' },
            ],
            onChange: setModuleFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        columnControl={columnControl}
        totalCount={usingServerAudit ? serverAudit.total : filteredLogs.length}
      />

      <ServerHistoryBar
        canUseServerMode={canUseServerAudit}
        serverMode={serverAudit.serverMode}
        onToggleServerMode={serverAudit.setServerMode}
        page={serverAudit.page}
        totalPages={serverAudit.totalPages}
        total={serverAudit.total}
        isLoading={serverAudit.isLoading}
        error={serverAudit.error}
        onPageChange={serverAudit.setPage}
        onRefresh={serverAudit.refresh}
        label="Audit Log"
      />

      <DataTable
        columns={visibleColumns}
        data={usingServerAudit ? serverAudit.items : filteredLogs}
        isLoading={usingServerAudit && serverAudit.isLoading}
        pageSize={20}
        keyExtractor={(l) => l.id}
        emptyTitle="No activity logged"
      />
    </div>
  );
};
