import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getCatalogModuleLabel } from '../../lib/featureFlags';
import {
  LayoutDashboard,
  ShoppingCart,
  Receipt,
  CreditCard,
  Banknote,
  Users,
  Package,
  Boxes,
  ArrowLeftRight,
  SlidersHorizontal,
  FolderTree,
  FileText,
  UserCheck,
  ShieldCheck,
  History,
  Settings,
  ChevronLeft,
  ChevronRight,
  X,
  LogOut,
  Smartphone,
  Store,
  TrendingUp,
  User,
  Wallet,
  type AppIcon,
} from '../icons';
import { Tooltip } from '../ui/Tooltip';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { LockBadge } from '../shared/FeatureGate';
import { BRAND_CONFIG, PRODUCT_BRAND } from '../../config/brand';
import { evaluateAnyFeatureAccess, type FeatureKey } from '../../lib/featureFlags';

interface NavItem {
  id: string;
  label: string;
  route: string;
  icon: AppIcon;
  badge?: number | string;
  badgeVariant?: 'danger' | 'warning' | 'primary';
  roles: ('owner' | 'manager' | 'sales_worker')[];
  /** Route is accessible if ANY of these features is enabled. Empty = always accessible. */
  features?: FeatureKey[];
}

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isMobileOpen, onCloseMobile }) => {
  const {
    currentUser,
    logout,
    activeRoute,
    setActiveRoute,
    sidebarCollapsed,
    setSidebarCollapsed,
    products,
    mobileUnits,
    getProductStock,
    resolvedFeatures,
    isFeatureEnabled,
    openUpgradeModal,
    businessSettings,
    isPlatformAdmin,
    superAdminViewingShop,
  } = useApp();

  const isSuperAdminMode =
    isPlatformAdmin &&
    !superAdminViewingShop &&
    (activeRoute === '/admin' || activeRoute.startsWith('/admin/'));

  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);

  const showLowStockBadge =
    isFeatureEnabled('inventory.products_catalog') && isFeatureEnabled('inventory.low_stock_alerts');
  const showMobileBadge = isFeatureEnabled('mobiles.imei_inventory');

  // Calculate low stock accessory products count
  const lowStockCount = React.useMemo(() => {
    if (!showLowStockBadge) return 0;
    return products.filter((p) => {
      if (p.trackingType === 'serialized') return false;
      const stock = getProductStock(p.id);
      return stock <= p.minStockLevel;
    }).length;
  }, [products, getProductStock, showLowStockBadge]);

  const availableMobileCount = React.useMemo(() => {
    if (!showMobileBadge) return 0;
    return (mobileUnits || []).filter((u) => u.status === 'available').length;
  }, [mobileUnits, showMobileBadge]);

  const navGroups: NavGroup[] = [
    {
      id: 'dash',
      title: 'HOME',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          route: '/dashboard',
          icon: LayoutDashboard,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['dashboard.overview'],
        },
      ],
    },
    {
      id: 'selling',
      title: 'BILLING & CASH',
      items: [
        {
          id: 'new-sale',
          label: 'New Bill (POS)',
          route: '/sales/new',
          icon: ShoppingCart,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['pos.checkout'],
        },
        {
          id: 'sales',
          label: 'Bills & Invoices',
          route: '/sales',
          icon: Receipt,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['sales.history'],
        },
        {
          id: 'payments',
          label: 'Cash In / Payments',
          route: '/payments',
          icon: CreditCard,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['payments.receipts'],
        },
        {
          id: 'cash-register',
          label: 'Daily Closing',
          route: '/cash-register',
          icon: Banknote,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['payments.receipts', 'dashboard.overview'],
        },
        {
          id: 'expenses',
          label: 'Expenses',
          route: '/expenses',
          icon: Wallet,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['expenses.management'],
        },
      ],
    },
    {
      id: 'dealers-grp',
      title: 'CUSTOMERS & SHOPS',
      items: [
        {
          id: 'dealers',
          label: 'Customers & Shops',
          route: '/dealers',
          icon: Users,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['dealers.directory'],
        },
      ],
    },
    {
      id: 'inventory-grp',
      title: 'STOCK MANAGEMENT',
      items: [
        {
          id: 'mobile-phones',
          label: 'Phones (IMEI)',
          route: '/inventory/mobiles',
          icon: Smartphone,
          badge: availableMobileCount > 0 ? availableMobileCount : undefined,
          badgeVariant: 'primary',
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['mobiles.imei_inventory'],
        },
        {
          id: 'products',
          label: getCatalogModuleLabel(resolvedFeatures).stockTitle,
          route: '/products',
          icon: Package,
          badge: lowStockCount > 0 ? lowStockCount : undefined,
          badgeVariant: 'warning',
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['inventory.products_catalog'],
        },
        {
          id: 'inventory',
          label: 'Racks & Shelves',
          route: '/inventory',
          icon: Boxes,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['inventory.racks_shelves'],
        },
        {
          id: 'movements',
          label: 'Move Stock',
          route: '/inventory/movements',
          icon: ArrowLeftRight,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['inventory.stock_movements'],
        },
        {
          id: 'adjustments',
          label: 'Fix Stock',
          route: '/inventory/adjustments',
          icon: SlidersHorizontal,
          roles: ['owner', 'manager'],
          features: ['inventory.stock_adjustments'],
        },
        {
          id: 'categories',
          label: 'Categories & Brands',
          route: '/catalog/categories',
          icon: FolderTree,
          roles: ['owner', 'manager', 'sales_worker'],
          features: ['catalog.categories_brands', 'inventory.racks_shelves'],
        },
      ],
    },
    {
      id: 'reports-grp',
      title: 'REPORTS',
      items: [
        {
          id: 'reports-hub',
          label: 'Reports Hub',
          route: '/reports',
          icon: FileText,
          roles: ['owner', 'manager'],
          features: [
            'reports.sales_summary',
            'reports.receivables_aging',
            'reports.stock_valuation',
            'reports.staff_performance',
          ],
        },
      ],
    },
    {
      id: 'admin-grp',
      title: 'SHOP SETTINGS',
      items: [
        {
          id: 'employees',
          label: 'Staff',
          route: '/employees',
          icon: UserCheck,
          roles: ['owner'],
          features: ['admin.staff_management'],
        },
        {
          id: 'roles',
          label: 'Roles & Access',
          route: '/roles',
          icon: ShieldCheck,
          roles: ['owner'],
          features: ['admin.staff_management'],
        },
        {
          id: 'audit',
          label: 'Activity Log',
          route: '/audit-log',
          icon: History,
          roles: ['owner', 'manager'],
          features: ['admin.audit_log'],
        },
        {
          id: 'settings-biz',
          label: 'Settings',
          route: '/settings',
          icon: Settings,
          roles: ['owner'],
          features: [],
        },
      ],
    },
  ];

  const superAdminNavGroups: NavGroup[] = [
    {
      id: 'super-admin-platform',
      title: 'OWNER DASHBOARD',
      items: [
        {
          id: 'sa-overview',
          label: 'Overview',
          route: '/admin',
          icon: LayoutDashboard,
          roles: ['owner', 'manager', 'sales_worker'],
          features: [],
        },
        {
          id: 'sa-shops',
          label: 'Branches',
          route: '/admin/shops',
          icon: Store,
          roles: ['owner', 'manager', 'sales_worker'],
          features: [],
        },
        {
          id: 'sa-modules',
          label: 'Branch Features',
          route: '/admin/modules',
          icon: SlidersHorizontal,
          roles: ['owner', 'manager', 'sales_worker'],
          features: [],
        },
        {
          id: 'sa-sales',
          label: 'Overall Report',
          route: '/admin/sales',
          icon: TrendingUp,
          roles: ['owner', 'manager', 'sales_worker'],
          features: [],
        },
      ],
    },
  ];

  const activeNavGroups = isSuperAdminMode ? superAdminNavGroups : navGroups;

  const handleNavClick = (route: string) => {
    setActiveRoute(route);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/40 z-40 lg:hidden backdrop-blur-xs"
        />
      )}

      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 bg-white border-r border-[#dde5dc] flex flex-col transition-all duration-300 ease-out select-none shadow-lg lg:shadow-none ${isMobileOpen ? 'translate-x-0 w-[260px]' : '-translate-x-full lg:translate-x-0'
          } ${sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-[240px]'}`}
      >
        {/* Brand Header */}
        <div
          className={`h-[60px] border-b border-[#dde5dc] flex items-center shrink-0 ${sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
            }`}
        >
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg overflow-hidden shrink-0 shadow-xs flex items-center justify-center bg-white border border-slate-200/70">
                  <img
                    src={isSuperAdminMode ? BRAND_CONFIG.logoPrimaryBg : businessSettings.logoUrl || BRAND_CONFIG.logoPrimaryBg}
                    alt={isSuperAdminMode ? BRAND_CONFIG.name : businessSettings.businessName || BRAND_CONFIG.name}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full ${!isSuperAdminMode && businessSettings.logoUrl ? 'object-contain p-0.5' : 'object-cover'}`}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-xs font-bold text-[#1b1f1c] uppercase tracking-wider truncate">
                    {isSuperAdminMode ? BRAND_CONFIG.name : businessSettings.businessName || BRAND_CONFIG.name}
                  </h2>
                  <p className="text-[10px] text-primary font-semibold tracking-widest uppercase">
                    {isSuperAdminMode ? 'Owner Dashboard' : 'Wholesale ERP'}
                  </p>
                </div>
              </div>

              {/* Desktop Collapse Button */}
              <Tooltip content="Collapse sidebar" position="bottom">
                <button
                  onClick={() => setSidebarCollapsed(true)}
                  className="hidden lg:flex text-[#6b7280] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] p-1.5 rounded-md transition-colors cursor-pointer"
                  aria-label="Collapse sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </Tooltip>
            </>
          ) : (
            /* When collapsed: single logo that transforms to open/expand icon on hover */
            <Tooltip content="Open sidebar" position="right">
              <button
                onClick={() => setSidebarCollapsed(false)}
                className="group mx-auto w-9 h-9 rounded-lg bg-primary hover:bg-primary-hover flex items-center justify-center shrink-0 shadow-xs cursor-pointer transition-all duration-200 relative overflow-hidden"
                aria-label="Open sidebar"
              >
                {/* Store logo shown by default; fades out on hover */}
                <img
                  src={isSuperAdminMode ? BRAND_CONFIG.logoPrimaryBg : businessSettings.logoUrl || BRAND_CONFIG.logoPrimaryBg}
                  alt={isSuperAdminMode ? BRAND_CONFIG.name : businessSettings.businessName || BRAND_CONFIG.name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${!isSuperAdminMode && businessSettings.logoUrl ? 'object-contain bg-white p-0.5' : 'object-cover'} transition-all duration-200 group-hover:scale-105 group-hover:opacity-0 absolute inset-0 pointer-events-none`}
                />
                {/* Open icon shown on hover */}
                <ChevronRight className="w-5 h-5 text-white transition-all duration-200 scale-75 opacity-0 group-hover:scale-100 group-hover:opacity-100 absolute z-10" />
              </button>
            </Tooltip>
          )}

          {/* Mobile Close Button */}
          <button
            onClick={onCloseMobile}
            className="lg:hidden text-[#6b7280] hover:text-[#1b1f1c] p-1 cursor-pointer"
            aria-label="Close mobile navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Scrollable Area */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-4">
          {activeNavGroups.map((group) => {
            const evaluatedItems = group.items
              .filter((item) => isSuperAdminMode || item.roles.includes(currentUser.role))
              .map((item) => {
                const access = isSuperAdminMode
                  ? { state: 'enabled' as const, primaryEntry: undefined }
                  : evaluateAnyFeatureAccess(item.features || [], resolvedFeatures);
                return { item, access };
              })
              .filter(({ access }) => access.state !== 'disabled');

            if (evaluatedItems.length === 0) return null;

            return (
              <div key={group.id} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-3 py-1 text-[10px] font-bold text-[#9ca3af] uppercase tracking-widest">
                    {group.title}
                  </div>
                )}

                {evaluatedItems.map(({ item, access }) => {
                  const Icon = item.icon;
                  const isLocked = access.state === 'locked';
                  const isActive = !isLocked && activeRoute === item.route;

                  const navButton = (
                    <button
                      onClick={() => {
                        if (isLocked) {
                          const targetKey = access.primaryEntry?.key || item.features?.[0];
                          if (targetKey) openUpgradeModal(targetKey);
                          if (onCloseMobile) onCloseMobile();
                          return;
                        }
                        handleNavClick(item.route);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-all duration-150 cursor-pointer ${isLocked
                        ? 'text-[#6b7280] hover:text-[#1b1f1c] hover:bg-amber-50/70'
                        : isActive
                          ? 'bg-primary-light text-primary font-bold border-l-3 border-primary rounded-l-none pl-[9px]'
                          : 'text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef]'
                        } ${sidebarCollapsed ? 'justify-center px-0 py-2.5 relative' : ''}`}
                    >
                      <Icon
                        active={isActive}
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${isLocked
                          ? 'text-amber-600/85'
                          : isActive
                            ? 'text-primary'
                            : 'text-current'
                          }`}
                      />
                      {!sidebarCollapsed && <span className="truncate flex-1 text-left">{item.label}</span>}
                      {!sidebarCollapsed && isLocked && <LockBadge compact />}
                      {!sidebarCollapsed && !isLocked && item.badge !== undefined && (
                        <span
                          className={`text-[10px] font-bold font-mono px-1.5 py-0.2 rounded-md shrink-0 ${item.badgeVariant === 'primary'
                            ? 'bg-[#e5ede6] text-primary border border-[#bbf7d0]'
                            : item.badgeVariant === 'warning'
                              ? 'bg-[#fff8e8] text-[#b45309] border border-[#fde68a]'
                              : 'bg-[#fee2e2] text-[#dc2626] border border-[#fecaca]'
                            }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {sidebarCollapsed && isLocked && (
                        <span className="absolute top-1.5 right-2 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white" />
                      )}
                    </button>
                  );

                  if (sidebarCollapsed) {
                    const tooltipText = isLocked
                      ? `${item.label} (Upgrade Required)`
                      : item.badge !== undefined
                        ? `${item.label} (${item.badge})`
                        : item.label;

                    return (
                      <Tooltip key={item.id} content={tooltipText} position="right" className="w-full relative flex justify-center">
                        {navButton}
                      </Tooltip>
                    );
                  }

                  return <div key={item.id}>{navButton}</div>;
                })}
              </div>
            );
          })}
        </div>

        {/* Profile & Footer */}
        <div className="border-t border-[#dde5dc] shrink-0 bg-[#f7f8f4]">
          <div className="p-3">
            {!sidebarCollapsed ? (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-full bg-primary text-white flex items-center justify-center shrink-0 shadow-xs">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#1b1f1c] truncate">{currentUser.name}</div>
                    <div className="text-[10px] text-primary font-semibold uppercase tracking-wider">
                      {isSuperAdminMode ? 'Owner' : currentUser.role.replace('_', ' ')}
                    </div>
                  </div>
                </div>
                <Tooltip content="Sign Out" position="top">
                  <button
                    type="button"
                    onClick={() => setIsLogoutConfirmOpen(true)}
                    className="p-1.5 text-[#6b7280] hover:text-[#dc2626] hover:bg-[#fee2e2] rounded-lg transition-colors cursor-pointer"
                    aria-label="Sign Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </Tooltip>
              </div>
            ) : (
              <Tooltip content={`Sign Out (${currentUser.name})`} position="right">
                <button
                  type="button"
                  onClick={() => setIsLogoutConfirmOpen(true)}
                  className="mx-auto w-8 h-8 rounded-full bg-primary text-white hover:bg-[#dc2626] flex items-center justify-center shrink-0 shadow-xs transition-colors cursor-pointer group"
                >
                  <User className="w-4 h-4 group-hover:hidden" />
                  <LogOut className="w-4 h-4 hidden group-hover:block" />
                </button>
              </Tooltip>
            )}
          </div>

          <div
            className={`border-t border-[#dde5dc]/80 ${
              sidebarCollapsed ? 'px-2 py-2 flex justify-center' : 'px-3.5 py-2'
            }`}
          >
            {!sidebarCollapsed ? (
              <div className="text-[10px] text-[#6b7280] text-center tracking-wide">
                Powered by <span className="font-bold text-[#1b1f1c]">{PRODUCT_BRAND.developer}</span>
              </div>
            ) : (
              <Tooltip content={PRODUCT_BRAND.poweredByText} position="right">
                <span className="text-[9px] font-bold text-[#6b7280] tracking-wider uppercase cursor-default">
                  KS
                </span>
              </Tooltip>
            )}
          </div>
        </div>
      </aside>

      {/* Sidebar Logout Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        onConfirm={() => {
          setIsLogoutConfirmOpen(false);
          logout();
        }}
        title="Sign Out"
        message="Are you sure you want to sign out?"
        confirmLabel="Sign Out"
        confirmVariant="destructive"
      />
    </>
  );
};
