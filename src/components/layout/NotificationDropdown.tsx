import React, { useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { AlertTriangle, AlertCircle, TrendingDown, CheckCheck, Clock, ExternalLink } from '../icons';

export interface NotificationDropdownProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationDropdown: React.FC<NotificationDropdownProps> = ({ isOpen, onClose }) => {
  const {
    notifications,
    markNotificationAsRead,
    markAllNotificationsAsRead,
    setActiveRoute,
    openLowStockDrawer,
    getLowStockProducts,
  } = useApp();
  const dropdownRef = useRef<HTMLDivElement>(null);

  const lowStockItems = getLowStockProducts ? getLowStockProducts() : [];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const getIcon = (type: string) => {
    switch (type) {
      case 'low_stock':
        return <TrendingDown className="w-4 h-4 text-[#d97706]" />;
      case 'credit_limit':
        return <AlertCircle className="w-4 h-4 text-[#dc2626]" />;
      case 'large_balance':
        return <AlertTriangle className="w-4 h-4 text-[#2563eb]" />;
      default:
        return <Clock className="w-4 h-4 text-[#16a34a]" />;
    }
  };

  const handleNotificationClick = (n: any) => {
    markNotificationAsRead(n.id);
    if (n.linkUrl) {
      setActiveRoute(n.linkUrl);
    }
    onClose();
  };

  return (
    <div
      ref={dropdownRef}
      className="fixed left-3 right-3 top-[66px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96 bg-white border border-[#dde5dc] rounded-2xl shadow-xl z-50 overflow-hidden flex flex-col max-h-[460px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#dde5dc] bg-[#f7f8f4]">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#1b1f1c]">Notifications</h4>
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#dc2626] text-white rounded-full">
              {unreadCount} new
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={markAllNotificationsAsRead}
            className="text-[11px] font-semibold text-primary hover:text-primary-hover flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {/* Low Stock Alert Header Banner */}
      {lowStockItems.length > 0 && (
        <div className="bg-[#fff8e8] border-b border-[#fde68a] px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-[#d97706] shrink-0" />
            <div className="text-xs text-[#92400e] truncate font-medium">
              <strong className="font-bold text-[#b45309]">{lowStockItems.length} items</strong> need reorder
            </div>
          </div>
          <button
            onClick={() => {
              openLowStockDrawer();
              onClose();
            }}
            className="text-[11px] font-bold text-[#b45309] hover:text-[#78350f] bg-white border border-[#fde68a] px-2 py-1 rounded shadow-2xs hover:bg-[#fef3c7] transition-colors cursor-pointer shrink-0"
          >
            Open Drawer →
          </button>
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#dde5dc]/60">
        {notifications.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#6b7280]">No notifications right now.</div>
        ) : (
          notifications.slice(0, 15).map((n) => (
            <div
              key={n.id}
              onClick={() => handleNotificationClick(n)}
              className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer ${
                !n.read ? 'bg-primary-light/40 hover:bg-primary-light' : 'hover:bg-[#f2f5ef]'
              }`}
            >
              <div className="w-8 h-8 rounded-full bg-white border border-[#dde5dc] flex items-center justify-center shrink-0 shadow-2xs mt-0.5">
                {getIcon(n.type)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[#1b1f1c] truncate">{n.title}</span>
                  <span className="text-[10px] text-[#9ca3af] shrink-0">{n.timestamp.substring(11, 16) || n.timestamp}</span>
                </div>
                <p className="text-xs text-[#4b5563] mt-0.5 line-clamp-2 leading-relaxed">{n.message}</p>
              </div>
              {!n.read && <div className="w-2 h-2 rounded-full bg-primary shrink-0 mt-1.5" />}
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="p-2.5 bg-[#f7f8f4] border-t border-[#dde5dc] text-center">
        <button
          onClick={() => {
            setActiveRoute('/notifications');
            onClose();
          }}
          className="text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1.5 w-full cursor-pointer"
        >
          <span>View All System Notifications</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
