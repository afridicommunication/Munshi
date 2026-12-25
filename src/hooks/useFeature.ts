import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  ADDON_PACKS,
  evaluateAnyFeatureAccess,
  FEATURE_DEFINITIONS,
  type AddonPackDefinition,
  type FeatureAccessState,
  type FeatureDefinition,
  type FeatureKey,
  type ResolvedFeatureEntry,
} from '../lib/featureFlags';

export interface UseFeatureResult {
  key: FeatureKey;
  state: FeatureAccessState;
  enabled: boolean;
  disabled: boolean;
  locked: boolean;
  entry: ResolvedFeatureEntry;
  definition: FeatureDefinition;
  requiredPack?: AddonPackDefinition;
  openUpgrade: () => void;
}

export function useFeature(key: FeatureKey): UseFeatureResult {
  const { resolvedFeatures, openUpgradeModal } = useApp();

  return useMemo(() => {
    const entry = resolvedFeatures[key];
    const definition = FEATURE_DEFINITIONS[key];
    const state: FeatureAccessState = entry?.state ?? 'enabled';
    const requiredPack = entry?.requiredPackId ? ADDON_PACKS[entry.requiredPackId] : undefined;

    return {
      key,
      state,
      enabled: state === 'enabled',
      disabled: state === 'disabled',
      locked: state === 'locked',
      entry,
      definition,
      requiredPack,
      openUpgrade: () => openUpgradeModal(key),
    };
  }, [resolvedFeatures, key, openUpgradeModal]);
}

export function useAnyFeature(keys: readonly FeatureKey[]) {
  const { resolvedFeatures, openUpgradeModal } = useApp();

  return useMemo(() => {
    const { state, primaryEntry } = evaluateAnyFeatureAccess(keys, resolvedFeatures);
    const primaryKey = primaryEntry?.key ?? keys[0];
    const requiredPack = primaryEntry?.requiredPackId
      ? ADDON_PACKS[primaryEntry.requiredPackId]
      : undefined;

    return {
      state,
      enabled: state === 'enabled',
      disabled: state === 'disabled',
      locked: state === 'locked',
      primaryEntry,
      requiredPack,
      openUpgrade: () => {
        if (primaryKey) openUpgradeModal(primaryKey);
      },
    };
  }, [keys, resolvedFeatures, openUpgradeModal]);
}
