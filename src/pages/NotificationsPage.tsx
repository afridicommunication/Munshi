import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import {
  Bell,
  CheckCircle,
  AlertTriangle,
  CheckCheck,
} from '../components/icons';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/Button';
import { FilterBar } from '../components/shared/FilterBar';
import {
  DateRangeFilter,
  DateRangeValue,
  isDateInRange,
} from '../components/shared/DateRangeFilter';
import { AppNotification } from '../types';

export const NotificationsPage: React.FC = () => {
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    setActiveRoute,
    openLowStockDrawer,
    getLowStockProducts,
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<DateRangeValue>({ preset: 'all' });

  const lowStockItems = getLowStockProducts ? getLowStockProducts() : [];

  const filteredNotifications = React.useMemo(() => {
    return notifications.filter((n) => {
      const matchesSearch =
        n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.message.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType =
        typeFilter === 'all'
          ? true
          : typeFilter === 'unread'
          ? !n.read
          : n.type === typeFilter;

      const matchesDate = isDateInRange(n.timestamp, dateFilter);

      return matchesSearch && matchesType && matchesDate;
    });
  }, [notifications, searchQuery, typeFilter, dateFilter]);

  const handleItemClick = (n: AppNotification) => {
    if (!n.read) {
      markNotificationAsRead(n.id);
    }
    if (n.linkUrl) {
      setActiveRoute(n.linkUrl);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-5 rounded-2xl border border-[#dde5dc] shadow-xs">
        <div>
          <h1 className="text-xl font-bold font-heading text-[#1b1f1c]">
            Notifications
          </h1>
          <p className="text-xs text-[#6b7280]">
            Stock alerts, credit limit breach warnings, and settlements
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 w-full sm:w-auto sm:flex sm:items-center [&>*]:w-full sm:[&>*]:w-auto max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {lowStockItems.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              onClick={openLowStockDrawer}
              leftIcon={<AlertTriangle className="w-4 h-4 text-[#d97706]" />}
              className="border-[#fde68a] bg-[#fff8e8] text-[#b45309] hover:bg-[#fef3c7]"
            >
              Reorder Alerts ({lowStockItems.length})
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={markAllNotificationsAsRead}
            leftIcon={<CheckCheck className="w-4 h-4 text-primary" />}
          >
            Mark All Read
          </Button>
        </div>
      </div>

      {/* Low Stock Highlight Banner */}
      {lowStockItems.length > 0 && (
        <div className="p-4 bg-[#fff8e8] border border-[#fde68a] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#fde68a] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#d97706]" />
            </div>
            <div>
              <div className="text-xs font-bold text-[#92400e]">
                {lowStockItems.length} Products at or below Reorder Threshold
              </div>
              <p className="text-[11px] text-[#b45309] mt-0.5">
                Total deficit of {lowStockItems.reduce((acc, p) => acc + p.deficit, 0)} units requiring replenishment or physical adjustment.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={openLowStockDrawer}
            className="text-xs font-semibold shrink-0"
          >
            Open Reorder Drawer →
          </Button>
        </div>
      )}

      {/* Filter Bar */}
      <FilterBar
        searchPlaceholder="Search notifications..."
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        filters={[
          {
            key: 'type',
            label: 'Filter',
            value: typeFilter,
            options: [
              { label: 'All Notifications', value: 'all' },
              { label: 'Unread Only', value: 'unread' },
              { label: 'Low Stock Alerts', value: 'low_stock' },
              { label: 'Credit Limit Warnings', value: 'credit_limit' },
              { label: 'Stock Adjustments', value: 'stock_adjustment' },
            ],
            onChange: setTypeFilter,
          },
        ]}
        rightActions={
          <DateRangeFilter value={dateFilter} onChange={setDateFilter} align="right" />
        }
        totalCount={filteredNotifications.length}
      />

      {/* Notifications List */}
      <div className="space-y-3">
        {filteredNotifications.length === 0 ? (
          <Card className="p-12 text-center text-xs text-[#6b7280]">
            <Bell className="w-8 h-8 text-[#dde5dc] mx-auto mb-2" />
            No notifications match your current filter.
          </Card>
        ) : (
          filteredNotifications.map((n) => {
            return (
              <div
                key={n.id}
                onClick={() => handleItemClick(n)}
                className={`p-4 rounded-xl border transition-all cursor-pointer flex items-start gap-4 ${
                  !n.read
                    ? 'bg-white border-primary/30 shadow-xs ring-1 ring-primary/10'
                    : 'bg-[#f7f8f4] border-[#dde5dc]'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    n.severity === 'warning' || n.severity === 'danger'
                      ? 'bg-[#fff8e8] text-[#d97706]'
                      : 'bg-primary-light text-primary'
                  }`}
                >
                  {n.severity === 'warning' || n.severity === 'danger' ? (
                    <AlertTriangle className="w-5 h-5" />
                  ) : (
                    <CheckCircle className="w-5 h-5" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-xs font-bold ${
                        !n.read ? 'text-[#1b1f1c]' : 'text-[#4b5563]'
                      }`}
                    >
                      {n.title}
                    </h3>
                    <span className="text-[10px] text-[#6b7280] shrink-0">{n.timestamp}</span>
                  </div>
                  <p className="text-xs text-[#6b7280] mt-1 leading-relaxed">{n.message}</p>
                </div>

                {!n.read && (
                  <div className="w-2 h-2 rounded-full bg-primary shrink-0 self-center" />
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
