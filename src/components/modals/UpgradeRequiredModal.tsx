import React from 'react';
import { X, Lock, CheckCircle2, Sparkles, Settings } from '../icons';
import { useApp } from '../../context/AppContext';
import { isRestrictedBranchStaff } from '../../config/ownerPortal';
import {
  ADDON_PACKS,
  FEATURE_DEFINITIONS,
  PACK_FEATURE_KEYS,
} from '../../lib/featureFlags';

export const UpgradeRequiredModal: React.FC = () => {
  const {
    upgradeModalFeature,
    closeUpgradeModal,
    resolvedFeatures,
    setActiveRoute,
    currentUser,
  } = useApp();

  if (!upgradeModalFeature) return null;
  const isStaff = isRestrictedBranchStaff(currentUser.role);

  const entry = resolvedFeatures[upgradeModalFeature];
  const featureDef = FEATURE_DEFINITIONS[upgradeModalFeature];
  const packId =
    entry?.requiredPackId ||
    (featureDef.packId !== 'base' ? featureDef.packId : undefined);
  const packDef = packId ? ADDON_PACKS[packId] : undefined;
  const packFeatures = packId ? PACK_FEATURE_KEYS[packId] : [upgradeModalFeature];

  const handleViewPlans = () => {
    closeUpgradeModal();
    setActiveRoute('/settings');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 bg-gradient-to-br from-amber-50 via-white to-slate-50 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                Module Disabled for Branch
              </p>
              <h2 id="upgrade-modal-title" className="text-lg font-bold text-slate-900 leading-tight">
                {packDef ? packDef.name : featureDef.name}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeUpgradeModal}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Close upgrade modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            <span className="font-semibold text-slate-900">{featureDef.name}</span> is currently
            turned off for this branch workspace.
            {packDef ? ` ${packDef.description}` : ''}
          </p>

          {entry?.blockedByDependency && (
            <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
              Requires dependency:{' '}
              <span className="font-semibold text-slate-800">
                {FEATURE_DEFINITIONS[entry.blockedByDependency].name}
              </span>
            </div>
          )}

          {packFeatures.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-2.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <span>Included in {packDef?.name || 'this pack'}</span>
              </div>
              <ul className="space-y-1.5">
                {packFeatures.map((fk) => (
                  <li key={fk} className="flex items-start gap-2 text-xs text-slate-600">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{FEATURE_DEFINITIONS[fk].name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-lg bg-blue-50 border border-blue-100 px-3.5 py-2.5 text-xs text-blue-800">
            Contact the Afridi Communication Owner if this section needs to be enabled for your branch.
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={closeUpgradeModal}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            Close
          </button>
          {!isStaff && (
            <button
              type="button"
              onClick={handleViewPlans}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Open Settings</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
