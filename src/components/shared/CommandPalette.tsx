import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  LayoutDashboard,
  Receipt,
  CreditCard,
  Users,
  Package,
  Boxes,
  ArrowLeftRight,
  SlidersHorizontal,
  Tags,
  BarChart3,
  UserCheck,
  History,
  Bell,
  Settings,
  PlusCircle,
  AlertTriangle,
  LogOut,
  CornerDownLeft,
  Smartphone,
  Wallet,
  Wifi,
} from '../icons';
import { useApp } from '../../context/AppContext';
import { LockBadge } from './FeatureGate';
import { evaluateAnyFeatureAccess, type FeatureKey } from '../../lib/featureFlags';
import { UserRole } from '../../types';
import { isRestrictedBranchStaff } from '../../config/ownerPortal';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenLogoutConfirm?: () => void;
}

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  action: () => void;
  category: string;
  features?: FeatureKey[];
  roles?: UserRole[];
  locked?: boolean;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onOpenLogoutConfirm,
}) => {
  const {
    setActiveRoute,
    products = [],
    dealers = [],
    mobileUnits = [],
    getLowStockProducts,
    openLowStockDrawer,
    setIsSyncDrawerOpen,
    isOnline,
    pendingSyncCount,
    currentUser,
    logout,
    resolvedFeatures,
    isFeatureEnabled,
    openUpgradeModal,
  } = useApp();

  const lowStockItems =
    isFeatureEnabled('inventory.low_stock_alerts') && getLowStockProducts
      ? getLowStockProducts()
      : [];

  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Focus input when opened
  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedIndex(0);
      itemRefs.current = [];
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Reset index and clear refs when search query changes
  useEffect(() => {
    setSelectedIndex(0);
    itemRefs.current = [];
  }, [search]);

  // Automatically scroll the selected item into view when navigating via keyboard
  useEffect(() => {
    const activeEl = itemRefs.current[selectedIndex];
    if (activeEl) {
      activeEl.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: 'smooth',
      });
    }
  }, [selectedIndex]);

  const isRestrictedStaff = isRestrictedBranchStaff(currentUser?.role);

  // Command items definitions
  const rawNavigationItems: PaletteItem[] = [
    {
      id: 'nav-dash',
      title: 'Dashboard Overview',
      subtitle: isRestrictedStaff
        ? 'Daily operations, recent bills & low stock alerts'
        : 'Real-time revenue, low stock & dealer credit KPIs',
      icon: <LayoutDashboard className="w-4 h-4 text-primary" />,
      action: () => setActiveRoute('/dashboard'),
      category: 'Navigation',
      features: ['dashboard.overview'],
    },
    {
      id: 'nav-newsale',
      title: 'New Sale / Billing POS',
      subtitle: 'Create wholesale invoice with shelf picker',
      icon: <PlusCircle className="w-4 h-4 text-[#16a34a]" />,
      action: () => setActiveRoute('/sales/new'),
      category: 'Quick Actions',
      features: ['pos.checkout'],
    },
    {
      id: 'nav-sales',
      title: 'Sales & Invoices List',
      subtitle: 'View historical invoices and print receipts',
      icon: <Receipt className="w-4 h-4 text-[#2563eb]" />,
      action: () => setActiveRoute('/sales'),
      category: 'Navigation',
      features: ['sales.history'],
    },
    {
      id: 'nav-payments',
      title: 'Payments & Collections',
      subtitle: 'Record dealer settlements and ledger receipts',
      icon: <CreditCard className="w-4 h-4 text-[#059669]" />,
      action: () => setActiveRoute('/payments'),
      category: 'Navigation',
      features: ['payments.receipts'],
    },
    {
      id: 'nav-expenses',
      title: 'Shop Expenses & Utility Bills',
      subtitle: 'Track utility bills, Wi-Fi, food/tea, rent & overhead',
      icon: <Wallet className="w-4 h-4 text-[#e11d48]" />,
      action: () => setActiveRoute('/expenses'),
      category: 'Navigation',
      features: ['expenses.management'],
    },
    {
      id: 'nav-dealers',
      title: 'Dealers & Customer Accounts',
      subtitle: 'Manage credit limits, ledgers, & WhatsApp statements',
      icon: <Users className="w-4 h-4 text-[#7c3aed]" />,
      action: () => setActiveRoute('/dealers'),
      category: 'Navigation',
      features: ['dealers.directory'],
    },
    {
      id: 'nav-mobiles',
      title: 'Mobile Phones & IMEI Inventory',
      subtitle: 'Dubai lots, QR/IMEI scan-in, Available vs Sold stock lookup',
      icon: <Smartphone className="w-4 h-4 text-primary" />,
      action: () => setActiveRoute('/inventory/mobiles'),
      category: 'Navigation',
      features: ['mobiles.imei_inventory'],
    },
    {
      id: 'nav-inventory',
      title: 'Inventory & Stock Overview',
      subtitle: isRestrictedStaff
        ? 'Multi-shelf stock locations and item counts'
        : 'Multi-shelf stock distribution and valuations',
      icon: <Boxes className="w-4 h-4 text-[#ea580c]" />,
      action: () => setActiveRoute('/inventory'),
      category: 'Navigation',
      features: ['inventory.racks_shelves'],
    },
    {
      id: 'nav-products',
      title: 'Products Master Catalog',
      subtitle: isRestrictedStaff
        ? 'SKU lookup, stock levels & selling rates'
        : 'SKU lookup, wholesale & cost pricing',
      icon: <Package className="w-4 h-4 text-[#d97706]" />,
      action: () => setActiveRoute('/products'),
      category: 'Navigation',
      features: ['inventory.products_catalog'],
    },
    {
      id: 'nav-movements',
      title: 'Stock Movements (Transfer / Inbound)',
      subtitle: 'Warehouse to shelf and shelf-to-shelf transfers',
      icon: <ArrowLeftRight className="w-4 h-4 text-[#0891b2]" />,
      action: () => setActiveRoute('/inventory/movements'),
      category: 'Navigation',
      features: ['inventory.stock_movements'],
    },
    {
      id: 'nav-adjustments',
      title: 'Stock Adjustments & Audit',
      subtitle: 'Physical count corrections and damage logs',
      icon: <SlidersHorizontal className="w-4 h-4 text-[#4f46e5]" />,
      action: () => setActiveRoute('/inventory/adjustments'),
      category: 'Navigation',
      features: ['inventory.stock_adjustments'],
      roles: ['owner', 'manager'],
    },
    {
      id: 'nav-catalog',
      title: 'Categories, Brands & Shelves',
      subtitle: 'Manage hierarchy, storage locations, and tags',
      icon: <Tags className="w-4 h-4 text-[#65a30d]" />,
      action: () => setActiveRoute('/catalog'),
      category: 'Navigation',
      features: ['catalog.categories_brands', 'inventory.racks_shelves'],
    },
    {
      id: 'nav-reports',
      title: 'Analytics & Financial Reports',
      subtitle: 'Aging analysis, top-selling SKUs, and cash flow',
      icon: <BarChart3 className="w-4 h-4 text-[#dc2626]" />,
      action: () => setActiveRoute('/reports'),
      category: 'Navigation',
      features: [
        'reports.sales_summary',
        'reports.receivables_aging',
        'reports.stock_valuation',
        'reports.staff_performance',
      ],
      roles: ['owner', 'manager'],
    },
    {
      id: 'nav-staff',
      title: 'Employees & Staff',
      subtitle: 'Staff accounts and permission policies',
      icon: <UserCheck className="w-4 h-4 text-[#4b5563]" />,
      action: () => setActiveRoute('/employees'),
      category: 'Navigation',
      features: ['admin.staff_management'],
      roles: ['owner'],
    },
    {
      id: 'nav-audit',
      title: 'System Audit Trail',
      subtitle: 'Immutable logs of all edits, sales, & payments',
      icon: <History className="w-4 h-4 text-[#6b7280]" />,
      action: () => setActiveRoute('/audit-log'),
      category: 'Navigation',
      features: ['admin.audit_log'],
      roles: ['owner', 'manager'],
    },
    {
      id: 'nav-notifs',
      title: 'System Notifications',
      subtitle: 'Stock alerts and credit limit breach notices',
      icon: <Bell className="w-4 h-4 text-[#d97706]" />,
      action: () => setActiveRoute('/notifications'),
      category: 'Navigation',
      features: ['admin.notifications'],
    },
    {
      id: 'nav-settings',
      title: 'Business & Branch Settings',
      subtitle: 'Invoice header, NTN, credit policies & backend sync',
      icon: <Settings className="w-4 h-4 text-[#4b5563]" />,
      action: () => setActiveRoute('/settings'),
      category: 'Navigation',
      features: [],
      roles: ['owner', 'manager'],
    },
    {
      id: 'act-lowstock',
      title: `Low Stock Alerts (${lowStockItems.length} items)`,
      subtitle: 'Open reorder alert drawer for replenishment',
      icon: <AlertTriangle className="w-4 h-4 text-[#d97706]" />,
      action: () => openLowStockDrawer(),
      category: 'Quick Actions',
      features: ['inventory.low_stock_alerts'],
    },
    {
      id: 'act-sync',
      title: `Hybrid Sync & Offline Queue (${isOnline ? 'Online' : 'Offline'}${pendingSyncCount > 0 ? ` · ${pendingSyncCount} pending` : ''})`,
      subtitle: 'Simulate offline outage, sync outbox, or run financial integrity audit',
      icon: <Wifi className="w-4 h-4 text-primary" />,
      action: () => setIsSyncDrawerOpen(true),
      category: 'Quick Actions',
      features: ['platform.offline_sync'],
    },
    {
      id: 'act-logout',
      title: 'Sign Out / Logout',
      subtitle: `End session for ${currentUser?.name || 'user'} (${currentUser?.role || ''})`,
      icon: <LogOut className="w-4 h-4 text-[#dc2626]" />,
      action: () => {
        if (onOpenLogoutConfirm) {
          onOpenLogoutConfirm();
        } else if (logout) {
          logout();
        }
      },
      category: 'Account',
      features: [],
    },
  ];

  // Evaluate role and feature access for every command item: hide unauthorized/disabled, mark locked
  const navigationItems: PaletteItem[] = rawNavigationItems.flatMap((item) => {
    if (item.roles && currentUser?.role && !item.roles.includes(currentUser.role)) {
      return [];
    }
    const access = evaluateAnyFeatureAccess(item.features || [], resolvedFeatures);
    if (access.state === 'disabled') return [];
    if (access.state === 'locked') {
      const targetKey = access.primaryEntry?.key || item.features?.[0];
      return [
        {
          ...item,
          locked: true,
          action: () => {
            if (targetKey) openUpgradeModal(targetKey);
          },
        },
      ];
    }
    return [item];
  });

  // Dynamic Product & Dealer results (only for enabled modules)
  const productMatches: PaletteItem[] =
    isFeatureEnabled('inventory.products_catalog') && search.trim().length >= 2
      ? products
          .filter(
            (p) =>
              p.name.toLowerCase().includes(search.toLowerCase()) ||
              p.sku.toLowerCase().includes(search.toLowerCase()) ||
              p.brandName.toLowerCase().includes(search.toLowerCase())
          )
          .slice(0, 4)
          .map((p) => ({
            id: `prod-${p.id}`,
            title: p.name,
            subtitle: `SKU: ${p.sku} • Brand: ${p.brandName} • Price: Rs. ${p.sellingPrice.toLocaleString()}`,
            icon: <Package className="w-4 h-4 text-primary" />,
            action: () => setActiveRoute('/products'),
            category: 'Products',
          }))
      : [];

  const canOpenDealerLedger = isFeatureEnabled('dealers.credit_ledger');
  const dealerMatches: PaletteItem[] =
    isFeatureEnabled('dealers.directory') && search.trim().length >= 2
      ? dealers
          .filter(
            (d) =>
              d.businessName.toLowerCase().includes(search.toLowerCase()) ||
              d.contactPerson.toLowerCase().includes(search.toLowerCase()) ||
              d.city.toLowerCase().includes(search.toLowerCase())
          )
          .slice(0, 3)
          .map((d) => ({
            id: `deal-${d.id}`,
            title: d.businessName,
            subtitle: `${d.contactPerson} • ${d.city}${canOpenDealerLedger ? ` • Limit: Rs. ${d.creditLimit.toLocaleString()}` : ''}`,
            icon: <Users className="w-4 h-4 text-[#7c3aed]" />,
            action: () => setActiveRoute(canOpenDealerLedger ? `/dealers/${d.id}` : '/dealers'),
            category: 'Dealers',
          }))
      : [];

  const mobileUnitMatches: PaletteItem[] =
    isFeatureEnabled('mobiles.imei_inventory') && search.trim().length >= 2
      ? mobileUnits
          .filter(
            (u) =>
              u.imei.toLowerCase().includes(search.toLowerCase()) ||
              u.modelName.toLowerCase().includes(search.toLowerCase()) ||
              u.lotNumber.toLowerCase().includes(search.toLowerCase())
          )
          .slice(0, 4)
          .map((u) => ({
            id: `mob-${u.id}`,
            title: `${u.modelName} (${u.storage} · ${u.color})`,
            subtitle: `IMEI ${u.imei} · ${u.status.toUpperCase()} · ${u.ptaStatus} · Lot ${u.lotNumber} · Rs. ${u.sellingPrice.toLocaleString()}`,
            icon: <Smartphone className="w-4 h-4 text-primary" />,
            action: () => setActiveRoute('/inventory/mobiles'),
            category: 'Mobile IMEI',
          }))
      : [];

  // Filter navigation items
  const filteredNavItems = navigationItems.filter(
    (item) =>
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.subtitle.toLowerCase().includes(search.toLowerCase()) ||
      item.category.toLowerCase().includes(search.toLowerCase())
  );

  const allItems = [...mobileUnitMatches, ...productMatches, ...dealerMatches, ...filteredNavItems];

  // Keyboard navigation inside palette
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, allItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + allItems.length) % Math.max(1, allItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (allItems[selectedIndex]) {
        allItems[selectedIndex].action();
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-6 pt-[10vh] sm:pt-[14vh] no-print">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          onClick={onClose}
        />

        {/* Command Box */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -10 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="relative w-full max-w-2xl bg-white border border-[#dde5dc] rounded-2xl shadow-2xl z-10 overflow-hidden flex flex-col max-h-[75vh]"
        >
          {/* Search Header */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#dde5dc] bg-[#f9fafb]">
            <Search className="w-5 h-5 text-primary shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelectedIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder="Type a command, jump to section, search SKU or dealer..."
              className="flex-1 bg-transparent text-sm text-[#1b1f1c] placeholder-[#9ca3af] focus:outline-none font-medium"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="text-xs text-[#6b7280] hover:text-[#1b1f1c] bg-[#e5e7eb] px-1.5 py-0.5 rounded cursor-pointer"
              >
                Clear
              </button>
            )}
            <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-1 text-[10px] font-mono font-semibold text-[#6b7280] bg-white border border-[#d1d5db] rounded shadow-2xs">
              ESC
            </kbd>
          </div>

          {/* Results List */}
          <div className="p-2 overflow-y-auto flex-1 divide-y divide-gray-100 scroll-smooth">
            {allItems.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-xs font-semibold text-[#6b7280]">
                  No matching sections, products, or commands found for "{search}".
                </p>
                <p className="text-[11px] text-[#9ca3af]">
                  Try searching for an enabled section or command.
                </p>
              </div>
            ) : (
              allItems.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    onClick={() => {
                      item.action();
                      onClose();
                    }}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-colors scroll-my-1.5 ${
                      isSelected
                        ? 'bg-primary/10 border border-primary/20 text-[#1b1f1c]'
                        : 'hover:bg-[#f3f4f6] text-[#374151]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`p-2 rounded-lg shrink-0 ${
                          isSelected ? 'bg-white shadow-2xs' : 'bg-[#f3f4f6]'
                        }`}
                      >
                        {item.icon}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate flex items-center gap-2">
                          <span>{item.title}</span>
                          <span className="text-[10px] font-semibold text-[#6b7280] uppercase tracking-wider px-1.5 py-0.5 bg-[#f3f4f6] rounded">
                            {item.category}
                          </span>
                          {item.locked && <LockBadge compact />}
                        </div>
                        <div className="text-[11px] text-[#6b7280] truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSelected && (
                        <div className="flex items-center gap-1 text-[11px] font-semibold text-primary">
                          <span>{item.locked ? 'Upgrade' : 'Select'}</span>
                          <CornerDownLeft className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer keyboard hints */}
          <div className="px-4 py-2.5 bg-[#f9fafb] border-t border-[#dde5dc] flex items-center justify-between text-[11px] text-[#6b7280] shrink-0">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-white border border-[#d1d5db] rounded shadow-2xs text-[10px]">↑↓</kbd>{' '}
                Navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-white border border-[#d1d5db] rounded shadow-2xs text-[10px]">↵</kbd>{' '}
                Open
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 bg-white border border-[#d1d5db] rounded shadow-2xs text-[10px]">ESC</kbd>{' '}
                Close
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
