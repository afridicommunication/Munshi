import {
  ALL_ADDON_PACK_IDS,
  createDefaultTenantFeatureConfig,
  normalizeTenantFeatureConfig,
  resolveTenantFeatures,
  type AddonPackId,
  type ResolvedFeatureMap,
  type TenantFeatureConfig,
} from './featureFlags';
import {
  isSparePartCategoryId,
  isSparePartProductId,
  SPARE_PARTS_SHELF_PREFIX,
} from '../data/catalogData';
import type {
  BusinessSettings,
  Category,
  DealerLoan,
  InventoryLocation,
  MobileUnit,
  Product,
  Sale,
  Shelf,
  StockAdjustment,
  StockMovement,
} from '../types';

export type DemoPresetId =
  | 'accessories_only'
  | 'spare_parts_only'
  | 'accessories_and_spare_parts'
  | 'mobiles_and_accessories'
  | 'full_erp';

export interface DemoPresetDefinition {
  id: DemoPresetId;
  label: string;
  description: string;
  featureConfig: TenantFeatureConfig;
}

const baseNonCatalogPacks: AddonPackId[] = ALL_ADDON_PACK_IDS.filter(
  (id) =>
    id !== 'pack_thermal_printing' &&
    id !== 'pack_serialized_mobiles' &&
    id !== 'pack_spare_parts'
);

export const DEMO_PRESETS: Record<DemoPresetId, DemoPresetDefinition> = {
  accessories_only: {
    id: 'accessories_only',
    label: 'Accessories Only',
    description: 'Mobile accessories wholesale (cables, chargers, covers, earbuds) without spare parts or IMEI phones.',
    featureConfig: normalizeTenantFeatureConfig({
      plan: 'base',
      enabledPacks: baseNonCatalogPacks,
      overrides: {},
    }),
  },
  spare_parts_only: {
    id: 'spare_parts_only',
    label: 'Spare Parts Only',
    description: 'Mobile repairing shop spare parts (LCD panels, batteries, charging strips, back glass, tools) only.',
    featureConfig: normalizeTenantFeatureConfig({
      plan: 'base',
      enabledPacks: [...baseNonCatalogPacks, 'pack_spare_parts'],
      overrides: {
        'inventory.accessories': false,
      },
    }),
  },
  accessories_and_spare_parts: {
    id: 'accessories_and_spare_parts',
    label: 'Accessories & Spare Parts',
    description: 'Combined mobile accessories and repairing spare parts catalog.',
    featureConfig: normalizeTenantFeatureConfig({
      plan: 'base',
      enabledPacks: [...baseNonCatalogPacks, 'pack_spare_parts'],
      overrides: {},
    }),
  },
  mobiles_and_accessories: {
    id: 'mobiles_and_accessories',
    label: 'Phones (IMEI) + Accessories',
    description: 'Serialized IMEI mobile phone lots plus mobile accessories wholesale.',
    featureConfig: createDefaultTenantFeatureConfig(),
  },
  full_erp: {
    id: 'full_erp',
    label: 'Full ERP (All Modules)',
    description: 'Mobile IMEI phones, Accessories, Spare Parts, Dealers Khata, Reports & Expenses.',
    featureConfig: normalizeTenantFeatureConfig({
      plan: 'base',
      enabledPacks: ALL_ADDON_PACK_IDS.filter((id) => id !== 'pack_thermal_printing'),
      overrides: {},
    }),
  },
};

export function getDemoConfigSignature(config: TenantFeatureConfig): string {
  const normalized = normalizeTenantFeatureConfig(config);
  const packs = [...normalized.enabledPacks].sort().join(',');
  const overrides = Object.entries(normalized.overrides)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}:${v}`)
    .join(',');
  return `${packs}|${overrides}`;
}

export function filterDemoMockDataset(
  resolved: ResolvedFeatureMap,
  input: {
    categories: Category[];
    shelves: Shelf[];
    products: Product[];
    inventoryLocations: InventoryLocation[];
    mobileUnits: MobileUnit[];
    dealerLoans: DealerLoan[];
    sales: Sale[];
    stockMovements: StockMovement[];
    stockAdjustments: StockAdjustment[];
    businessSettings: BusinessSettings;
  }
) {
  const hasAccessories = resolved['inventory.accessories']?.state === 'enabled';
  const hasSpareParts = resolved['inventory.spare_parts']?.state === 'enabled';
  const hasMobiles = resolved['mobiles.imei_inventory']?.state === 'enabled';
  const hasDealers = resolved['dealers.directory']?.state === 'enabled';

  const categories = input.categories.filter((c) => {
    if (c.id === 'cat-mobiles') return hasMobiles;
    if (isSparePartCategoryId(c.id)) return hasSpareParts;
    return hasAccessories;
  });

  const shelves = input.shelves.filter((s) => {
    if (s.id === 'shf-mob-1') return hasMobiles;
    if (s.id.startsWith(SPARE_PARTS_SHELF_PREFIX)) return hasSpareParts;
    return hasAccessories;
  });

  const products = input.products.filter((p) => {
    if (p.trackingType === 'serialized') return hasMobiles;
    if (isSparePartProductId(p.id) || isSparePartCategoryId(p.categoryId)) {
      return hasSpareParts;
    }
    return hasAccessories;
  });

  const allowedProductIds = new Set(products.map((p) => p.id));
  const allowedShelfIds = new Set(shelves.map((s) => s.id));

  const inventoryLocations = input.inventoryLocations.filter(
    (loc) => allowedProductIds.has(loc.productId) && allowedShelfIds.has(loc.shelfId)
  );

  const mobileUnits = hasMobiles ? input.mobileUnits : [];
  const dealerLoans = hasDealers ? input.dealerLoans : [];

  const sales = input.sales.filter((sale) => {
    if (
      !hasMobiles &&
      sale.items.some(
        (item) =>
          (item.mobileUnitIds && item.mobileUnitIds.length > 0) ||
          (item.imeis && item.imeis.length > 0)
      )
    ) {
      return false;
    }
    return true;
  });

  const stockMovements = input.stockMovements.filter(
    (m) =>
      allowedProductIds.has(m.productId) &&
      allowedShelfIds.has(m.fromShelfId) &&
      allowedShelfIds.has(m.toShelfId)
  );

  const stockAdjustments = input.stockAdjustments.filter(
    (a) => allowedProductIds.has(a.productId) && allowedShelfIds.has(a.shelfId)
  );

  let tagline = input.businessSettings.tagline;
  if (hasSpareParts && !hasAccessories && !hasMobiles) {
    tagline = 'Mobile Spare Parts & Repairing Wholesale';
  } else if (hasAccessories && hasSpareParts && !hasMobiles) {
    tagline = 'Mobile Accessories & Spare Parts Wholesale';
  } else if (hasAccessories && !hasSpareParts && !hasMobiles) {
    tagline = 'Mobile Accessories Wholesale';
  } else if (hasMobiles && hasSpareParts && hasAccessories) {
    tagline = 'Mobile Phones, Accessories & Spare Parts Wholesale';
  }

  return {
    categories,
    shelves,
    products,
    inventoryLocations,
    mobileUnits,
    dealerLoans,
    sales,
    stockMovements,
    stockAdjustments,
    businessSettings: {
      ...input.businessSettings,
      tagline,
    },
  };
}

export function resolveDemoPresetFromUrl(): DemoPresetDefinition | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('demo') as DemoPresetId | null;
    if (key && key in DEMO_PRESETS) {
      return DEMO_PRESETS[key];
    }
  } catch {
    // Ignore URL parse errors
  }
  return null;
}

export function resolveDemoFeatureConfig(raw?: TenantFeatureConfig | null): {
  config: TenantFeatureConfig;
  resolved: ResolvedFeatureMap;
} {
  const config = normalizeTenantFeatureConfig(raw);
  return {
    config,
    resolved: resolveTenantFeatures(config),
  };
}
