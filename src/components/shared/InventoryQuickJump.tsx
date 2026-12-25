import React from 'react';
import { Smartphone, Package, Boxes } from '../icons';
import { useApp } from '../../context/AppContext';
import { Tabs, type TabItem } from '../ui/Tabs';
import { useFeature } from '../../hooks/useFeature';
import { getCatalogModuleLabel } from '../../lib/featureFlags';
import { LockBadge } from './FeatureGate';

export const InventoryQuickJump: React.FC = () => {
  const { activeRoute, setActiveRoute, mobileUnits, products, shelves, resolvedFeatures } = useApp();
  const catalogLabel = getCatalogModuleLabel(resolvedFeatures);
  const mobilesFeat = useFeature('mobiles.imei_inventory');
  const productsFeat = useFeature('inventory.products_catalog');
  const racksFeat = useFeature('inventory.racks_shelves');

  const availablePhonesCount = (mobileUnits || []).filter((u) => u.status === 'available').length;
  const accessoriesCount = (products || []).filter((p) => p.trackingType !== 'serialized').length;

  const items: Array<{
    tab: TabItem;
    feature: ReturnType<typeof useFeature>;
  }> = [
    {
      feature: mobilesFeat,
      tab: {
        id: '/inventory/mobiles',
        label: 'Phones',
        count: availablePhonesCount,
        icon: <Smartphone className="w-3.5 h-3.5" />,
        locked: mobilesFeat.locked,
        badge: mobilesFeat.locked ? <LockBadge compact /> : undefined,
      },
    },
    {
      feature: productsFeat,
      tab: {
        id: '/products',
        label: catalogLabel.shortTitle,
        count: accessoriesCount,
        icon: <Package className="w-3.5 h-3.5" />,
        locked: productsFeat.locked,
        badge: productsFeat.locked ? <LockBadge compact /> : undefined,
      },
    },
    {
      feature: racksFeat,
      tab: {
        id: '/inventory',
        label: 'Racks',
        count: (shelves || []).length,
        icon: <Boxes className="w-3.5 h-3.5" />,
        locked: racksFeat.locked,
        badge: racksFeat.locked ? <LockBadge compact /> : undefined,
      },
    },
  ];

  const visibleItems = items.filter((it) => !it.feature.disabled);
  if (visibleItems.length <= 1) {
    return null;
  }

  return (
    <Tabs
      ariaLabel="Stock section"
      activeTab={activeRoute}
      onChange={(nextRoute) => {
        const match = visibleItems.find((it) => it.tab.id === nextRoute);
        if (match?.feature.locked) {
          match.feature.openUpgrade();
          return;
        }
        setActiveRoute(nextRoute);
      }}
      size="sm"
      className="w-full sm:w-fit"
      fullWidth={false}
      tabs={visibleItems.map((it) => it.tab)}
    />
  );
};
