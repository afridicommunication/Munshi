import React from 'react';

interface SkeletonBlockProps {
  className?: string;
}

/** Base shimmer block. Size it with Tailwind width/height classes. */
export const SkeletonBlock: React.FC<SkeletonBlockProps> = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded-md bg-[#e8ede6] ${className}`} aria-hidden="true" />
);

/** Placeholder for a single KPI / stat card value area. */
export const KpiCardSkeleton: React.FC = () => (
  <div className="rounded-xl border border-[#dde5dc] bg-white p-4 space-y-3">
    <SkeletonBlock className="h-3 w-24" />
    <SkeletonBlock className="h-6 w-32" />
    <SkeletonBlock className="h-3 w-20" />
  </div>
);

interface KpiGridSkeletonProps {
  count?: number;
  className?: string;
}

export const KpiGridSkeleton: React.FC<KpiGridSkeletonProps> = ({
  count = 4,
  className = 'grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4',
}) => (
  <div className={className}>
    {Array.from({ length: count }).map((_, i) => (
      <KpiCardSkeleton key={i} />
    ))}
  </div>
);

/** Placeholder for a chart area. */
export const ChartSkeleton: React.FC<{ heightClass?: string }> = ({ heightClass = 'h-56' }) => (
  <div className="rounded-xl border border-[#dde5dc] bg-white p-4 space-y-3">
    <SkeletonBlock className="h-3 w-32" />
    <div className={`flex items-end gap-2 ${heightClass}`}>
      {[40, 65, 50, 80, 55, 70, 45].map((h, i) => (
        <div
          key={i}
          className="flex-1 animate-pulse rounded-t-md bg-[#e8ede6]"
          style={{ height: `${h}%` }}
        />
      ))}
    </div>
  </div>
);

interface TableRowsSkeletonProps {
  rows?: number;
  columns?: number;
}

/** Placeholder rows for a data table body. */
export const TableRowsSkeleton: React.FC<TableRowsSkeletonProps> = ({ rows = 6, columns = 5 }) => (
  <div className="rounded-xl border border-[#dde5dc] bg-white divide-y divide-[#eef2ed]">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex items-center gap-4 px-4 py-3">
        {Array.from({ length: columns }).map((__, c) => (
          <SkeletonBlock key={c} className={`h-3 ${c === 0 ? 'w-28' : 'flex-1'}`} />
        ))}
      </div>
    ))}
  </div>
);

/** Placeholder for a dealer / supplier detail header. */
export const DetailHeaderSkeleton: React.FC = () => (
  <div className="rounded-xl border border-[#dde5dc] bg-white p-5 space-y-4">
    <div className="flex items-center gap-3">
      <SkeletonBlock className="h-10 w-10 rounded-full" />
      <div className="flex-1 space-y-2">
        <SkeletonBlock className="h-4 w-48" />
        <SkeletonBlock className="h-3 w-32" />
      </div>
    </div>
    <KpiGridSkeleton count={4} />
  </div>
);

/** Generic page content placeholder used while a workspace is loading. */
export const PageContentSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="flex items-center justify-between">
      <SkeletonBlock className="h-6 w-44" />
      <SkeletonBlock className="h-9 w-28" />
    </div>
    <KpiGridSkeleton count={4} />
    <TableRowsSkeleton rows={6} columns={5} />
  </div>
);
