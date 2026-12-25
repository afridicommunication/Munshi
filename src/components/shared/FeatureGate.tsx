import React from 'react';
import { Lock } from '../icons';
import { useFeature } from '../../hooks/useFeature';
import type { FeatureKey } from '../../lib/featureFlags';

interface FeatureGateProps {
  feature: FeatureKey;
  /**
   * Controls how subscription-restricted ('locked') items render.
   * - 'hide': Hide when locked (same as disabled)
   * - 'lock-button': Show a clean locked trigger that opens the Upgrade modal
   * - 'custom': Render `lockedFallback`
   * Note: Explicitly disabled features ('disabled') are ALWAYS hidden (or render `disabledFallback`).
   */
  lockedBehavior?: 'hide' | 'lock-button' | 'custom';
  lockedLabel?: string;
  lockedClassName?: string;
  lockedFallback?: React.ReactNode;
  disabledFallback?: React.ReactNode;
  children: React.ReactNode;
}

export const FeatureGate: React.FC<FeatureGateProps> = ({
  feature,
  lockedBehavior = 'hide',
  lockedLabel,
  lockedClassName,
  lockedFallback = null,
  disabledFallback = null,
  children,
}) => {
  const { enabled, locked, definition, requiredPack, openUpgrade } = useFeature(feature);

  if (enabled) {
    return <>{children}</>;
  }

  if (locked) {
    if (lockedBehavior === 'custom') {
      return <>{lockedFallback}</>;
    }
    if (lockedBehavior === 'lock-button') {
      return (
        <button
          type="button"
          onClick={openUpgrade}
          title={`Requires ${requiredPack?.name || 'Add-On Pack'}`}
          className={
            lockedClassName ||
            'inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 transition-colors'
          }
        >
          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
          <span>{lockedLabel || definition.shortName}</span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-200/60 px-1.5 py-0.5 rounded">
            Upgrade
          </span>
        </button>
      );
    }
    return null;
  }

  return <>{disabledFallback}</>;
};

export const LockBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    className={`inline-flex items-center gap-1 rounded bg-amber-100 text-amber-800 border border-amber-200 font-semibold shrink-0 ${
      compact ? 'px-1 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[10px] uppercase tracking-wider'
    }`}
  >
    <Lock className="w-2.5 h-2.5" />
    {!compact && <span>Pro</span>}
  </span>
);
