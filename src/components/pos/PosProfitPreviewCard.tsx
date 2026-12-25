import React from 'react';
import { TrendingUp } from '../icons';
import { MetricTile } from '../ui';

interface PosProfitPreviewCardProps {
  showAnalytics: boolean;
  onToggleAnalytics: () => void;
  totalCost: number;
  grossProfit: number;
  marginPercent: number | string;
}

export const PosProfitPreviewCard: React.FC<PosProfitPreviewCardProps> = ({
  showAnalytics,
  onToggleAnalytics,
  totalCost,
  grossProfit,
  marginPercent,
}) => {
  return (
    <div className="bg-[#f7f8f4] p-3 rounded-xl border border-[#dde5dc] text-xs space-y-2">
      <button
        type="button"
        onClick={onToggleAnalytics}
        className="w-full flex items-center justify-between font-bold text-[#1b1f1c] cursor-pointer"
      >
        <span className="flex items-center gap-1.5 text-xs">
          <TrendingUp className="w-4 h-4 text-primary" />
          <span>Profit</span>
        </span>
        <span className="text-xs text-primary font-semibold font-mono tabular-nums">
          {showAnalytics ? 'Hide' : `${marginPercent}%`}
        </span>
      </button>
      {showAnalytics && (
        <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-[#dde5dc]">
          <MetricTile
            label="Cost"
            tone="white"
            className="p-2 text-center rounded-lg"
            valueClassName="text-xs"
            value={`Rs. ${totalCost.toLocaleString()}`}
          />
          <MetricTile
            label="Profit"
            tone="white"
            className="p-2 text-center rounded-lg"
            valueClassName="text-xs text-[#15803d]"
            value={`Rs. ${grossProfit.toLocaleString()}`}
          />
          <MetricTile
            label="Margin"
            tone="white"
            className="p-2 text-center rounded-lg"
            valueClassName="text-xs text-primary"
            value={`${marginPercent}%`}
          />
        </div>
      )}
    </div>
  );
};
