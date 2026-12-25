/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Topbar } from './components/layout/Topbar';
import { ToastContainer } from './components/shared/ToastContainer';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { FeatureBlockedPage } from './components/shared/FeatureBlockedPage';
import { ShieldCheck, ArrowLeft } from './components/icons';
import { evaluateRouteAccess, getFirstAccessibleRoute } from './lib/featureFlags';
import { isRestrictedBranchStaff } from './config/ownerPortal';
import { setQueryCacheScope } from './store/useQueryCacheStore';
import { PageContentSkeleton } from './components/ui/Skeleton';

// Lazy-loaded Auth, Drawers & Modals (loaded only when needed)
const AuthPage = React.lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage }))
);
const LowStockNotificationDrawer = React.lazy(() =>
  import('./components/drawers/LowStockNotificationDrawer').then((m) => ({
    default: m.LowStockNotificationDrawer,
  }))
);
const SyncOutboxDrawer = React.lazy(() =>
  import('./components/drawers/SyncOutboxDrawer').then((m) => ({
    default: m.SyncOutboxDrawer,
  }))
);
const CommandPalette = React.lazy(() =>
  import('./components/shared/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const UpgradeRequiredModal = React.lazy(() =>
  import('./components/modals/UpgradeRequiredModal').then((m) => ({
    default: m.UpgradeRequiredModal,
  }))
);

// Lazy-loaded Route Pages
const SuperAdminPortalPage = React.lazy(() =>
  import('./pages/SuperAdminPortalPage').then((m) => ({ default: m.SuperAdminPortalPage }))
);
const DashboardPage = React.lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const NewSalePage = React.lazy(() =>
  import('./pages/NewSalePage').then((m) => ({ default: m.NewSalePage }))
);
const SalesListPage = React.lazy(() =>
  import('./pages/SalesListPage').then((m) => ({ default: m.SalesListPage }))
);
const PaymentsListPage = React.lazy(() =>
  import('./pages/PaymentsListPage').then((m) => ({ default: m.PaymentsListPage }))
);
const DailyRegisterPage = React.lazy(() =>
  import('./pages/DailyRegisterPage').then((m) => ({ default: m.DailyRegisterPage }))
);
const ExpensesPage = React.lazy(() =>
  import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage }))
);
const DealersPage = React.lazy(() =>
  import('./pages/DealersPage').then((m) => ({ default: m.DealersPage }))
);
const DealerDetailPage = React.lazy(() =>
  import('./pages/DealerDetailPage').then((m) => ({ default: m.DealerDetailPage }))
);
const ProductsPage = React.lazy(() =>
  import('./pages/ProductsPage').then((m) => ({ default: m.ProductsPage }))
);
const MobileInventoryPage = React.lazy(() =>
  import('./pages/MobileInventoryPage').then((m) => ({ default: m.MobileInventoryPage }))
);
const InventoryOverviewPage = React.lazy(() =>
  import('./pages/InventoryOverviewPage').then((m) => ({ default: m.InventoryOverviewPage }))
);
const StockMovementsPage = React.lazy(() =>
  import('./pages/StockMovementsPage').then((m) => ({ default: m.StockMovementsPage }))
);
const StockAdjustmentsPage = React.lazy(() =>
  import('./pages/StockAdjustmentsPage').then((m) => ({ default: m.StockAdjustmentsPage }))
);
const CategoriesBrandsShelvesPage = React.lazy(() =>
  import('./pages/CategoriesBrandsShelvesPage').then((m) => ({
    default: m.CategoriesBrandsShelvesPage,
  }))
);
const ReportsHubPage = React.lazy(() =>
  import('./pages/ReportsHubPage').then((m) => ({ default: m.ReportsHubPage }))
);
const EmployeesPage = React.lazy(() =>
  import('./pages/EmployeesPage').then((m) => ({ default: m.EmployeesPage }))
);
const RolesPermissionsPage = React.lazy(() =>
  import('./pages/EmployeesPage').then((m) => ({ default: m.RolesPermissionsPage }))
);
const AuditLogPage = React.lazy(() =>
  import('./pages/AuditLogPage').then((m) => ({ default: m.AuditLogPage }))
);
const SettingsPage = React.lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const NotificationsPage = React.lazy(() =>
  import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);

const AppContent: React.FC = () => {
  const {
    isAuthenticated,
    isRestoringSession,
    isHydratingWorkspace,
    isCloudSession,
    activeShop,
    currentUser,
    needsWorkspaceSetup,
    isPlatformAdmin,
    superAdminViewingShop,
    returnToSuperAdminPortal,
    activeRoute,
    setActiveRoute,
    isLowStockDrawerOpen,
    setIsLowStockDrawerOpen,
    isSyncDrawerOpen,
    setIsSyncDrawerOpen,
    resolvedFeatures,
    isFeatureEnabled,
  } = useApp();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);

  const canUseCommandPalette = isFeatureEnabled('platform.command_palette');
  const canUseLowStockAlerts = isFeatureEnabled('inventory.low_stock_alerts');
  const canUseOfflineSync = isFeatureEnabled('platform.offline_sync');

  // Keep shop-scoped query cache strictly isolated per tenant/demo
  useEffect(() => {
    const nextScope = isCloudSession ? activeShop?.shopId || 'cloud' : 'demo';
    setQueryCacheScope(nextScope);
  }, [isCloudSession, activeShop?.shopId]);

  // Global Keyboard shortcut listener for Command Palette (Cmd+K / Ctrl+K)
  useEffect(() => {
    if (!canUseCommandPalette) {
      setIsCommandPaletteOpen(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUseCommandPalette]);

  // Close drawers automatically if their feature is turned off while open
  useEffect(() => {
    if (!canUseLowStockAlerts && isLowStockDrawerOpen) {
      setIsLowStockDrawerOpen(false);
    }
  }, [canUseLowStockAlerts, isLowStockDrawerOpen, setIsLowStockDrawerOpen]);

  useEffect(() => {
    if (!canUseOfflineSync && isSyncDrawerOpen) {
      setIsSyncDrawerOpen(false);
    }
  }, [canUseOfflineSync, isSyncDrawerOpen, setIsSyncDrawerOpen]);

  const isStaffRestrictedRoute = (route: string) =>
    route === '/reports' ||
    route.startsWith('/reports/') ||
    route === '/employees' ||
    route === '/roles' ||
    route === '/audit-log' ||
    route === '/settings' ||
    route.startsWith('/settings/') ||
    route === '/inventory/adjustments' ||
    route === '/adjustments' ||
    route === '/stock-adjustments';

  const isStaffRestricted =
    isAuthenticated &&
    !needsWorkspaceSetup &&
    !(isPlatformAdmin && !superAdminViewingShop) &&
    isRestrictedBranchStaff(currentUser.role);

  useEffect(() => {
    if (isStaffRestricted && isStaffRestrictedRoute(activeRoute)) {
      setActiveRoute('/dashboard');
    }
  }, [isStaffRestricted, activeRoute, setActiveRoute]);

  // Wait quietly while verifying stored cloud token on refresh (prevents Login flash)
  if (isRestoringSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8f5] text-[#1b1f1c]">
        <div className="flex flex-col items-center gap-3 text-xs font-semibold text-[#4b5563]">
          <div className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
          <span>Restoring your workspace...</span>
        </div>
      </div>
    );
  }

  // Authentication & Multi-Shop Onboarding Guard (Unified AuthPage for both Shop Users & Super Admin)
  if (!isAuthenticated || needsWorkspaceSetup) {
    return (
      <>
        <Suspense fallback={<PageContentSkeleton />}>
          <AuthPage />
        </Suspense>
        <ToastContainer />
      </>
    );
  }

  const isAdminRoute = activeRoute === '/admin' || activeRoute.startsWith('/admin/');
  const isSuperAdminConsole = isAdminRoute && isPlatformAdmin && !superAdminViewingShop;
  const routeAccess = isSuperAdminConsole
    ? { state: 'enabled' as const, rule: undefined, primaryEntry: undefined }
    : evaluateRouteAccess(activeRoute, resolvedFeatures);
  const isActivePosView =
    !isSuperAdminConsole && activeRoute === '/sales/new' && routeAccess.state === 'enabled';

  // Render current active page based on activeRoute + feature flags
  const renderCurrentPage = () => {
    if (isSuperAdminConsole) {
      return <SuperAdminPortalPage />;
    }

    if (isAdminRoute && !isPlatformAdmin) {
      return <DashboardPage />;
    }

    if (isStaffRestricted && isStaffRestrictedRoute(activeRoute)) {
      return <DashboardPage />;
    }

    if (routeAccess.state !== 'enabled') {
      return (
        <FeatureBlockedPage
          state={routeAccess.state}
          routeLabel={routeAccess.rule?.label || 'This Module'}
          entry={routeAccess.primaryEntry}
        />
      );
    }

    if (activeRoute === '/dashboard' || activeRoute === '/') {
      return <DashboardPage />;
    }
    if (activeRoute === '/sales/new') {
      return <NewSalePage />;
    }
    if (activeRoute === '/sales') {
      return <SalesListPage />;
    }
    if (activeRoute === '/payments') {
      return <PaymentsListPage />;
    }
    if (activeRoute === '/cash-register') {
      return <DailyRegisterPage />;
    }
    if (activeRoute === '/expenses') {
      return <ExpensesPage />;
    }
    if (activeRoute === '/dealers') {
      return <DealersPage />;
    }
    if (activeRoute.startsWith('/dealers/')) {
      const dealerId = activeRoute.replace('/dealers/', '');
      return <DealerDetailPage dealerId={dealerId} />;
    }
    if (activeRoute === '/inventory/mobiles') {
      return <MobileInventoryPage />;
    }
    if (activeRoute === '/inventory') {
      return <InventoryOverviewPage />;
    }
    if (activeRoute === '/products') {
      return <ProductsPage />;
    }
    if (activeRoute === '/inventory/movements' || activeRoute === '/movements') {
      return <StockMovementsPage />;
    }
    if (
      activeRoute === '/inventory/adjustments' ||
      activeRoute === '/adjustments' ||
      activeRoute === '/stock-adjustments'
    ) {
      return <StockAdjustmentsPage />;
    }
    if (activeRoute.startsWith('/catalog') || activeRoute === '/categories-brands') {
      return <CategoriesBrandsShelvesPage initialTab="categories" />;
    }
    if (activeRoute === '/reports') {
      return <ReportsHubPage />;
    }
    if (activeRoute === '/employees') {
      return <EmployeesPage />;
    }
    if (activeRoute === '/roles') {
      return <RolesPermissionsPage />;
    }
    if (activeRoute === '/audit-log') {
      return <AuditLogPage />;
    }
    if (activeRoute === '/notifications') {
      return <NotificationsPage />;
    }
    if (activeRoute.startsWith('/settings')) {
      return <SettingsPage />;
    }

    return <DashboardPage />;
  };

  return (
    <div className="flex h-screen w-full bg-surface-ground text-ink-primary font-sans antialiased overflow-hidden selection:bg-primary/20 selection:text-primary">
      {/* Sidebar Navigation */}
      <Sidebar
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Owner View Context Strip */}
        {isPlatformAdmin && superAdminViewingShop && (
          <div className="bg-primary text-white px-4 py-2 border-b border-primary-dark flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs min-w-0">
              <ShieldCheck className="w-4 h-4 text-white/90 shrink-0" />
              <span className="text-white/85 whitespace-nowrap font-medium">Owner View</span>
              <span className="text-white/50" aria-hidden="true">·</span>
              <span className="font-bold text-white truncate">
                {superAdminViewingShop.shopName}
              </span>
            </div>
            <button
              type="button"
              onClick={returnToSuperAdminPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white text-primary hover:bg-[#f2f5ef] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Owner Dashboard</span>
            </button>
          </div>
        )}

        {/* Topbar */}
        <Topbar
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          onOpenCommandPalette={() => {
            if (canUseCommandPalette) setIsCommandPaletteOpen(true);
          }}
        />

        {/* Dynamic Route View */}
        <main
          className={
            isActivePosView
              ? 'flex-1 overflow-y-auto lg:overflow-hidden flex flex-col p-4 sm:p-5 lg:p-5'
              : 'flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8'
          }
        >
          <div
            key={
              isSuperAdminConsole
                ? 'admin-console'
                : isCloudSession
                  ? `shop-${activeShop?.shopId || 'cloud'}`
                  : 'demo'
            }
            className={isActivePosView ? 'flex-1 min-h-0 flex flex-col' : ''}
          >
            <ErrorBoundary
              scope="page"
              resetKey={`${
                isSuperAdminConsole
                  ? 'admin-console'
                  : isCloudSession
                    ? `shop-${activeShop?.shopId || 'cloud'}`
                    : 'demo'
              }:${activeRoute}`}
              onGoHome={() =>
                setActiveRoute(isSuperAdminConsole ? '/admin' : getFirstAccessibleRoute(resolvedFeatures))
              }
            >
              {isHydratingWorkspace && !isSuperAdminConsole && activeRoute !== '/dashboard' && activeRoute !== '/' ? (
                <PageContentSkeleton />
              ) : (
                <Suspense fallback={<PageContentSkeleton />}>{renderCurrentPage()}</Suspense>
              )}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* Low Stock & Reorder Alert Drawer (mounted & loaded only when open) */}
      {canUseLowStockAlerts && isLowStockDrawerOpen && (
        <Suspense fallback={null}>
          <LowStockNotificationDrawer
            isOpen={isLowStockDrawerOpen}
            onClose={() => setIsLowStockDrawerOpen(false)}
          />
        </Suspense>
      )}

      {/* Hybrid Sync & Offline Queue Drawer (mounted & loaded only when open) */}
      {canUseOfflineSync && isSyncDrawerOpen && (
        <Suspense fallback={null}>
          <SyncOutboxDrawer
            isOpen={isSyncDrawerOpen}
            onClose={() => setIsSyncDrawerOpen(false)}
          />
        </Suspense>
      )}

      {/* Global Command Navigation Palette (mounted & loaded only when open) */}
      {canUseCommandPalette && isCommandPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
          />
        </Suspense>
      )}

      {/* Global Module Blocked Modal (loaded only when needed) */}
      <Suspense fallback={null}>
        <UpgradeRequiredModal />
      </Suspense>

      {/* Global Toast System */}
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary scope="app">
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}
