import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  Shield,
  ShieldAlert,
  ShieldOff,
  RotateCcw,
  RefreshCw,
  Save,
  Layers,
  Store,
  KeyRound,
  Info,
} from '../icons';
import { useApp } from '../../context/AppContext';
import {
  ADDON_PACKS,
  ALL_ADDON_PACK_IDS,
  createDefaultTenantFeatureConfig,
  FEATURE_DEFINITIONS,
  getFeatureDependents,
  PACK_FEATURE_KEYS,
  resolveTenantFeatures,
  summarizeResolvedFeatures,
  type AddonPackId,
  type FeatureKey,
  type FeaturePlanBucket,
  type TenantFeatureConfig,
} from '../../lib/featureFlags';
import {
  fetchPlatformShopsApi,
  getRuntimePlatformAdminKey,
  PlatformShopFeatureItem,
  setRuntimePlatformAdminKey,
  updatePlatformShopFeaturesApi,
} from '../../lib/apiAdapter';

type OverrideTriState = 'inherit' | 'force_on' | 'force_off';

const BUCKET_ORDER: FeaturePlanBucket[] = ['base', ...ALL_ADDON_PACK_IDS];

export const FeatureFlagsAdminPanel: React.FC = () => {
  const {
    isCloudSession,
    isPlatformAdmin,
    setIsPlatformAdmin,
    activeShop,
    featureConfig,
    resolvedFeatures,
    backendConfig,
    refreshShopFeatures,
    refreshWorkspaceFromServer,
    updateDemoFeatureConfig,
    showToast,
  } = useApp();

  // Platform Admin multi-tenant state (Cloud)
  const [platformShops, setPlatformShops] = useState<PlatformShopFeatureItem[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<string>(activeShop?.shopId || '');
  const [loadingShops, setLoadingShops] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showKeyUnlock, setShowKeyUnlock] = useState(false);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [adminKeyError, setAdminKeyError] = useState('');

  // Draft config for editable mode (Platform Admin in Cloud, or Demo Sandbox locally)
  const canEditCloud = isCloudSession && isPlatformAdmin;
  const canEditDemo = !isCloudSession;
  const isEditable = canEditCloud || canEditDemo;

  const [draftConfig, setDraftConfig] = useState<TenantFeatureConfig>(featureConfig);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [expandedBucket, setExpandedBucket] = useState<FeaturePlanBucket | 'all'>('all');

  const loadPlatformShops = async () => {
    setLoadingShops(true);
    const res = await fetchPlatformShopsApi(backendConfig.apiBaseUrl);
    setLoadingShops(false);
    if (res.ok && res.data) {
      setPlatformShops(res.data.shops);
      setIsPlatformAdmin(true);
      const preferred =
        res.data.shops.find((s) => s.shopId === (selectedShopId || activeShop?.shopId)) ||
        res.data.shops[0];
      if (preferred) {
        setSelectedShopId(preferred.shopId);
        setDraftConfig(preferred.config);
        setHasUnsavedChanges(false);
      }
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (canEditCloud) {
      void loadPlatformShops();
    } else {
      setDraftConfig(featureConfig);
      setHasUnsavedChanges(false);
    }
  }, [canEditCloud, featureConfig]);

  const activeConfig = isEditable ? draftConfig : featureConfig;
  const activeResolved = useMemo(
    () => (isEditable ? resolveTenantFeatures(draftConfig) : resolvedFeatures),
    [isEditable, draftConfig, resolvedFeatures]
  );
  const summary = useMemo(() => summarizeResolvedFeatures(activeResolved), [activeResolved]);

  const handleSelectTenant = (shopId: string) => {
    setSelectedShopId(shopId);
    const found = platformShops.find((s) => s.shopId === shopId);
    if (found) {
      setDraftConfig(found.config);
      setHasUnsavedChanges(false);
    }
  };

  const applyDraftChange = (updater: (prev: TenantFeatureConfig) => TenantFeatureConfig) => {
    setDraftConfig((prev) => {
      const next = updater(prev);
      if (canEditDemo) {
        // Live instant apply in local Demo sandbox
        updateDemoFeatureConfig(next);
      } else {
        setHasUnsavedChanges(true);
      }
      return next;
    });
  };

  const handleTogglePack = (packId: AddonPackId) => {
    if (!isEditable) return;
    applyDraftChange((prev) => {
      const exists = prev.enabledPacks.includes(packId);
      const enabledPacks = exists
        ? prev.enabledPacks.filter((id) => id !== packId)
        : [...prev.enabledPacks, packId];
      return { ...prev, enabledPacks };
    });
  };

  const handleSetFeatureOverride = (key: FeatureKey, mode: OverrideTriState) => {
    if (!isEditable) return;
    applyDraftChange((prev) => {
      const nextOverrides = { ...prev.overrides };
      if (mode === 'inherit') {
        delete nextOverrides[key];
      } else if (mode === 'force_on') {
        nextOverrides[key] = true;
      } else {
        nextOverrides[key] = false;
      }
      return { ...prev, overrides: nextOverrides };
    });
  };

  const handleResetAllDefaults = () => {
    if (!isEditable) return;
    const defaults = createDefaultTenantFeatureConfig();
    if (canEditDemo) {
      setDraftConfig(defaults);
      updateDemoFeatureConfig(defaults);
      showToast({
        type: 'success',
        title: 'Sandbox Reset',
        description: 'All Base Plan and 7 Add-On Packs are enabled.',
      });
    } else {
      setDraftConfig(defaults);
      setHasUnsavedChanges(true);
    }
  };

  const handleSaveCloudConfig = async () => {
    if (!canEditCloud || !selectedShopId) return;
    setSaving(true);

    // Send explicit null for cleared overrides so backend removes them cleanly
    const currentPersisted =
      platformShops.find((s) => s.shopId === selectedShopId)?.config.overrides || {};
    const overridePatch: Partial<Record<FeatureKey, boolean | null>> = {};
    for (const k of Object.keys(currentPersisted) as FeatureKey[]) {
      if (!(k in draftConfig.overrides)) {
        overridePatch[k] = null;
      }
    }
    for (const [k, v] of Object.entries(draftConfig.overrides)) {
      if (typeof v === 'boolean') {
        overridePatch[k as FeatureKey] = v;
      }
    }

    const res = await updatePlatformShopFeaturesApi(
      selectedShopId,
      {
        enabledPacks: draftConfig.enabledPacks,
        overrides: overridePatch,
      },
      backendConfig.apiBaseUrl
    );
    setSaving(false);

    if (!res.ok || !res.data) {
      showToast({
        type: 'error',
        title: 'Failed to Save Entitlements',
        description: res.error || 'Platform Admin authorization failed.',
      });
      return;
    }

    setPlatformShops((prev) =>
      prev.map((s) =>
        s.shopId === selectedShopId
          ? {
              ...s,
              config: res.data!.config,
              resolved: res.data!.resolved,
              summary: res.data!.summary,
            }
          : s
      )
    );
    setDraftConfig(res.data.config);
    setHasUnsavedChanges(false);

    if (activeShop && selectedShopId === activeShop.shopId) {
      await refreshShopFeatures();
      await refreshWorkspaceFromServer();
    }

    showToast({
      type: 'success',
      title: 'Shop Entitlements Updated',
      description: `${res.data.shopName}: ${res.data.summary.enabled} enabled, ${res.data.summary.locked} upgrade-locked, ${res.data.summary.disabled} disabled.`,
    });
  };

  const handleUnlockPlatformAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminKeyError('');
    if (!adminKeyInput.trim()) {
      setAdminKeyError('Enter the Platform Admin authorization key.');
      return;
    }
    setRuntimePlatformAdminKey(adminKeyInput.trim());
    const ok = await loadPlatformShops();
    if (!ok) {
      setRuntimePlatformAdminKey(null);
      setAdminKeyError('Invalid Platform Admin key or not configured on server.');
      return;
    }
    setAdminKeyInput('');
    setShowKeyUnlock(false);
    showToast({
      type: 'success',
      title: 'Platform Admin Unlocked',
      description: 'You can now configure Add-On Packs and feature toggles for all shops.',
    });
  };

  const handleLockPlatformAdmin = () => {
    setRuntimePlatformAdminKey(null);
    setIsPlatformAdmin(false);
    setPlatformShops([]);
    setDraftConfig(featureConfig);
    setHasUnsavedChanges(false);
    showToast({
      type: 'info',
      title: 'Platform Admin Session Closed',
    });
  };

  const getOverrideMode = (key: FeatureKey): OverrideTriState => {
    const val = activeConfig.overrides[key];
    if (val === true) return 'force_on';
    if (val === false) return 'force_off';
    return 'inherit';
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Subscription Plan &amp; Modular Features
              </h2>
              {canEditCloud && (
                <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  <Shield className="w-3 h-3" />
                  Platform Admin
                </span>
              )}
              {canEditDemo && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Demo Sandbox Preview
                </span>
              )}
            </div>
            <p className="text-sm text-slate-600">
              {canEditCloud
                ? 'Configure Base Plan overrides and Modular Add-On Packs independently for any tenant shop.'
                : canEditDemo
                  ? 'Toggle Add-On Packs or individual features below to preview Enabled, Locked (Upgrade), and Disabled (Hidden) states live.'
                  : 'View your shop’s active Base Plan, Add-On Packs, and feature entitlements. Plan changes are managed by Platform Admin.'}
            </p>
          </div>

          {/* Summary KPI counters */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-center">
              <div className="text-base font-bold text-emerald-700 leading-tight">
                {summary.enabled}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                Enabled
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-center">
              <div className="text-base font-bold text-amber-700 leading-tight">
                {summary.locked}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                Locked
              </div>
            </div>
            <div className="rounded-lg bg-slate-100 border border-slate-200 px-3 py-1.5 text-center">
              <div className="text-base font-bold text-slate-700 leading-tight">
                {summary.disabled}
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                Disabled
              </div>
            </div>
          </div>
        </div>

        {/* Cloud Read-Only Notice + Optional Platform Admin Key Unlock */}
        {isCloudSession && !isPlatformAdmin && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Subscription entitlements are enforced on the server and cannot be modified by shop
                accounts.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowKeyUnlock((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors self-start sm:self-auto"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Platform Admin Access</span>
            </button>
          </div>
        )}

        {isCloudSession && !isPlatformAdmin && showKeyUnlock && (
          <form
            onSubmit={handleUnlockPlatformAdmin}
            className="mt-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="password"
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              placeholder="Enter server PLATFORM_ADMIN_SECRET..."
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors"
            >
              Verify Admin
            </button>
            {adminKeyError && (
              <p className="text-xs text-red-600 sm:ml-2">{adminKeyError}</p>
            )}
          </form>
        )}

        {/* Platform Admin Tenant Selector & Save Controls */}
        {canEditCloud && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Store className="w-4 h-4 text-slate-500" />
                <span>Target Shop:</span>
              </div>
              <select
                value={selectedShopId}
                onChange={(e) => handleSelectTenant(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {platformShops.map((shop) => (
                  <option key={shop.shopId} value={shop.shopId}>
                    {shop.shopName} ({shop.summary.enabled}/{shop.summary.total} enabled)
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void loadPlatformShops()}
                disabled={loadingShops}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingShops ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {getRuntimePlatformAdminKey() && (
                <button
                  type="button"
                  onClick={handleLockPlatformAdmin}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50"
                >
                  Lock Admin
                </button>
              )}
              <button
                type="button"
                onClick={handleResetAllDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Enable All</span>
              </button>
              <button
                type="button"
                onClick={handleSaveCloudConfig}
                disabled={saving || !hasUnsavedChanges}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Tenant Config'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Demo Sandbox Quick Reset */}
        {canEditDemo && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-600">
              Changes apply immediately to this local preview session.
            </span>
            <button
              type="button"
              onClick={handleResetAllDefaults}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 border border-slate-200 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Enabled</span>
            </button>
          </div>
        )}
      </div>

      {/* Add-On Packs Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Modular Add-On Packs (7 Packs)
          </h3>
          <span className="text-xs text-slate-500">
            Base Plan (12 core features) is always included
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {ALL_ADDON_PACK_IDS.map((packId) => {
            const pack = ADDON_PACKS[packId];
            const packEnabled = activeConfig.enabledPacks.includes(packId);
            const featureKeys = PACK_FEATURE_KEYS[packId];
            const activeCount = featureKeys.filter(
              (fk) => activeResolved[fk]?.state === 'enabled'
            ).length;

            return (
              <div
                key={packId}
                className={`rounded-xl border p-4 transition-all ${
                  packEnabled
                    ? 'bg-white border-emerald-200 shadow-xs'
                    : 'bg-slate-50/70 border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-sm text-slate-900 truncate">{pack.name}</h4>
                      {packEnabled ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          <Lock className="w-2.5 h-2.5" />
                          Locked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{pack.tagline}</p>
                  </div>

                  {isEditable && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={packEnabled}
                      onClick={() => handleTogglePack(packId)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        packEnabled ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                          packEnabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    {activeCount} / {featureKeys.length} features enabled
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedBucket((prev) => (prev === packId ? 'all' : packId))
                    }
                    className="font-medium text-blue-600 hover:text-blue-700"
                  >
                    {expandedBucket === packId ? 'Show All' : 'Filter Flags'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Granular Feature Matrix */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Granular Feature Controls ({summary.total} Features)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isEditable
                ? 'Use Inherit to follow the Add-On Pack, Force On to grant an override, or Force Off to hide a feature completely.'
                : 'Live effective status for every feature in your shop workspace.'}
            </p>
          </div>
          <select
            value={expandedBucket}
            onChange={(e) => setExpandedBucket(e.target.value as FeaturePlanBucket | 'all')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
          >
            <option value="all">All Plans &amp; Packs ({summary.total})</option>
            <option value="base">Base Plan ({PACK_FEATURE_KEYS.base.length})</option>
            {ALL_ADDON_PACK_IDS.map((pid) => (
              <option key={pid} value={pid}>
                {ADDON_PACKS[pid].name} ({PACK_FEATURE_KEYS[pid].length})
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-slate-200">
          {BUCKET_ORDER.filter((b) => expandedBucket === 'all' || expandedBucket === b).map(
            (bucket) => {
              const keys = PACK_FEATURE_KEYS[bucket];
              const bucketTitle =
                bucket === 'base' ? 'Base Plan (Core POS & Accounting)' : ADDON_PACKS[bucket].name;
              const packActive =
                bucket === 'base' || activeConfig.enabledPacks.includes(bucket);

              return (
                <div key={bucket} className="p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {bucketTitle}
                    </h4>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                        packActive
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {bucket === 'base'
                        ? 'Included in Base'
                        : packActive
                          ? 'Pack Enabled'
                          : 'Pack Locked'}
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {keys.map((key) => {
                      const def = FEATURE_DEFINITIONS[key];
                      const entry = activeResolved[key];
                      const mode = getOverrideMode(key);
                      const dependents = getFeatureDependents(key);

                      return (
                        <div
                          key={key}
                          className="p-3.5 bg-white hover:bg-slate-50/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm text-slate-900">
                                {def.name}
                              </span>
                              <code className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                                {key}
                              </code>
                              {entry.state === 'enabled' && (
                                <span className="inline-flex items-center gap-1 rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Enabled
                                </span>
                              )}
                              {entry.state === 'locked' && (
                                <span className="inline-flex items-center gap-1 rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                  <Lock className="w-3 h-3" />
                                  Upgrade Required
                                </span>
                              )}
                              {entry.state === 'disabled' && (
                                <span className="inline-flex items-center gap-1 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  <ShieldOff className="w-3 h-3" />
                                  Disabled
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-600">{def.description}</p>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                              {def.dependsOn.length > 0 && (
                                <span>
                                  Requires:{' '}
                                  <strong className="font-medium text-slate-700">
                                    {def.dependsOn
                                      .map((d) => FEATURE_DEFINITIONS[d].shortName)
                                      .join(', ')}
                                  </strong>
                                </span>
                              )}
                              {dependents.length > 0 && (
                                <span>
                                  Used by:{' '}
                                  <strong className="font-medium text-slate-700">
                                    {dependents
                                      .map((d) => FEATURE_DEFINITIONS[d].shortName)
                                      .join(', ')}
                                  </strong>
                                </span>
                              )}
                              {entry.blockedByDependency && (
                                <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                  <ShieldAlert className="w-3 h-3" />
                                  Blocked by{' '}
                                  {FEATURE_DEFINITIONS[entry.blockedByDependency].shortName}
                                </span>
                              )}
                            </div>
                          </div>

                          {isEditable && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0 self-start lg:self-center">
                              {(
                                [
                                  { id: 'inherit', label: 'Inherit' },
                                  { id: 'force_on', label: 'Force On' },
                                  { id: 'force_off', label: 'Disable' },
                                ] as const
                              ).map((opt) => {
                                const selected = mode === opt.id;
                                return (
                                  <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => handleSetFeatureOverride(key, opt.id)}
                                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                                      selected
                                        ? opt.id === 'force_off'
                                          ? 'bg-slate-800 text-white shadow-xs'
                                          : opt.id === 'force_on'
                                            ? 'bg-emerald-600 text-white shadow-xs'
                                            : 'bg-white text-slate-900 shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            }
          )}
        </div>
      </div>
    </div>
  );
};
