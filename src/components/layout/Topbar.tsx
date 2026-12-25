import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { PtaBadge } from '../shared/PtaBadge';
import {
  Menu,
  Search,
  PlusCircle,
  Bell,
  MapPin,
  CheckCircle,
  AlertTriangle,
  LogOut,
  Trash2,
  Sparkles,
  Smartphone,
  User,
  Store,
  Plus,
  RefreshCw,
  KeyRound,
  ShieldCheck,
  WifiOff,
} from '../icons';
import { Button } from '../ui/Button';
import { NotificationDropdown } from './NotificationDropdown';
import { ConfirmDialog } from '../shared/ConfirmDialog';
import { LockBadge } from '../shared/FeatureGate';
import { BRAND_CONFIG } from '../../config/brand';
import { OWNER_PORTAL_CONFIG } from '../../config/ownerPortal';
import { PWAInstallButton } from '../shared/PWAInstallButton';
import { useFeature } from '../../hooks/useFeature';
import { formatMobileSpecs, formatMobileUnitTitle } from '../../lib/mobileHelpers';
import { computeUniquePendingSyncCount } from '../../lib/outboxHelpers';

export interface TopbarProps {
  onToggleMobileMenu?: () => void;
  onOpenCommandPalette?: () => void;
}

export const Topbar: React.FC<TopbarProps> = ({ onToggleMobileMenu, onOpenCommandPalette }) => {
  const {
    currentUser,
    switchRole,
    logout,
    notifications = [],
    products = [],
    mobileUnits = [],
    getProductStock,
    getProductShelves,
    activeRoute,
    setActiveRoute,
    setSidebarCollapsed,
    resetDataToZero,
    seedDemoData,
    openLowStockDrawer,
    getLowStockProducts,
    isCloudSession,
    activeShop,
    userShops,
    switchShopWorkspace,
    setNeedsWorkspaceSetup,
    refreshWorkspaceFromServer,
    isHydratingWorkspace,
    isPlatformAdmin,
    superAdminViewingShop,
    isOnline,
    offlineQueue = [],
    syncOutbox = [],
  } = useApp();

  const offlinePendingBadgeCount = computeUniquePendingSyncCount(syncOutbox, offlineQueue);

  const isSuperAdminMode =
    isPlatformAdmin &&
    !superAdminViewingShop &&
    (activeRoute === '/admin' || activeRoute.startsWith('/admin/'));

  const commandPaletteFeat = useFeature('platform.command_palette');
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const productsFeat = useFeature('inventory.products_catalog');
  const lowStockFeat = useFeature('inventory.low_stock_alerts');
  const racksFeat = useFeature('inventory.racks_shelves');
  const notificationsFeat = useFeature('admin.notifications');
  const posFeat = useFeature('pos.checkout');
  const multiShopFeat = useFeature('platform.multi_shop');
  const dataToolsFeat = useFeature('platform.data_tools');

  const showTopSearchBar =
    !isSuperAdminMode &&
    (commandPaletteFeat.enabled || mobilesFeat.enabled || productsFeat.enabled);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isZeroResetConfirmOpen, setIsZeroResetConfirmOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const unreadNotifCount = React.useMemo(
    () => (notificationsFeat.enabled ? (notifications || []).filter((n) => !n?.read).length : 0),
    [notificationsFeat.enabled, notifications]
  );
  const lowStockItems = React.useMemo(
    () => (lowStockFeat.enabled && getLowStockProducts ? getLowStockProducts() : []),
    [lowStockFeat.enabled, getLowStockProducts]
  );

  // Search Results filtering (Products + Serialized Mobile IMEI Units)
  const searchResults = React.useMemo(() => {
    if (!productsFeat.enabled) return [];
    if (!searchQuery || searchQuery.trim().length < 2) return [];
    const q = searchQuery.toLowerCase().trim();
    return (products || [])
      .filter(
        (p) =>
          p.name?.toLowerCase().includes(q) ||
          p.sku?.toLowerCase().includes(q) ||
          p.barcode?.includes(q) ||
          p.brandName?.toLowerCase().includes(q) ||
          p.categoryName?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [products, searchQuery, productsFeat.enabled]);

  const mobileSearchResults = React.useMemo(() => {
    if (!mobilesFeat.enabled) return [];
    if (!searchQuery || searchQuery.trim().length < 2) return [];
    const q = searchQuery.toLowerCase().trim();
    return (mobileUnits || [])
      .filter(
        (u) =>
          u.imei?.toLowerCase().includes(q) ||
          u.modelName?.toLowerCase().includes(q) ||
          u.lotNumber?.toLowerCase().includes(q) ||
          u.storage?.toLowerCase().includes(q) ||
          u.color?.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [mobileUnits, searchQuery, mobilesFeat.enabled]);

  // Click outside to close dropdowns
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Format Breadcrumbs from route
  const getBreadcrumb = () => {
    if (activeRoute === '/admin') return 'Owner Dashboard / Overview';
    if (activeRoute === '/admin/shops') return 'Owner Dashboard / Branches';
    if (activeRoute === '/admin/modules') return 'Owner Dashboard / Branch Features';
    if (activeRoute === '/admin/sales') return 'Owner Dashboard / Overall Report';
    if (activeRoute === '/dashboard') return 'Dashboard';
    if (activeRoute === '/sales/new') return 'Selling / New Sale (POS)';
    if (activeRoute === '/sales') return 'Selling / Sales Invoices';
    if (activeRoute === '/payments') return 'Selling / Customer Payments';
    if (activeRoute === '/cash-register') return 'Billing & Cash / Daily Closing';
    if (activeRoute === '/expenses') return 'Billing & Cash / Shop Expenses';
    if (activeRoute === '/dealers') return 'Dealers / Customer Directory';
    if (activeRoute.startsWith('/dealers/')) return 'Dealers / Customer Ledger Profile';
    if (activeRoute === '/products') return 'Inventory / Product Catalog';
    if (activeRoute === '/inventory/mobiles') return 'Inventory / Mobile Phones (IMEI)';
    if (activeRoute === '/inventory') return 'Inventory / Shelf-Wise Overview';
    if (activeRoute === '/inventory/movements') return 'Inventory / Stock Movements';
    if (activeRoute === '/inventory/adjustments') return 'Inventory / Stock Adjustments';
    if (activeRoute === '/catalog/categories') return 'Catalog / Categories';
    if (activeRoute === '/catalog/brands') return 'Catalog / Brands';
    if (activeRoute === '/catalog/shelves') return 'Catalog / Physical Shelves';
    if (activeRoute === '/reports') return 'Reports / Analytics Hub';
    if (activeRoute === '/reports/sales') return 'Reports / Sales Report';
    if (activeRoute === '/reports/receivables') return 'Reports / Receivables Report';
    if (activeRoute === '/reports/inventory') return 'Reports / Inventory Report';
    if (activeRoute === '/reports/employee-activity') return 'Reports / Employee Activity';
    if (activeRoute === '/employees') return 'Administration / Employees';
    if (activeRoute === '/roles') return 'Administration / Roles & Permissions';
    if (activeRoute === '/audit-log') return 'Administration / System Audit Log';
    if (activeRoute === '/settings') return 'Settings / System & Backend';
    if (activeRoute === '/settings/business') return 'Settings / Business Profile';
    if (activeRoute === '/settings/credit-policy') return 'Settings / Credit Policy';
    if (activeRoute === '/notifications') return 'System Notifications';
    return activeRoute.replace('/', '').toUpperCase();
  };

  const handleProductSelect = (_productId: string) => {
    setSearchOpen(false);
    setSearchQuery('');
    if (activeRoute === '/sales/new') {
      // already in new sale
    } else if (productsFeat.enabled) {
      setActiveRoute('/products');
    }
  };

  const searchPlaceholder =
    mobilesFeat.enabled && productsFeat.enabled
      ? 'Search IMEI, iPhone model, SKU, Brand, Barcode...'
      : mobilesFeat.enabled
        ? 'Search IMEI, Phone Model, Storage, Lot...'
        : productsFeat.enabled
          ? 'Search Product Name, SKU, Brand, Barcode...'
          : 'Quick jump (⌘K)...';

  return (
    <header className="sticky top-0 z-30 h-[60px] bg-white border-b border-[#dde5dc] px-2.5 sm:px-6 flex items-center justify-between gap-1 sm:gap-4 shadow-xs">
      {/* Left: Hamburger & Breadcrumbs */}
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 shrink-0">
        <button
          onClick={() => {
            if (onToggleMobileMenu && window.innerWidth < 1024) {
              onToggleMobileMenu();
            } else {
              setSidebarCollapsed((prev) => !prev);
            }
          }}
          className="p-1.5 sm:p-2 -ml-1 sm:-ml-2 rounded-lg text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer shrink-0"
          aria-label="Toggle navigation sidebar"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex sm:hidden items-center gap-1.5 shrink-0">
          <div className="w-6 h-6 rounded overflow-hidden shrink-0">
            <img src={BRAND_CONFIG.logoPrimaryBg} alt={BRAND_CONFIG.name} className="w-full h-full object-cover" />
          </div>
          <span className="font-bold text-xs uppercase tracking-wider text-[#1b1f1c] hidden min-[375px]:inline">
            {BRAND_CONFIG.name}
          </span>
        </div>

        <div className="hidden sm:flex items-center text-xs font-semibold text-[#1b1f1c] truncate">
          <span className="truncate">{getBreadcrumb()}</span>
        </div>
      </div>

      {/* Center: Global Product Search with 4 Facts & Command Palette Trigger */}
      {showTopSearchBar ? (
        <div ref={searchRef} className="relative flex-1 max-w-[420px] hidden md:block">
          <div className="relative flex items-center">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6b7280]" />
            <input
              type="text"
              value={searchQuery}
              readOnly={!mobilesFeat.enabled && !productsFeat.enabled}
              onClick={() => {
                if (!mobilesFeat.enabled && !productsFeat.enabled && commandPaletteFeat.enabled) {
                  onOpenCommandPalette?.();
                }
              }}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => {
                if (mobilesFeat.enabled || productsFeat.enabled) {
                  setSearchOpen(true);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full h-9 pl-9 pr-20 bg-[#f7f8f4] text-xs text-[#1b1f1c] border border-[#dde5dc] rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white placeholder:text-[#9ca3af] transition-all"
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-14 top-1/2 -translate-y-1/2 text-xs text-[#9ca3af] hover:text-[#1b1f1c]"
              >
                ×
              </button>
            ) : null}
            {commandPaletteFeat.enabled && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-[#6b7280] bg-[#eef2f5] hover:bg-[#dde5dc] border border-[#d1d5db] transition-colors cursor-pointer flex items-center gap-0.5"
                title="Open Command Palette (Cmd+K / Ctrl+K)"
              >
                <span>⌘K</span>
              </button>
            )}
          </div>

          {/* Search Results Dropdown (Mobile IMEIs + Catalog Products) */}
          {searchOpen &&
            (mobilesFeat.enabled || productsFeat.enabled) &&
            searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 top-full mt-1.5 w-full bg-white border border-[#dde5dc] rounded-xl shadow-xl z-50 overflow-hidden divide-y divide-[#dde5dc]/60 max-h-[420px] overflow-y-auto">
                {mobilesFeat.enabled && mobileSearchResults.length > 0 && (
                  <>
                    <div className="px-3 py-2 bg-[#eef7f0] text-[10px] font-bold text-primary uppercase tracking-wider flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Smartphone className="w-3 h-3" />
                        Serialized Mobile Units (IMEI)
                      </span>
                      <span>{mobileSearchResults.length} found</span>
                    </div>
                    {mobileSearchResults.map((unit) => (
                      <div
                        key={unit.id}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                          setActiveRoute('/inventory/mobiles');
                        }}
                        className="p-3 hover:bg-primary-light transition-colors cursor-pointer flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <h4 className="text-xs font-bold text-[#1b1f1c] truncate">
                            {formatMobileUnitTitle(unit)}
                            {formatMobileSpecs(unit, { includePta: false, includeBhSuffix: false })
                              ? ` · ${formatMobileSpecs(unit, { includePta: false, includeBhSuffix: false })}`
                              : ''}
                          </h4>
                          <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-[#6b7280] mt-0.5 font-mono">
                            <span>IMEI {unit.imei}</span>
                            <span>·</span>
                            <PtaBadge status={unit.ptaStatus} imgClassName="h-3.5 w-auto" />
                          </div>
                          <div className="text-[11px] text-[#6b7280] mt-0.5 truncate">
                            Lot {unit.lotNumber}
                            {unit.status === 'sold' && unit.soldToDealerName
                              ? ` · Sold to ${unit.soldToDealerName}`
                              : racksFeat.enabled && unit.shelfNumber
                                ? ` · Shelf ${unit.shelfNumber}`
                                : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-bold font-mono text-[#1b1f1c]">
                            Rs. {unit.sellingPrice.toLocaleString()}
                          </div>
                          <div
                            className={`text-[11px] font-semibold mt-1 uppercase ${unit.status === 'available'
                              ? 'text-[#16a34a]'
                              : unit.status === 'sold'
                                ? 'text-[#6b7280]'
                                : 'text-[#b45309]'
                              }`}
                          >
                            {unit.status}
                          </div>
                        </div>
                      </div>
                    ))}
                  </>
                )}

                {productsFeat.enabled && (
                  <>
                    <div className="px-3 py-2 bg-[#f7f8f4] text-[10px] font-bold text-[#6b7280] uppercase tracking-wider flex items-center justify-between">
                      <span>Matching Catalog Products</span>
                      <span>{searchResults.length} found</span>
                    </div>

                    {searchResults.length === 0 && mobileSearchResults.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#6b7280]">
                        No items found matching "{searchQuery}".
                      </div>
                    ) : searchResults.length === 0 ? (
                      <div className="p-3 text-center text-[11px] text-[#6b7280]">
                        No accessory catalog matches.
                      </div>
                    ) : (
                      searchResults.map((product) => {
                        const totalStock = getProductStock(product.id);
                        const shelves = getProductShelves(product.id);
                        const shelfStr =
                          shelves.length > 0
                            ? shelves.map((s) => `${s.shelfNumber} (${s.quantity})`).join(', ')
                            : 'Unassigned';

                        return (
                          <div
                            key={product.id}
                            onClick={() => handleProductSelect(product.id)}
                            className="p-3 hover:bg-primary-light transition-colors cursor-pointer flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0 flex-1">
                              <h4 className="text-xs font-bold text-[#1b1f1c] truncate">
                                {product.name}
                              </h4>
                              <div className="flex items-center gap-2 text-[11px] text-[#6b7280] mt-0.5">
                                <span className="font-mono bg-[#f2f5ef] px-1 rounded border border-[#dde5dc]">
                                  {product.sku}
                                </span>
                                <span>•</span>
                                <span>{product.brandName}</span>
                              </div>

                              {racksFeat.enabled && (
                                <div className="flex items-center gap-1.5 text-[11px] text-primary font-medium mt-1">
                                  <MapPin className="w-3 h-3 text-primary shrink-0" />
                                  <span className="truncate">{shelfStr}</span>
                                </div>
                              )}
                            </div>

                            <div className="text-right shrink-0">
                              <div className="text-xs font-bold text-[#1b1f1c]">
                                Rs. {product.sellingPrice.toLocaleString()}
                              </div>
                              <div
                                className={`text-[11px] font-semibold mt-1 ${totalStock <= product.minStockLevel
                                  ? 'text-[#dc2626]'
                                  : 'text-[#16a34a]'
                                  }`}
                              >
                                {totalStock} in stock
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </>
                )}

                {!productsFeat.enabled && mobileSearchResults.length === 0 && (
                  <div className="p-6 text-center text-xs text-[#6b7280]">
                    No IMEIs found matching "{searchQuery}".
                  </div>
                )}
              </div>
            )}
        </div>
      ) : (
        <div className="flex-1 hidden md:block" />
      )}

      {/* Right Controls: Search -> Notifications -> Sale -> User (far right) */}
      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <PWAInstallButton />

        {!isOnline && (
          <div
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full border-x-gray-50 dark:border-x-gray-950/40  text-border-x-gray-700 dark:text-border-x-gray-400 text-[11px] font-semibold tracking-tight shadow-2xs shrink-0 select-none cursor-default"
            title="Offline Mode — Working locally. Changes are stored safely on this device and will sync automatically when your internet connection is restored."
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-gray-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 border-x-gray-500" />
            </span>
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Offline</span>
            {offlinePendingBadgeCount > 0 && (
              <span
                className="hidden md:inline px-1 py-0.2 rounded-full border-x-gray-200/60 dark:border-x-gray-800/60 text-[10px] font-mono"
                title={`${offlinePendingBadgeCount} pending local transaction(s) queued for sync`}
              >
                {offlinePendingBadgeCount}
              </span>
            )}
          </div>
        )}

        {isSuperAdminMode ? (
          OWNER_PORTAL_CONFIG.allowBranchManagement ? (
            <Button
              size="sm"
              variant="primary"
              onClick={() => window.dispatchEvent(new CustomEvent('munshi:open-create-shop'))}
              leftIcon={<PlusCircle className="w-3.5 h-3.5 shrink-0" />}
              className="font-semibold shadow-2xs whitespace-nowrap px-2.5 py-1 sm:px-3 sm:py-1.5 text-xs shrink-0"
            >
              <span className="hidden sm:inline">Create Branch</span>
              <span className="sm:hidden">New Branch</span>
            </Button>
          ) : null
        ) : (
          <>
            {/* Low Stock Reorder Drawer Trigger (Desktop) */}
            {lowStockFeat.enabled && lowStockItems.length > 0 && (
              <button
                onClick={openLowStockDrawer}
                className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#fff8e8] hover:bg-[#fef3c7] text-[#b45309] border border-[#fde68a] text-xs font-bold transition-all cursor-pointer shadow-2xs group shrink-0"
                title="View products at or below reorder point"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#d97706] group-hover:scale-110 transition-transform" />
                <span>{lowStockItems.length} Reorder Alert{lowStockItems.length > 1 ? 's' : ''}</span>
              </button>
            )}

            {/* Quick Search Button (Mobile) */}
            {commandPaletteFeat.enabled && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                className="p-1.5 sm:p-2 rounded-lg text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer md:hidden shrink-0"
                title="Open Quick Search (Cmd+K)"
                aria-label="Open quick search"
              >
                <Search className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            )}

            {/* Notification Bell */}
            {notificationsFeat.enabled ? (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative p-1.5 sm:p-2 rounded-lg text-[#4b5563] hover:text-[#1b1f1c] hover:bg-[#f2f5ef] transition-colors cursor-pointer"
                  aria-label="View system notifications"
                >
                  <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute top-1 right-1 w-2 h-2 bg-[#dc2626] rounded-full ring-2 ring-white" />
                  )}
                </button>

                <NotificationDropdown isOpen={notifOpen} onClose={() => setNotifOpen(false)} />
              </div>
            ) : notificationsFeat.locked ? (
              <button
                type="button"
                onClick={notificationsFeat.openUpgrade}
                className="relative p-1.5 sm:p-2 rounded-lg text-amber-700 hover:bg-amber-50 transition-colors cursor-pointer shrink-0"
                title="Notifications require Team & Governance Pack"
                aria-label="Notifications upgrade required"
              >
                <Bell className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="absolute top-1 right-1 w-2 h-2 bg-amber-500 rounded-full ring-2 ring-white" />
              </button>
            ) : null}

            {/* New Sale Primary Shortcut Button */}
            {posFeat.enabled ? (
              <Button
                size="sm"
                variant="primary"
                onClick={() => setActiveRoute('/sales/new')}
                leftIcon={<PlusCircle className="w-3.5 h-3.5 shrink-0" />}
                className="font-semibold shadow-2xs whitespace-nowrap px-2 py-1 sm:px-3 sm:py-1.5 text-xs shrink-0"
              >
                <span className="hidden sm:inline">New Sale</span>
                <span className="sm:hidden">Sale</span>
              </Button>
            ) : posFeat.locked ? (
              <button
                type="button"
                onClick={posFeat.openUpgrade}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 text-xs font-semibold cursor-pointer shrink-0"
              >
                <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">New Sale</span>
                <LockBadge compact />
              </button>
            ) : null}
          </>
        )}

        {/* User Profile Icon & Dropdown (Far Right Corner) */}
        <div ref={userMenuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setUserMenuOpen((prev) => !prev)}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${userMenuOpen
              ? 'bg-[#e6ece2] border-[#cdd8ca] text-[#1b1f1c]'
              : 'bg-[#f2f5ef] hover:bg-[#e6ece2] border-[#dde5dc] text-[#4b5563] hover:text-[#1b1f1c]'
              }`}
            title={`${currentUser.name} - Account & Role Management`}
            aria-label="Account and profile menu"
            aria-expanded={userMenuOpen}
          >
            <User className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 top-full mt-2 w-68 bg-white border border-[#dde5dc] rounded-xl shadow-xl z-50 p-2 space-y-1">
              <div className="px-3 py-2 border-b border-[#dde5dc] mb-1">
                <div className="text-xs font-bold text-[#1b1f1c]">{currentUser.name}</div>
                <div className="text-[11px] text-[#6b7280] truncate">{currentUser.email}</div>
                {isSuperAdminMode ? (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-primary bg-primary-light px-2 py-1 rounded-md">
                    <ShieldCheck className="w-3 h-3 shrink-0" />
                    <span>Owner View</span>
                  </div>
                ) : (
                  isCloudSession && activeShop && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-primary bg-primary-light px-2 py-1 rounded-md">
                      <Store className="w-3 h-3 shrink-0" />
                      <span className="truncate">{activeShop.shopName}</span>
                      <span className="ml-auto uppercase opacity-80">{activeShop.role.replace('_', ' ')}</span>
                    </div>
                  )
                )}
              </div>

              {isSuperAdminMode && (
                <div className="pb-1 border-b border-[#dde5dc] space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      window.dispatchEvent(new CustomEvent('munshi:open-admin-password'));
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1b1f1c] hover:bg-[#f2f5ef] flex items-center gap-2 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-primary" />
                    <span>Change Password</span>
                  </button>
                </div>
              )}

              {!isSuperAdminMode && isCloudSession && (
                <div className="pb-1 border-b border-[#dde5dc] space-y-1">
                  {multiShopFeat.enabled && userShops.length > 1 && (
                    <>
                      <div className="px-3 pt-1 text-[10px] font-bold text-[#6b7280] uppercase tracking-wider">
                        Switch Shop Workspace
                      </div>
                      {userShops.map((shop) => (
                        <button
                          key={shop.shopId}
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            if (shop.shopId !== activeShop?.shopId) {
                              void switchShopWorkspace(shop.shopId);
                            }
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${shop.shopId === activeShop?.shopId
                            ? 'bg-primary-light text-primary'
                            : 'hover:bg-[#f2f5ef] text-[#1b1f1c]'
                            }`}
                        >
                          <span className="truncate">{shop.shopName}</span>
                          {shop.shopId === activeShop?.shopId && <CheckCircle className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      ))}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      void refreshWorkspaceFromServer();
                    }}
                    disabled={isHydratingWorkspace}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#1b1f1c] hover:bg-[#f2f5ef] flex items-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-primary ${isHydratingWorkspace ? 'animate-spin' : ''}`} />
                    <span>{isHydratingWorkspace ? 'Refreshing Cloud Data...' : 'Refresh from Cloud DB'}</span>
                  </button>
                  {OWNER_PORTAL_CONFIG.allowBranchManagement && multiShopFeat.enabled ? (
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        setNeedsWorkspaceSetup(true);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-primary hover:bg-primary-light flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>New Shop Workspace</span>
                    </button>
                  ) : OWNER_PORTAL_CONFIG.allowBranchManagement && multiShopFeat.locked ? (
                    <button
                      type="button"
                      onClick={() => {
                        setUserMenuOpen(false);
                        multiShopFeat.openUpgrade();
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-800 hover:bg-amber-50 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Plus className="w-3.5 h-3.5" />
                        <span>New Shop Workspace</span>
                      </span>
                      <LockBadge compact />
                    </button>
                  ) : null}
                </div>
              )}

              {import.meta.env.DEV && !isCloudSession && (
                <div className="pt-1 pb-1">
                  <div className="px-3 py-1 text-[10px] font-bold text-[#b45309] bg-[#fef3c7] rounded-md mx-1 mb-1 uppercase tracking-wider flex items-center justify-between">
                    <span>Dev Role Emulation:</span>
                    <span className="text-[9px] font-mono lowercase">dev-only</span>
                  </div>

                  <button
                    onClick={() => {
                      switchRole('owner');
                      setUserMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${currentUser.role === 'owner' ? 'bg-primary-light text-primary' : 'hover:bg-[#f2f5ef] text-[#1b1f1c]'
                      }`}
                  >
                    <span>Hamza Malik (Owner / Admin)</span>
                    {currentUser.role === 'owner' && <CheckCircle className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    onClick={() => {
                      switchRole('manager');
                      setUserMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${currentUser.role === 'manager' ? 'bg-primary-light text-primary' : 'hover:bg-[#f2f5ef] text-[#1b1f1c]'
                      }`}
                  >
                    <span>Tariq Mehmood (Store Manager)</span>
                    {currentUser.role === 'manager' && <CheckCircle className="w-3.5 h-3.5" />}
                  </button>

                  <button
                    onClick={() => {
                      switchRole('sales_worker');
                      setUserMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${currentUser.role === 'sales_worker' ? 'bg-primary-light text-primary' : 'hover:bg-[#f2f5ef] text-[#1b1f1c]'
                      }`}
                  >
                    <span>Bilal Khan (Sales Worker)</span>
                    {currentUser.role === 'sales_worker' && <CheckCircle className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}

              <div className="pt-2 border-t border-[#dde5dc] mt-1 space-y-1">
                {!isSuperAdminMode && currentUser.role === 'owner' && dataToolsFeat.enabled ? (
                  <>
                    {!isCloudSession && (
                      <button
                        onClick={() => {
                          seedDemoData();
                          setUserMenuOpen(false);
                        }}
                        className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#15803d] hover:bg-[#f0fdf4] flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#16a34a]" />
                        <span>Seed Demo Data</span>
                      </button>
                    )}

                    {/* RESET DATABASE TO ZERO BUTTON (Owner Only) */}
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        setIsZeroResetConfirmOpen(true);
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-[#b91c1c] hover:bg-[#fef2f2] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#dc2626]" />
                      <span>Reset Data to Zero</span>
                    </button>
                  </>
                ) : !isSuperAdminMode && currentUser.role === 'owner' && dataToolsFeat.locked ? (
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      dataToolsFeat.openUpgrade();
                    }}
                    className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-800 hover:bg-amber-50 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                      <span>Workspace Data Tools</span>
                    </span>
                    <LockBadge compact />
                  </button>
                ) : null}

                {/* SECURE LOGOUT BUTTON */}
                <button
                  onClick={() => {
                    setUserMenuOpen(false);
                    setIsLogoutConfirmOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-[#dc2626] bg-[#fef2f2] hover:bg-[#fee2e2] flex items-center gap-2 cursor-pointer transition-colors border border-[#fecaca]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out / Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Logout Confirmation Dialog */}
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

      {/* Reset Data to Zero Confirmation Dialog */}
      <ConfirmDialog
        isOpen={isZeroResetConfirmOpen}
        onClose={() => setIsZeroResetConfirmOpen(false)}
        onConfirm={() => {
          setIsZeroResetConfirmOpen(false);
          resetDataToZero();
        }}
        title="Reset Entire Database to Zero"
        message="Are you sure you want to reset all data to a clean initial zero state? All sales invoices, payments, inventory racks, categories, and products will be permanently wiped clean."
        confirmLabel="Yes, Reset to Zero"
        confirmVariant="destructive"
      />
    </header>
  );
};
