'use client';

import type { LucideIcon } from 'lucide-react';
import { KpiGrid, kpiColumnsFor } from '@/components/analytics/ui/KpiGrid';
import { Reveal } from '@/components/analytics/ui/Reveal';
import { StatCard, type StatTone } from '@/components/analytics/ui/StatCard';
import { MOTION, staggerDelay } from '@/components/analytics/ui/motion';

export type WorkspaceKpiMetric = {
  title: string;
  value: string;
  caption?: string;
  icon: LucideIcon;
  iconShell?: string;
  delta?: number | null;
  deltaSuffix?: string;
  invertDelta?: boolean;
  onClick?: () => void;
  active?: boolean;
};

function metricAttention(shell?: string): StatTone {
  const value = shell ?? '';
  if (value.includes('red')) return 'risk';
  if (value.includes('orange') || value.includes('amber') || value.includes('yellow')) return 'watch';
  return 'default';
}

function heroProgress(metric: WorkspaceKpiMetric): number {
  const pct = metric.value.match(/(\d+(?:\.\d+)?)\s*%/);
  if (pct) return Math.max(0, Math.min(100, Number(pct[1])));
  const ratio = metric.value.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
  if (ratio) {
    const den = Number(ratio[2]);
    if (!den) return 0;
    return Math.max(0, Math.min(100, Math.round((Number(ratio[1]) / den) * 100)));
  }
  const plain = Number(metric.value.replace(/,/g, ''));
  if (Number.isFinite(plain) && plain >= 0 && plain <= 100 && /score|health/i.test(metric.title)) {
    return plain;
  }
  return 0;
}

function heroIndexFor(metrics: WorkspaceKpiMetric[]) {
  const match = metrics.findIndex((metric) => {
    const title = metric.title.toLowerCase();
    if (title.includes('drop') || title.includes('at risk') || title.includes('gap')) return false;
    return /%/.test(metric.value) || /health|score|success/.test(title);
  });
  return match >= 0 ? match : 0;
}

function heroStatus(metric: WorkspaceKpiMetric, progress: number) {
  if (metric.value.trim() === '0' || metric.value.trim() === '0%') {
    return metric.caption || 'none yet';
  }
  if (progress === 0 && /%/.test(metric.value)) return metric.caption || 'none started yet';
  return metric.caption;
}

/** Workspace admin analytics KPI strip (StatCard + KpiGrid). Drawer is owned by the parent. */
export function WorkspaceKpiMetricStrip({ metrics }: { metrics: WorkspaceKpiMetric[] }) {
  const heroIndex = heroIndexFor(metrics);

  return (
    <section aria-label="Key metrics" className="w-full min-w-0">
      <KpiGrid columns={kpiColumnsFor(metrics.length)} label="Key metrics">
        {metrics.map((m, i) => {
          const featured = i === heroIndex;
          const progress = featured ? heroProgress(m) : null;
          const hint = featured && progress != null ? heroStatus(m, progress) : m.caption;

          return (
            <Reveal key={m.title} delay={staggerDelay(MOTION.delayKpi, i, MOTION.staggerKpi)} stretch>
              <StatCard
                cardDelaySeconds={staggerDelay(MOTION.delayKpi, i, MOTION.staggerKpi)}
                title={m.title}
                value={m.value}
                hint={hint}
                delta={m.delta}
                deltaSuffix={m.deltaSuffix}
                invertDelta={m.invertDelta}
                icon={m.icon}
                tone={metricAttention(m.iconShell)}
                highlight={featured}
                progress={progress}
                active={m.active}
                onClick={m.onClick}
              />
            </Reveal>
          );
        })}
      </KpiGrid>
    </section>
  );
}
