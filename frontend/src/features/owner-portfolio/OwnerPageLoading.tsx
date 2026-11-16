'use client';

import { BarChart2, Target, TrendingUp, Users } from 'lucide-react';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { ViewMotion } from '@/components/analytics/analyticsUi';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OWNER_TABLE_SHELL_CLASS,
  PeopleKpiRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
} from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

const SHELL_ICONS = [Users, TrendingUp, Target, BarChart2] as const;
const SHELL_SHELLS = [
  WORKSPACE_KPI_ICON_SHELL.sky,
  WORKSPACE_KPI_ICON_SHELL.emerald,
  WORKSPACE_KPI_ICON_SHELL.violet,
  WORKSPACE_KPI_ICON_SHELL.orange,
] as const;

/** Route / redirect: top progress bar only — same as hatch admin `loading.tsx`. */
export function OwnerPageLoading({ label = 'Loading workspace' }: { label?: string }) {
  return <RouteMorphLoading label={label} variant="embedded" />;
}

/** In-page fetch — KPI card skeletons + table block (matches admin overview `loading={kpiLoading}`). */
export function OwnerPageLoadingShell({
  embedded = false,
  eyebrow = 'Executive Suite',
  title = 'Loading…',
  subtitle = 'Pulling the latest portfolio data.',
  kpiCount = 4,
  showTabs = true,
  showTable = true,
  label,
}: {
  embedded?: boolean;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  kpiCount?: 3 | 4 | 5;
  showTabs?: boolean;
  showTable?: boolean;
  /** Screen reader label for the busy region */
  label?: string;
}) {
  const metrics = Array.from({ length: kpiCount }, (_, i) => ({
    title: '—',
    value: '—',
    caption: 'Loading',
    icon: SHELL_ICONS[i % SHELL_ICONS.length]!,
    iconShell: SHELL_SHELLS[i % SHELL_SHELLS.length]!,
  }));

  return (
    <div
      className={cn(!embedded && ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}
      aria-busy="true"
      aria-live="polite"
      aria-label={label ?? `Loading ${title}`}
    >
      {embedded ? null : (
        <OwnerPageHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
      )}
      <ViewMotion>
        <OwnerPageStack
          tabBarClassName="border-0"
          kpis={<PeopleKpiRow loading metrics={metrics} />}
          tabs={
            showTabs ? (
              <div className="flex flex-wrap gap-3 pb-2">
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className="h-9 w-[5.5rem] animate-pulse rounded-lg bg-[color:var(--s4)]"
                    aria-hidden
                  />
                ))}
              </div>
            ) : undefined
          }
        >
          {showTable ? (
            <div className={cn(OWNER_TABLE_SHELL_CLASS, 'p-4')}>
              <div className="space-y-2.5">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-11 w-full animate-pulse rounded-md bg-[color:var(--s4)]" />
                ))}
              </div>
            </div>
          ) : (
            <div className="min-h-[200px] w-full animate-pulse rounded-lg bg-[color:var(--s4)]" aria-hidden />
          )}
        </OwnerPageStack>
      </ViewMotion>
    </div>
  );
}

/** Panel/tab lazy load — embedded morph only (same as Company DNA). */
export function OwnerPanelLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[12rem] flex-1 flex-col" role="status" aria-busy="true" aria-live="polite">
      <RouteMorphLoading label={label} variant="embedded" topLoader={false} />
    </div>
  );
}