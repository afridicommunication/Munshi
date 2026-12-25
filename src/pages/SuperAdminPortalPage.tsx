import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle } from '../components/icons';
import { useApp } from '../context/AppContext';
import { OWNER_PORTAL_CONFIG } from '../config/ownerPortal';
import {
  deletePlatformShopApi,
  fetchPlatformOverviewApi,
  fetchPlatformShopsApi,
  fetchPlatformSalesAnalyticsApi,
  updatePlatformShopApi,
  updatePlatformShopFeaturesApi,
  type PlatformAnalyticsPeriod,
  type PlatformOverviewResponse,
  type PlatformShopFeatureItem,
  type PlatformSalesAnalyticsResponse,
} from '../lib/apiAdapter';
import {
  createDefaultTenantFeatureConfig,
  type FeatureKey,
  type TenantFeatureConfig,
} from '../lib/featureFlags';
import { AlertBanner, Button } from '../components/ui';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { PageContentSkeleton } from '../components/ui/Skeleton';
import { routeToSection } from '../components/admin/portal/adminPortalUtils';

const SuperAdminShopEditorModal = React.lazy(() =>
  import('../components/admin/SuperAdminShopEditorModal').then((m) => ({
    default: m.SuperAdminShopEditorModal,
  }))
);
const ChangeAdminPasswordModal = React.lazy(() =>
  import('../components/admin/portal/ChangeAdminPasswordModal').then((m) => ({
    default: m.ChangeAdminPasswordModal,
  }))
);
const PlatformModulesSection = React.lazy(() =>
  import('../components/admin/portal/PlatformModulesSection').then((m) => ({
    default: m.PlatformModulesSection,
  }))
);
const PlatformOverviewSection = React.lazy(() =>
  import('../components/admin/portal/PlatformOverviewSection').then((m) => ({
    default: m.PlatformOverviewSection,
  }))
);
const PlatformSalesSection = React.lazy(() =>
  import('../components/admin/portal/PlatformSalesSection').then((m) => ({
    default: m.PlatformSalesSection,
  }))
);
const PlatformShopsSection = React.lazy(() =>
  import('../components/admin/portal/PlatformShopsSection').then((m) => ({
    default: m.PlatformShopsSection,
  }))
);

export const SuperAdminPortalPage: React.FC = () => {
  const {
    activeRoute,
    setActiveRoute,
    backendConfig,
    showToast,
    openShopPosAsSuperAdmin,
    changeCloudPassword,
  } = useApp();

  const section = routeToSection(activeRoute);

  const [period, setPeriod] = useState<PlatformAnalyticsPeriod>('this_month');
  const [salesPeriod, setSalesPeriod] = useState<PlatformAnalyticsPeriod>('this_month');
  const [salesShopFilter, setSalesShopFilter] = useState<string>('');

  const [overview, setOverview] = useState<PlatformOverviewResponse | null>(null);
  const [shops, setShops] = useState<PlatformShopFeatureItem[]>([]);
  const [salesData, setSalesData] = useState<PlatformSalesAnalyticsResponse | null>(null);
  const [serverAllowBranchManagement, setServerAllowBranchManagement] = useState<boolean | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const canManageBranches =
    OWNER_PORTAL_CONFIG.allowBranchManagement && (serverAllowBranchManagement ?? true);

  // Branches Directory filters
  const [shopSearch, setShopSearch] = useState('');
  const [shopStatusFilter, setShopStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  // Create / Edit Branch modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create');
  const [editorShop, setEditorShop] = useState<PlatformShopFeatureItem | null>(null);
  const [editorInitialTab, setEditorInitialTab] = useState<
    'profile' | 'owner' | 'modules' | 'credit'
  >('profile');

  // Branch Features & Modules standalone section state
  const [selectedModuleShopId, setSelectedModuleShopId] = useState<string>('');
  const [moduleDraftConfig, setModuleDraftConfig] = useState<TenantFeatureConfig>(
    createDefaultTenantFeatureConfig()
  );
  const [moduleDirty, setModuleDirty] = useState(false);
  const [savingModules, setSavingModules] = useState(false);

  // Suspend / Activate confirmation dialog
  const [suspendTarget, setSuspendTarget] = useState<PlatformShopFeatureItem | null>(null);
  const [togglingStatus, setTogglingStatus] = useState(false);

  // Delete Branch confirmation dialog
  const [deleteTarget, setDeleteTarget] = useState<PlatformShopFeatureItem | null>(null);
  const [deletingBranch, setDeletingBranch] = useState(false);

  // Opening Branch POS state
  const [openingPosShopId, setOpeningPosShopId] = useState<string | null>(null);

  // Change Password Modal
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [savingPw, setSavingPw] = useState(false);

  const loadAllPlatformData = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);

    const [ovRes, shopsRes] = await Promise.all([
      fetchPlatformOverviewApi(period, backendConfig.apiBaseUrl),
      fetchPlatformShopsApi(backendConfig.apiBaseUrl),
    ]);

    if (ovRes.ok && ovRes.data) {
      setOverview(ovRes.data);
      if (typeof ovRes.data.allowBranchManagement === 'boolean') {
        setServerAllowBranchManagement(ovRes.data.allowBranchManagement);
      }
    } else if (ovRes.error) {
      setErrorBanner(ovRes.error);
    }

    if (shopsRes.ok && shopsRes.data) {
      const loaded = shopsRes.data.shops;
      setShops(loaded);
      if (typeof shopsRes.data.allowBranchManagement === 'boolean') {
        setServerAllowBranchManagement(shopsRes.data.allowBranchManagement);
      }
      setSelectedModuleShopId((prev) => {
        const chosen = loaded.find((s) => s.shopId === prev) || loaded[0];
        if (chosen && !moduleDirty) {
          setModuleDraftConfig(chosen.config);
        }
        return chosen ? chosen.shopId : '';
      });
    } else if (shopsRes.error) {
      setErrorBanner((prev) => prev || shopsRes.error || 'Failed to load branches.');
    }

    setLoading(false);
  }, [period, backendConfig.apiBaseUrl, moduleDirty]);

  const loadSalesAnalytics = useCallback(async () => {
    const res = await fetchPlatformSalesAnalyticsApi(
      salesPeriod,
      salesShopFilter || undefined,
      backendConfig.apiBaseUrl
    );
    if (res.ok && res.data) {
      setSalesData(res.data);
      if (typeof res.data.allowBranchManagement === 'boolean') {
        setServerAllowBranchManagement(res.data.allowBranchManagement);
      }
    }
  }, [salesPeriod, salesShopFilter, backendConfig.apiBaseUrl]);

  useEffect(() => {
    void loadAllPlatformData();
  }, [loadAllPlatformData]);

  useEffect(() => {
    if (section === 'sales') {
      void loadSalesAnalytics();
    }
  }, [section, loadSalesAnalytics]);

  // Listen for Topbar "Create Branch" and "Change Password" triggers
  useEffect(() => {
    const handleOpenCreate = () => {
      if (!canManageBranches) return;
      setEditorMode('create');
      setEditorShop(null);
      setEditorInitialTab('profile');
      setEditorOpen(true);
    };
    const handleOpenPw = () => {
      setPwError(null);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setPwModalOpen(true);
    };
    window.addEventListener('munshi:open-create-shop', handleOpenCreate);
    window.addEventListener('munshi:open-admin-password', handleOpenPw);
    return () => {
      window.removeEventListener('munshi:open-create-shop', handleOpenCreate);
      window.removeEventListener('munshi:open-admin-password', handleOpenPw);
    };
  }, [canManageBranches]);

  const openCreateShop = () => {
    if (!canManageBranches) return;
    setEditorMode('create');
    setEditorShop(null);
    setEditorInitialTab('profile');
    setEditorOpen(true);
  };

  // Owner can always edit branch details, manage the 1 staff slot, and toggle features
  const openEditShop = (
    shopId: string,
    tab: 'profile' | 'owner' | 'modules' | 'credit' = 'profile'
  ) => {
    const found = shops.find((s) => s.shopId === shopId) || null;
    if (!found) return;
    setEditorMode('edit');
    setEditorShop(found);
    setEditorInitialTab(tab);
    setEditorOpen(true);
  };

  const handleSelectModuleShop = (shopId: string) => {
    setSelectedModuleShopId(shopId);
    const found = shops.find((s) => s.shopId === shopId);
    if (found) {
      setModuleDraftConfig(found.config);
      setModuleDirty(false);
    }
  };

  const handleSaveStandaloneModules = async () => {
    if (!selectedModuleShopId) return;
    setSavingModules(true);
    const currentPersisted =
      shops.find((s) => s.shopId === selectedModuleShopId)?.config.overrides || {};
    const overridePatch: Partial<Record<FeatureKey, boolean | null>> = {};
    for (const k of Object.keys(currentPersisted) as FeatureKey[]) {
      if (!(k in moduleDraftConfig.overrides)) {
        overridePatch[k] = null;
      }
    }
    for (const [k, v] of Object.entries(moduleDraftConfig.overrides)) {
      if (typeof v === 'boolean') {
        overridePatch[k as FeatureKey] = v;
      }
    }

    const res = await updatePlatformShopFeaturesApi(
      selectedModuleShopId,
      {
        enabledPacks: moduleDraftConfig.enabledPacks,
        overrides: overridePatch,
      },
      backendConfig.apiBaseUrl
    );
    setSavingModules(false);

    if (!res.ok || !res.data) {
      showToast({
        type: 'error',
        title: 'Failed to Save Features',
        description: res.error || 'Could not save branch feature settings.',
      });
      return;
    }

    setModuleDraftConfig(res.data.config);
    setModuleDirty(false);
    showToast({
      type: 'success',
      title: 'Branch Features Saved',
      description: `${res.data.shopName}: ${res.data.summary.enabled} enabled, ${res.data.summary.disabled} disabled.`,
    });
    void loadAllPlatformData();
  };

  const handleOpenShopPos = async (shop: {
    shopId: string;
    shopName: string;
    slug?: string;
    currency?: string;
  }) => {
    setOpeningPosShopId(shop.shopId);
    const res = await openShopPosAsSuperAdmin({
      shopId: shop.shopId,
      shopName: shop.shopName,
      slug: shop.slug || shop.shopId,
      currency: shop.currency || 'PKR',
    });
    setOpeningPosShopId(null);
    if (!res.success) {
      showToast({
        type: 'error',
        title: 'Unable to open Branch POS',
        description: res.error || 'Could not load branch workspace.',
      });
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!suspendTarget || !canManageBranches) return;
    setTogglingStatus(true);
    const nextStatus = suspendTarget.status === 'suspended' ? 'active' : 'suspended';
    const res = await updatePlatformShopApi(
      suspendTarget.shopId,
      { status: nextStatus },
      backendConfig.apiBaseUrl
    );
    setTogglingStatus(false);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        description: res.error || 'Could not update branch status.',
      });
      return;
    }
    showToast({
      type: 'success',
      title: nextStatus === 'active' ? 'Branch Reactivated' : 'Branch Suspended',
      description: `${suspendTarget.shopName} is now ${nextStatus}.`,
    });
    setSuspendTarget(null);
    void loadAllPlatformData();
  };

  const handleConfirmDeleteBranch = async () => {
    if (!deleteTarget || !canManageBranches) return;
    setDeletingBranch(true);
    const res = await deletePlatformShopApi(deleteTarget.shopId, backendConfig.apiBaseUrl);
    setDeletingBranch(false);
    if (!res.ok) {
      showToast({
        type: 'error',
        title: 'Delete Failed',
        description: res.error || 'Could not delete branch workspace.',
      });
      return;
    }
    showToast({
      type: 'success',
      title: 'Branch Deleted',
      description: `${deleteTarget.shopName} and its branch records have been permanently deleted.`,
    });
    setDeleteTarget(null);
    void loadAllPlatformData();
    if (section === 'sales') void loadSalesAnalytics();
  };

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (!currentPw || newPw.length < 8) {
      setPwError('Enter current password and a new password (min 8 characters).');
      return;
    }
    if (newPw !== confirmPw) {
      setPwError('New passwords do not match.');
      return;
    }
    setSavingPw(true);
    const res = await changeCloudPassword(currentPw, newPw);
    setSavingPw(false);
    if (!res.success) {
      setPwError(res.error || 'Failed to update password.');
      return;
    }
    setPwModalOpen(false);
  };

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return shops.filter((s) => {
      if (shopStatusFilter === 'active' && s.status === 'suspended') return false;
      if (shopStatusFilter === 'suspended' && s.status !== 'suspended') return false;
      if (!q) return true;
      return (
        s.shopName.toLowerCase().includes(q) ||
        s.slug.toLowerCase().includes(q) ||
        (s.address || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.owners || []).some(
          (o) => o.name.toLowerCase().includes(q) || o.email.toLowerCase().includes(q)
        )
      );
    });
  }, [shops, shopSearch, shopStatusFilter]);

  const activeModuleShop = useMemo(
    () => shops.find((s) => s.shopId === selectedModuleShopId) || null,
    [shops, selectedModuleShopId]
  );

  const revenueSparkline = useMemo(
    () => (overview?.monthlySeries || []).map((m) => m.grossSales),
    [overview]
  );
  const cashSparkline = useMemo(
    () => (overview?.monthlySeries || []).map((m) => m.cashCollected),
    [overview]
  );
  const sparklineLabels = useMemo(
    () => (overview?.monthlySeries || []).map((m) => m.label),
    [overview]
  );

  return (
    <div className="space-y-6">
      {errorBanner && (
        <AlertBanner
          variant="error"
          icon={<AlertCircle className="w-4 h-4 shrink-0 text-red-500" />}
          actions={
            <Button size="xs" variant="outline" onClick={() => void loadAllPlatformData()}>
              Retry
            </Button>
          }
        >
          <span className="font-semibold">{errorBanner}</span>
        </AlertBanner>
      )}

      {section === 'overview' && (
        <Suspense fallback={<PageContentSkeleton />}>
          <PlatformOverviewSection
            period={period}
            onPeriodChange={setPeriod}
            loading={loading}
            overview={overview}
            shopsCount={shops.length}
            canManageBranches={canManageBranches}
            revenueSparkline={revenueSparkline}
            cashSparkline={cashSparkline}
            sparklineLabels={sparklineLabels}
            openingPosShopId={openingPosShopId}
            onRefresh={() => void loadAllPlatformData()}
            onCreateShop={openCreateShop}
            onEditShop={openEditShop}
            onOpenShopPos={(shop) => void handleOpenShopPos(shop)}
            onNavigate={setActiveRoute}
          />
        </Suspense>
      )}

      {section === 'shops' && (
        <Suspense fallback={<PageContentSkeleton />}>
          <PlatformShopsSection
            shops={shops}
            filteredShops={filteredShops}
            loading={loading}
            canManageBranches={canManageBranches}
            shopSearch={shopSearch}
            onShopSearchChange={setShopSearch}
            shopStatusFilter={shopStatusFilter}
            onShopStatusFilterChange={setShopStatusFilter}
            openingPosShopId={openingPosShopId}
            onRefresh={() => void loadAllPlatformData()}
            onCreateShop={openCreateShop}
            onEditShop={openEditShop}
            onOpenShopPos={(shop) => void handleOpenShopPos(shop)}
            onRequestToggleStatus={setSuspendTarget}
            onRequestDeleteBranch={setDeleteTarget}
          />
        </Suspense>
      )}

      {section === 'modules' && (
        <Suspense fallback={<PageContentSkeleton />}>
          <PlatformModulesSection
            shops={shops}
            selectedModuleShopId={selectedModuleShopId}
            onSelectModuleShop={handleSelectModuleShop}
            activeModuleShop={activeModuleShop}
            moduleDraftConfig={moduleDraftConfig}
            onModuleDraftChange={(next) => {
              setModuleDraftConfig(next);
              setModuleDirty(true);
            }}
            onEnableAll={() => setModuleDirty(true)}
            moduleDirty={moduleDirty}
            savingModules={savingModules}
            onSaveModules={() => void handleSaveStandaloneModules()}
            onEditFullProfile={(shopId) => openEditShop(shopId, 'profile')}
          />
        </Suspense>
      )}

      {section === 'sales' && (
        <Suspense fallback={<PageContentSkeleton />}>
          <PlatformSalesSection
            shops={shops}
            salesShopFilter={salesShopFilter}
            onSalesShopFilterChange={setSalesShopFilter}
            salesPeriod={salesPeriod}
            onSalesPeriodChange={setSalesPeriod}
            salesData={salesData}
            onRefresh={() => void loadSalesAnalytics()}
            onOpenShopPos={(shop) => void handleOpenShopPos(shop)}
          />
        </Suspense>
      )}

      {editorOpen && (
        <Suspense fallback={null}>
          <SuperAdminShopEditorModal
            isOpen={editorOpen}
            mode={editorMode}
            initialShop={editorShop}
            initialTab={editorInitialTab}
            canManageBranches={canManageBranches}
            apiBaseUrl={backendConfig.apiBaseUrl}
            onClose={() => setEditorOpen(false)}
            onOpenShopPos={(shop) => void handleOpenShopPos(shop)}
            onSaved={() => {
              void loadAllPlatformData();
              if (section === 'sales') void loadSalesAnalytics();
            }}
          />
        </Suspense>
      )}

      {canManageBranches && (
        <>
          <ConfirmDialog
            isOpen={Boolean(suspendTarget)}
            onClose={() => setSuspendTarget(null)}
            onConfirm={() => void handleConfirmToggleStatus()}
            title={
              suspendTarget?.status !== 'suspended' ? 'Suspend Branch' : 'Reactivate Branch'
            }
            message={
              suspendTarget?.status !== 'suspended'
                ? `Suspend "${suspendTarget?.shopName}"? Branch staff will be blocked from signing in until you reactivate this branch.`
                : `Reactivate "${suspendTarget?.shopName}"? Branch staff will immediately regain access.`
            }
            confirmLabel={
              togglingStatus
                ? 'Updating...'
                : suspendTarget?.status !== 'suspended'
                  ? 'Yes, Suspend Branch'
                  : 'Reactivate Branch'
            }
            confirmVariant={suspendTarget?.status !== 'suspended' ? 'destructive' : 'primary'}
          />

          <ConfirmDialog
            isOpen={Boolean(deleteTarget)}
            onClose={() => setDeleteTarget(null)}
            onConfirm={() => void handleConfirmDeleteBranch()}
            title="Permanently Delete Branch"
            message={`Permanently delete "${deleteTarget?.shopName}" and all of its invoices, payments, stock, and branch records? This action cannot be undone.`}
            confirmLabel={deletingBranch ? 'Deleting...' : 'Yes, Delete Branch'}
            confirmVariant="destructive"
          />
        </>
      )}

      {pwModalOpen && (
        <Suspense fallback={null}>
          <ChangeAdminPasswordModal
            isOpen={pwModalOpen}
            onClose={() => setPwModalOpen(false)}
            currentPw={currentPw}
            onCurrentPwChange={setCurrentPw}
            newPw={newPw}
            onNewPwChange={setNewPw}
            confirmPw={confirmPw}
            onConfirmPwChange={setConfirmPw}
            pwError={pwError}
            savingPw={savingPw}
            onSubmit={handlePasswordChangeSubmit}
          />
        </Suspense>
      )}
    </div>
  );
};
