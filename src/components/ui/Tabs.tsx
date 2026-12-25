import React from 'react';
import { Select } from './Select';

export interface TabItem {
  id: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  locked?: boolean;
}

export interface TabsProps {
  tabs: TabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  /** Automatically render as a compact Select dropdown when tab count exceeds this threshold (default: 3). */
  autoSelectAbove?: number;
  /** Render inline segmented tabs on md+ screens and a compact Select dropdown below md. */
  selectOnMobile?: boolean;
  /** Keep tabs stretched evenly across available width when rendered as buttons. */
  fullWidth?: boolean;
  /** Compact height for inline toolbars/charts. */
  size?: 'sm' | 'md';
  /** Visual style for active tab. */
  tone?: 'primary' | 'surface';
  /** Accessible label when rendered as Select. */
  ariaLabel?: string;
  /** Enable search bar when rendered as Select. */
  searchable?: boolean;
  /** Placeholder text for Select search input. */
  searchPlaceholder?: string;
}

export const Tabs: React.FC<TabsProps> = ({
  tabs,
  activeTab,
  onChange,
  className = '',
  autoSelectAbove = 3,
  selectOnMobile = false,
  fullWidth = false,
  size = 'md',
  tone = 'primary',
  ariaLabel = 'Select view',
  searchable,
  searchPlaceholder,
}) => {
  const renderSelect = (forceFullWidth = false) => {
    const useFull = fullWidth || forceFullWidth;
    return (
      <Select
        inline={!useFull}
        selectSize={size}
        aria-label={ariaLabel}
        value={activeTab}
        onChange={(e) => onChange(e.target.value)}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        containerClassName={useFull ? `w-full ${className}` : `min-w-[160px] ${className}`}
        className="bg-[#f7f8f4] font-semibold"
        options={tabs.map((tab) => ({
          value: tab.id,
          label: tab.locked
            ? `${tab.label} (Upgrade)`
            : tab.count !== undefined
            ? `${tab.label} (${tab.count})`
            : tab.label,
        }))}
      />
    );
  };

  const sizeClasses = size === 'sm' ? 'h-8 px-3 text-xs gap-1.5' : 'h-10 px-3.5 text-xs sm:text-sm gap-2';

  const renderTabList = () => (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`${
        fullWidth ? 'grid w-full' : 'inline-flex max-w-full'
      } items-center gap-1 p-1 bg-[#f2f5ef] border border-[#dde5dc] rounded-xl ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${Math.max(1, tabs.length)}, minmax(0, 1fr))` } : undefined}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const activeClasses =
          tone === 'surface'
            ? 'bg-white text-[#1b1f1c] shadow-2xs'
            : 'bg-primary text-white shadow-2xs';

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center justify-center font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap min-w-0 ${sizeClasses} ${
              isActive
                ? activeClasses
                : tab.locked
                ? 'text-[#6b7280] hover:text-amber-900 hover:bg-amber-50/70'
                : 'text-[#4b5563] hover:text-[#1b1f1c] hover:bg-white/60'
            }`}
          >
            {tab.icon && <span className="shrink-0 flex items-center">{tab.icon}</span>}
            <span className="truncate">{tab.label}</span>
            {tab.count !== undefined && !tab.locked && (
              <span
                className={`font-mono tabular-nums text-[11px] shrink-0 ${
                  isActive
                    ? tone === 'surface'
                      ? 'text-[#6b7280]'
                      : 'text-white/85'
                    : 'text-[#6b7280]'
                }`}
              >
                ({tab.count})
              </span>
            )}
            {tab.badge}
          </button>
        );
      })}
    </div>
  );

  if (selectOnMobile) {
    return (
      <>
        <div className="md:hidden w-full">{renderSelect(true)}</div>
        <div className="hidden md:block max-w-full overflow-x-auto">{renderTabList()}</div>
      </>
    );
  }

  return tabs.length > autoSelectAbove ? renderSelect() : renderTabList();
};
