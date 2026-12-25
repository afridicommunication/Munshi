import React from 'react';
import { RotateCcw, Save, SlidersHorizontal } from '../../icons';
import { Button, PageHeader, PageSection } from '../../ui';
import { ShopFeatureConfigEditor } from '../ShopFeatureConfigEditor';
import { type PlatformShopFeatureItem } from '../../../lib/apiAdapter';
import { createDefaultTenantFeatureConfig, type TenantFeatureConfig } from '../../../lib/featureFlags';

interface PlatformModulesSectionProps {
  shops: PlatformShopFeatureItem[];
  selectedModuleShopId: string;
  onSelectModuleShop: (shopId: string) => void;
  activeModuleShop: PlatformShopFeatureItem | null;
  moduleDraftConfig: TenantFeatureConfig;
  onModuleDraftChange: (next: TenantFeatureConfig) => void;
  onEnableAll: () => void;
  moduleDirty: boolean;
  savingModules: boolean;
  onSaveModules: () => void;
  onEditFullProfile: (shopId: string) => void;
}

export const PlatformModulesSection: React.FC<PlatformModulesSectionProps> = ({
  shops,
  selectedModuleShopId,
  onSelectModuleShop,
  activeModuleShop,
  moduleDraftConfig,
  onModuleDraftChange,
  onEnableAll,
  moduleDirty,
  savingModules,
  onSaveModules,
  onEditFullProfile,
}) => {
  return (
    <>
      <PageHeader
        title="Branch Features & Modules"
        actions={
          <>
            <select
              value={selectedModuleShopId}
              onChange={(e) => onSelectModuleShop(e.target.value)}
              className="h-9 px-3 rounded-lg border border-[#dde5dc] bg-white text-xs font-semibold text-[#1b1f1c] focus:outline-none focus:ring-2 focus:ring-primary max-w-[280px]"
            >
              {shops.map((s) => (
                <option key={s.shopId} value={s.shopId}>
                  {s.shopName} ({s.summary.enabled}/{s.summary.total} active)
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="outline"
              disabled={!activeModuleShop}
              onClick={() => {
                onModuleDraftChange(createDefaultTenantFeatureConfig());
                onEnableAll();
              }}
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Enable All
            </Button>
            <Button
              size="sm"
              variant="primary"
              isLoading={savingModules}
              disabled={!moduleDirty || !activeModuleShop}
              onClick={onSaveModules}
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Save Features
            </Button>
          </>
        }
      />

      {activeModuleShop ? (
        <PageSection
          title={`Toggle Features for: ${activeModuleShop.shopName}`}
          actions={
            <Button
              size="xs"
              variant="outline"
              leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" />}
              onClick={() => onEditFullProfile(activeModuleShop.shopId)}
            >
              Edit Branch Profile
            </Button>
          }
        >
          <ShopFeatureConfigEditor
            config={moduleDraftConfig}
            onChange={(next) => onModuleDraftChange(next)}
          />
        </PageSection>
      ) : (
        <PageSection title="No Branches Found">
          <p className="text-xs text-[#6b7280]">
            No branches available yet. Create or seed a branch to turn modules and features on or off.
          </p>
        </PageSection>
      )}
    </>
  );
};
