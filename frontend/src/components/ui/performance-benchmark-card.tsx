'use client';

import * as React from 'react';
import { motion, useSpring, useInView, useMotionValueEvent } from 'framer-motion';
import { BarChartHorizontal, Copy, Share } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref && typeof ref === 'object' && 'current' in ref) {
    (ref as React.MutableRefObject<T | null>).current = value;
  }
}

export interface PerformanceBenchmarkCompetitor {
  name: string;
  value: number;
  icon: React.ReactNode;
}

export interface PerformanceBenchmarkLevel {
  label: string;
  value: number;
  color: string;
}

export interface PerformanceBenchmarkCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  headerIcon: React.ReactNode;
  mainValue: number;
  /** Optional suffix after animated number (e.g. "%"). */
  mainValueSuffix?: string;
  percentageChange: number;
  /** Text after the delta (default: "% to last period"). */
  trendHint?: string;
  benchmarkAverage: number;
  competitors: PerformanceBenchmarkCompetitor[];
  /** Defaults to "Main competitors". */
  competitorsTitle?: string;
  performanceLevels: PerformanceBenchmarkLevel[];
  /** Defaults to "Performance benchmark levels". */
  performanceLevelsTitle?: string;
  filterDefaultValue?: string;
  filterItems?: { value: string; label: string }[];
  hideFilter?: boolean;
  /** When set, replaces the Share / Copy row (e.g. workspace DNA CTA). */
  primaryAction?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  onShare?: () => void;
  onCopyLink?: () => void;
  /** Renders above action buttons (e.g. DNA “missing sections” callout). */
  footerNotice?: React.ReactNode;
}

const AnimatedNumber = ({ value }: { value: number }) => {
  const ref = React.useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, margin: '0px' });
  const spring = useSpring(0, { mass: 0.8, stiffness: 75, damping: 15 });

  React.useEffect(() => {
    if (isInView) spring.set(value);
  }, [spring, value, isInView]);

  useMotionValueEvent(spring, 'change', (latest) => {
    const el = ref.current;
    if (el) el.textContent = Math.round(latest).toLocaleString();
  });

  return <span ref={ref} className="tabular-nums">0</span>;
};

const DEFAULT_FILTER_ITEMS = [
  { value: 'delivery', label: 'Delivery' },
  { value: 'dine-in', label: 'Dine-in' },
];

export const PerformanceBenchmarkCard = React.forwardRef<HTMLDivElement, PerformanceBenchmarkCardProps>(
  (
    {
      className,
      title,
      headerIcon,
      mainValue,
      mainValueSuffix,
      percentageChange,
      trendHint = '% to last period',
      benchmarkAverage,
      competitors,
      competitorsTitle = 'Main competitors',
      performanceLevels,
      performanceLevelsTitle = 'Performance benchmark levels',
      filterDefaultValue = 'delivery',
      filterItems = DEFAULT_FILTER_ITEMS,
      hideFilter,
      primaryAction,
      secondaryAction,
      onShare,
      onCopyLink,
      footerNotice,
      ...props
    },
    ref,
  ) => {
    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        assignRef(ref, node);
      },
      [ref],
    );

    const [chartReady, setChartReady] = React.useState(false);
    React.useEffect(() => {
      const id = requestAnimationFrame(() => setChartReady(true));
      return () => cancelAnimationFrame(id);
    }, []);
    const maxValue = Math.max(
      1,
      mainValue,
      benchmarkAverage,
      ...competitors.map((c) => c.value),
    );
    const totalLevelValue = performanceLevels[performanceLevels.length - 1]?.value ?? 1;

    const trendPositive = percentageChange > 0;
    const trendNegative = percentageChange < 0;
    const trendNeutral = !trendPositive && !trendNegative;

    return (
      <Card ref={setRefs} className={cn('mx-auto w-full max-w-lg', className)} {...props}>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center justify-between gap-2 text-base font-semibold">
            <div className="flex min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground">
              <span className="shrink-0">{headerIcon}</span>
              <span className="truncate">{title}</span>
            </div>
            {!hideFilter && filterItems.length > 0 ? (
              <Select defaultValue={filterDefaultValue}>
                <SelectTrigger
                  className="h-8 w-[120px] shrink-0 text-xs"
                  onClick={(e) => e.stopPropagation()}
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <SelectValue placeholder="Filter" />
                </SelectTrigger>
                <SelectContent>
                  {filterItems.map((it) => (
                    <SelectItem key={it.value} value={it.value}>
                      {it.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex items-end justify-between gap-4">
            <div>
              <p className="flex items-baseline gap-0.5 text-4xl font-bold tracking-tight">
                <AnimatedNumber value={mainValue} />
                {mainValueSuffix ? (
                  <span className="text-2xl font-semibold text-muted-foreground">{mainValueSuffix}</span>
                ) : null}
              </p>
              <p
                className={cn(
                  'text-xs font-medium',
                  trendPositive && 'text-emerald-500',
                  trendNegative && 'text-red-500',
                  trendNeutral && 'text-muted-foreground',
                )}
              >
                {trendNeutral ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <>
                    {trendPositive ? '▲' : '▼'} {Math.abs(percentageChange).toLocaleString()}
                    {trendHint}
                  </>
                )}
              </p>
            </div>
            <div className="w-1/2 min-w-[120px]">
              <div className="relative h-2 rounded-full bg-muted">
                <motion.div
                  className="absolute h-2 rounded-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: chartReady ? `${(mainValue / maxValue) * 100}%` : 0 }}
                  transition={{ duration: 1, ease: 'easeOut' }}
                />
                <motion.div
                  className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-foreground"
                  style={{
                    left: `${(benchmarkAverage / maxValue) * 100}%`,
                  }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: chartReady ? 1 : 0 }}
                  transition={{ duration: 0.5, delay: 0.8 }}
                />
              </div>
              <div className="mt-2 flex justify-between text-xs text-muted-foreground">
                <span>Benchmark average</span>
                <span className="tabular-nums">{benchmarkAverage.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="mb-6 space-y-3">
            <h3 className="text-sm font-medium">{competitorsTitle}</h3>
            {competitors.map((competitor) => (
              <div key={competitor.name} className="flex items-center gap-3">
                <div className="shrink-0 text-muted-foreground">{competitor.icon}</div>
                <span className="min-w-0 flex-1 truncate text-sm">{competitor.name}</span>
                <span className="shrink-0 text-sm font-medium tabular-nums">
                  {competitor.value.toLocaleString()}
                </span>
              </div>
            ))}
          </div>

          <div className="mb-6 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <BarChartHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              <span>{performanceLevelsTitle}</span>
            </h3>
            <div className="relative flex h-2 w-full overflow-hidden rounded-full">
              {performanceLevels.map((level, i) => {
                const prevValue = i > 0 ? performanceLevels[i - 1]!.value : 0;
                const width = ((level.value - prevValue) / totalLevelValue) * 100;
                return <div key={level.label} className={cn(level.color)} style={{ width: `${width}%` }} />;
              })}
            </div>
            <div className="flex justify-between gap-1 text-xs text-muted-foreground">
              {performanceLevels.map((level) => (
                <span key={level.label} className="min-w-0 truncate">
                  {level.label}
                </span>
              ))}
            </div>
          </div>

          {footerNotice ? <div className="mb-4">{footerNotice}</div> : null}

          {primaryAction || secondaryAction ? (
            <div className="flex gap-2">
              {primaryAction ? (
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  className="w-full"
                  onClick={(e) => {
                    e.stopPropagation();
                    primaryAction.onClick();
                  }}
                >
                  {primaryAction.label}
                </Button>
              ) : null}
              {secondaryAction ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={(e) => {
                    e.stopPropagation();
                    secondaryAction.onClick();
                  }}
                >
                  {secondaryAction.label}
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={(e) => {
                  e.stopPropagation();
                  onShare?.();
                }}
              >
                <Share className="mr-2 h-3 w-3" />
                Share
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={(e) => {
                  e.stopPropagation();
                  onCopyLink?.();
                }}
              >
                <Copy className="mr-2 h-3 w-3" />
                Copy link
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  },
);

PerformanceBenchmarkCard.displayName = 'PerformanceBenchmarkCard';
