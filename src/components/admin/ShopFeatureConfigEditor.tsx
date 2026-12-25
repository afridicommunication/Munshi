import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  ShieldOff,
  RotateCcw,
  Layers,
  Info,
  Search,
} from '../icons';
import {
  ADDON_PACKS,
  createDefaultTenantFeatureConfig,
  FEATURE_DEFINITIONS,
  getFeatureDependents,
  HIDDEN_FEATURE_KEYS,
  PACK_FEATURE_KEYS,
  resolveTenantFeatures,
  summarizeResolvedFeatures,
  VISIBLE_ADDON_PACK_IDS,
  type AddonPackId,
  type FeatureKey,
  type FeaturePlanBucket,
  type TenantFeatureConfig,
} from '../../lib/featureFlags';

type OverrideTriState = 'inherit' | 'force_on' | 'force_off';

const HIDDEN_KEY_SET = new Set<FeatureKey>(HIDDEN_FEATURE_KEYS);
const BUCKET_ORDER: FeaturePlanBucket[] = ['base', ...VISIBLE_ADDON_PACK_IDS];

interface ShopFeatureConfigEditorProps {
  config: TenantFeatureConfig;
  onChange: (next: TenantFeatureConfig) => void;
  compact?: boolean;
}

export const ShopFeatureConfigEditor: React.FC<ShopFeatureConfigEditorProps> = ({
  config,
  onChange,
  compact = false,
}) => {
  const [selectedBucket, setSelectedBucket] = useState<FeaturePlanBucket | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const resolved = useMemo(() => resolveTenantFeatures(config), [config]);
  const summary = useMemo(() => summarizeResolvedFeatures(resolved), [resolved]);

  const handleTogglePack = (packId: AddonPackId) => {
    const exists = config.enabledPacks.includes(packId);
    const nextPacks = exists
      ? config.enabledPacks.filter((p) => p !== packId)
      : [...config.enabledPacks, packId];
    onChange({
      ...config,
      enabledPacks: nextPacks,
    });
  };

  const handleEnableAllPacks = () => {
    onChange({
      ...config,
      enabledPacks: [...VISIBLE_ADDON_PACK_IDS],
    });
  };

  const handleDisableAllPacks = () => {
    onChange({
      ...config,
      enabledPacks: [],
    });
  };

  const handleResetDefaults = () => {
    onChange(createDefaultTenantFeatureConfig());
  };

  const handleSetOverride = (key: FeatureKey, mode: OverrideTriState) => {
    const nextOverrides: Partial<Record<FeatureKey, boolean>> = { ...config.overrides };
    if (mode === 'inherit') {
      delete nextOverrides[key];
    } else if (mode === 'force_on') {
      nextOverrides[key] = true;
    } else {
      nextOverrides[key] = false;
    }
    onChange({
      ...config,
      overrides: nextOverrides,
    });
  };

  const getOverrideMode = (key: FeatureKey): OverrideTriState => {
    const val = config.overrides[key];
    if (val === true) return 'force_on';
    if (val === false) return 'force_off';
    return 'inherit';
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();

  return (
    <div className="space-y-6">
      {/* Entitlement Summary Strip */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Layers className="w-4 h-4 text-[#20a386]" />
            <span>Base Plan + {VISIBLE_ADDON_PACK_IDS.length} Modular Add-On Packs</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span className="font-semibold text-emerald-700">{summary.enabled} Enabled</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-amber-700">{summary.locked} Locked (Upgrade)</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-600">{summary.disabled} Disabled (Hidden)</span>
            <span aria-hidden="true">·</span>
            <span>{summary.total} Total Flags</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEnableAllPacks}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Enable All Packs
          </button>
          <button
            type="button"
            onClick={handleDisableAllPacks}
            className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Base Plan Only
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset All
          </button>
        </div>
      </div>

      {/* Add-On Pack Toggle Grid */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-semibold text-slate-600">
            Branch Feature Packs (
            {config.enabledPacks.filter((id) => VISIBLE_ADDON_PACK_IDS.includes(id)).length} /{' '}
            {VISIBLE_ADDON_PACK_IDS.length} Active)
          </h4>
          <span className="text-xs text-slate-500">
            Turn any pack on or off for this branch
          </span>
        </div>

        <div
          className={`grid grid-cols-1 ${
            compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 xl:grid-cols-3'
          } gap-3`}
        >
          {VISIBLE_ADDON_PACK_IDS.map((packId) => {
            const pack = ADDON_PACKS[packId];
            const isPackActive = config.enabledPacks.includes(packId);
            const featureKeys = PACK_FEATURE_KEYS[packId].filter((k) => !HIDDEN_KEY_SET.has(k));
            const enabledCount = featureKeys.filter((k) => resolved[k]?.state === 'enabled').length;

            return (
              <div
                key={packId}
                className={`rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-3 ${
                  isPackActive
                    ? 'border-[#99e2d0] bg-[#f0fdf9]/60'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{pack.name}</div>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{pack.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={isPackActive}
                    aria-label={`Toggle ${pack.name}`}
                    onClick={() => handleTogglePack(packId)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      isPackActive ? 'bg-primary' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        isPackActive ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-200/70 tabular-nums">
                  <span>
                    {enabledCount} / {featureKeys.length} enabled
                  </span>
                  <span className={isPackActive ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                    {isPackActive ? 'Included' : 'Locked'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Granular Flag Overrides Section */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedBucket('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedBucket === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({summary.total})
            </button>
            <button
              type="button"
              onClick={() => setSelectedBucket('base')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedBucket === 'base'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Base Plan
            </button>
            {VISIBLE_ADDON_PACK_IDS.map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => setSelectedBucket(pid)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedBucket === pid
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ADDON_PACKS[pid].name.replace(' Pack', '')}
              </button>
            ))}
          </div>

          <div className="relative sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter features..."
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#20a386]"
            />
          </div>
        </div>

        <div className="space-y-4">
          {BUCKET_ORDER.filter((b) => selectedBucket === 'all' || selectedBucket === b).map(
            (bucket) => {
              const keys = PACK_FEATURE_KEYS[bucket].filter((key) => {
                if (HIDDEN_KEY_SET.has(key)) return false;
                if (!normalizedSearch) return true;
                const def = FEATURE_DEFINITIONS[key];
                return (
                  def.name.toLowerCase().includes(normalizedSearch) ||
                  def.description.toLowerCase().includes(normalizedSearch) ||
                  key.toLowerCase().includes(normalizedSearch)
                );
              });
              if (keys.length === 0) return null;

              const bucketTitle = bucket === 'base' ? 'Base Plan (Core POS & Operations)' : ADDON_PACKS[bucket].name;
              const bucketStatus =
                bucket === 'base'
                  ? 'Always Included'
                  : config.enabledPacks.includes(bucket)
                    ? 'Pack Active'
                    : 'Pack Locked';

              return (
                <div
                  key={bucket}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden"
                >
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{bucketTitle}</span>
                    <span className="text-xs text-slate-500">{bucketStatus}</span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {keys.map((key) => {
                      const def = FEATURE_DEFINITIONS[key];
                      const entry = resolved[key];
                      const overrideMode = getOverrideMode(key);
                      const dependents = getFeatureDependents(key);

                      return (
                        <div
                          key={key}
                          className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-slate-900">{def.name}</span>
                              <span className="text-xs font-mono text-slate-400">{key}</span>
                              <span className="text-slate-300" aria-hidden="true">·</span>
                              {entry.state === 'enabled' && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Enabled
                                </span>
                              )}
                              {entry.state === 'locked' && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                                  <Lock className="w-3.5 h-3.5" />
                                  Locked
                                </span>
                              )}
                              {entry.state === 'disabled' && (
                                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  Disabled
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-slate-500">{def.description}</p>

                            {(def.dependsOn.length > 0 || entry.blockedByDependency) && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 pt-0.5">
                                {def.dependsOn.length > 0 && (
                                  <span>
                                    Requires:{' '}
                                    {def.dependsOn
                                      .map((d) => FEATURE_DEFINITIONS[d]?.name || d)
                                      .join(', ')}
                                  </span>
                                )}
                                {entry.blockedByDependency && (
                                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                    <Info className="w-3 h-3" />
                                    Blocked by {FEATURE_DEFINITIONS[entry.blockedByDependency]?.name}
                                  </span>
                                )}
                                {dependents.length > 0 && overrideMode === 'force_off' && (
                                  <span className="text-slate-500">
                                    Cascades to {dependents.length} dependent feature(s)
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg shrink-0 self-start sm:self-center">
                            {(
                              [
                                { id: 'inherit', label: 'Plan' },
                                { id: 'force_on', label: 'Force On' },
                                { id: 'force_off', label: 'Disable' },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => handleSetOverride(key, opt.id)}
                                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                                  overrideMode === opt.id
                                    ? opt.id === 'force_off'
                                      ? 'bg-slate-800 text-white shadow-xs'
                                      : opt.id === 'force_on'
                                        ? 'bg-primary text-white shadow-xs'
                                        : 'bg-white text-slate-900 shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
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
