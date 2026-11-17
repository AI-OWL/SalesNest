'use client';

import { AdminDenseKpi } from '@/components/analytics/ui/AdminDenseKpi';
import { analyticsKpiGridClass } from '@/components/analytics/ui/workspaceMetricStrip';
import type { PeopleKpi } from '@/features/owner-portfolio/people-readiness/PeopleTable';

type OwnerAnalyticsKpiSectionProps = {
  metrics: PeopleKpi[];
};

/** Compact KPI strip — admin cards, no grey headers or captions. */
export function OwnerAnalyticsKpiSection({ metrics }: OwnerAnalyticsKpiSectionProps) {
  return (
    <section aria-label="Key metrics">
      <div className={analyticsKpiGridClass(metrics.length)}>
        {metrics.map((m) => (
          <AdminDenseKpi
            key={m.title}
            label={m.title}
            value={m.value}
            hint={m.info}
            delta={m.delta}
            deltaSuffix={m.deltaSuffix}
            invertDelta={m.invertDelta}
            icon={m.icon}
            iconShell={m.iconShell}
            active={m.selected}
            onClick={m.onClick}
          />
        ))}
      </div>
    </section>
  );
}