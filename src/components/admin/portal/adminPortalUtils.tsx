import React from 'react';
import { Store } from '../../icons';
import { type PlatformAnalyticsPeriod } from '../../../lib/apiAdapter';

export type AdminSection = 'overview' | 'shops' | 'modules' | 'sales';

export const PERIOD_OPTIONS: { id: PlatformAnalyticsPeriod; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'last_3_months', label: 'Last 3 Months' },
  { id: 'last_6_months', label: 'Last 6 Months' },
  { id: 'all_time', label: 'All Time' },
];

export function formatPkr(amount: number): string {
  return `Rs. ${Math.round(amount || 0).toLocaleString()}`;
}

export function formatCompactPkr(amount: number): string {
  const val = Math.abs(amount || 0);
  if (val >= 10_000_000) return `${(amount / 10_000_000).toFixed(1)}Cr`;
  if (val >= 100_000) return `${(amount / 100_000).toFixed(1)}L`;
  if (val >= 1_000) return `${(amount / 1_000).toFixed(0)}k`;
  return String(Math.round(amount || 0));
}

export function routeToSection(route: string): AdminSection {
  if (route === '/admin/shops') return 'shops';
  if (route === '/admin/modules') return 'modules';
  if (route === '/admin/sales') return 'sales';
  return 'overview';
}

export const ShopAvatar: React.FC<{ name: string; logoUrl?: string | null }> = ({ name, logoUrl }) => {
  if (logoUrl) {
    return (
      <div className="w-9 h-9 rounded-lg border border-[#dde5dc] bg-white overflow-hidden flex items-center justify-center shrink-0">
        <img
          src={logoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain p-0.5"
        />
      </div>
    );
  }
  return (
    <div className="w-9 h-9 rounded-lg bg-primary-light border border-[#dde5dc] text-primary flex items-center justify-center shrink-0">
      <Store className="w-4.5 h-4.5" />
    </div>
  );
};
