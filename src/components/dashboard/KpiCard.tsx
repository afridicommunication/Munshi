import { type AppIcon } from '../icons';
import { cn } from '@/lib/utils';
import { TrendBadge } from '../shared/TrendBadge';
import { SparklineChart } from '../charts/SparklineChart';
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';

export interface KpiCardProps {
  label: string;
  value: number | string;
  isCurrency?: boolean;
  trend?: number;
  trendLabel?: string;
  subtitle?: string;
  icon: AppIcon;
  cardColor?: 'blue' | 'teal' | 'amber' | 'violet' | 'slate' | 'coral';
  sparklineData?: number[];
  sparklineLabels?: string[];
  isLoading?: boolean;
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  isCurrency = false,
  trend,
  trendLabel,
  subtitle,
  icon: Icon,
  sparklineData,
  sparklineLabels,
  onClick,
}: KpiCardProps) {
  const formattedValue =
    isCurrency && typeof value === 'number'
      ? `Rs. ${value.toLocaleString()}`
      : typeof value === 'number'
      ? value.toLocaleString()
      : value;

  return (
    <Card
      size="sm"
      onClick={onClick}
      className={cn(
        'solar-icon-trigger gap-0 overflow-visible rounded-[14px] bg-white dark:bg-[var(--tf-surface)] border border-[#dde5dc] dark:border-[var(--tf-border)] py-3.5 shadow-none ring-0 [--card-spacing:--spacing(4)] transition-colors',
        onClick && 'cursor-pointer hover:border-[#b9c7b7] hover:bg-[#fafbf9] dark:hover:bg-[var(--tf-surface-2)]'
      )}
    >
      <CardHeader className="grid-cols-[1fr_auto] items-center gap-2 pb-2">
        <p className="truncate text-xs font-medium text-[#6b7280] dark:text-[var(--tf-text-secondary)]">
          {label}
        </p>
        <CardAction>
          <div className="flex shrink-0 items-center justify-center">
            <Icon variant="bold" className="h-7 w-7 text-[#4b5563] dark:text-slate-300" />
          </div>
        </CardAction>
      </CardHeader>

      <CardContent className="pb-2 overflow-visible">
        <div className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span
              className="block truncate whitespace-nowrap font-mono tabular-nums text-lg sm:text-xl xl:text-[1.4rem] font-extrabold leading-tight tracking-tight text-[#1b1f1c] dark:text-[var(--tf-text-primary)]"
              title={String(formattedValue)}
            >
              {formattedValue}
            </span>
          </div>
          {sparklineData && sparklineData.length > 0 && (
            <div
              className="hidden h-7 w-16 shrink-0 opacity-85 sm:block hover:opacity-100 transition-opacity overflow-visible"
              onClick={(e) => e.stopPropagation()}
            >
              <SparklineChart
                data={sparklineData}
                color="#20a386"
                width={64}
                height={28}
                label={label}
                isCurrency={isCurrency}
                labels={sparklineLabels}
              />
            </div>
          )}
        </div>
      </CardContent>

      {trend !== undefined ? (
        <CardFooter className="border-0 border-transparent pt-1.5">
          <TrendBadge value={trend} label={trendLabel} className="w-full" />
        </CardFooter>
      ) : (
        subtitle && (
          <CardFooter className="border-0 border-transparent pt-1.5">
            <span className="text-[11px] text-[#6b7280] dark:text-[var(--tf-text-muted)] font-mono tabular-nums truncate w-full">
              {subtitle}
            </span>
          </CardFooter>
        )
      )}
    </Card>
  );
}
