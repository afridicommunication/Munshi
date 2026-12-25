import React from 'react';
import { Lock, ShieldOff, ArrowLeft, Settings, CheckCircle2 } from '../icons';
import { useApp } from '../../context/AppContext';
import { isRestrictedBranchStaff } from '../../config/ownerPortal';
import {
  ADDON_PACKS,
  FEATURE_DEFINITIONS,
  getFirstAccessibleRoute,
  PACK_FEATURE_KEYS,
  type FeatureAccessState,
  type ResolvedFeatureEntry,
} from '../../lib/featureFlags';

interface FeatureBlockedPageProps {
  state: Exclude<FeatureAccessState, 'enabled'>;
  routeLabel: string;
  entry?: ResolvedFeatureEntry;
}

export const FeatureBlockedPage: React.FC<FeatureBlockedPageProps> = ({
  state,
  routeLabel,
  entry,
}) => {
  const { setActiveRoute, resolvedFeatures, currentUser } = useApp();
  const isStaff = isRestrictedBranchStaff(currentUser.role);
  const isLocked = state === 'locked';
  const featureDef = entry ? FEATURE_DEFINITIONS[entry.key] : undefined;
  const packId =
    entry?.requiredPackId ||
    (featureDef && featureDef.packId !== 'base' ? featureDef.packId : undefined);
  const packDef = packId ? ADDON_PACKS[packId] : undefined;
  const packFeatures = packId ? PACK_FEATURE_KEYS[packId] : [];
  const fallbackRoute = getFirstAccessibleRoute(resolvedFeatures);

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-sm p-8 text-center space-y-5">
        <div
          className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center ${isLocked
              ? 'bg-amber-50 border border-amber-200 text-amber-700'
              : 'bg-slate-100 border border-slate-200 text-slate-600'
            }`}
        >
          {isLocked ? <Lock className="w-7 h-7" /> : <ShieldOff className="w-7 h-7" />}
        </div>

        <div className="space-y-1.5">
          <p
            className={`text-xs font-semibold uppercase tracking-wider ${isLocked ? 'text-amber-700' : 'text-slate-500'
              }`}
          >
            {isLocked ? 'Module Turned Off' : 'Module Unavailable'}
          </p>
          <h1 className="text-xl font-bold text-slate-900">
            {isLocked
              ? `${routeLabel} (${packDef?.name || 'Branch Module'}) is turned off`
              : `${routeLabel} is disabled for this branch`}
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            {isLocked
              ? packDef?.description ||
              'This module is currently turned off for this branch. Contact the Owner for access.'
              : 'This section has been turned off for this branch workspace.'}
          </p>
        </div>

        {isLocked && packFeatures.length > 0 && (
          <div className="text-left rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Included in {packDef?.name}:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {packFeatures.map((fk) => (
                <div key={fk} className="flex items-center gap-1.5 text-xs text-slate-600">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="truncate">{FEATURE_DEFINITIONS[fk].shortName}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveRoute(fallbackRoute)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to Available Workspace</span>
          </button>
          {!isStaff && (
            <button
              type="button"
              onClick={() => setActiveRoute('/settings')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
