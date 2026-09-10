'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fetchPeopleReadiness } from '@/features/owner-portfolio/api';
import { mapPeopleReadiness } from '@/features/owner-portfolio/people-readiness/model';
import { RepReadinessDistributionTab } from '@/features/owner-portfolio/people-readiness/RepReadinessDistributionTab';
import { BenchStrengthTab } from '@/features/owner-portfolio/people-readiness/BenchStrengthTab';
import { NewHireRampTrackerTab } from '@/features/owner-portfolio/people-readiness/NewHireRampTrackerTab';
import { TurnoverRiskTab } from '@/features/owner-portfolio/people-readiness/TurnoverRiskTab';
import { ConfidenceCompetenceGapTab } from '@/features/owner-portfolio/people-readiness/ConfidenceCompetenceGapTab';
import { PerformanceTrendsTab } from '@/features/owner-portfolio/people-readiness/PerformanceTrendsTab';
import { OwnerPageHeader, OwnerPageStack } from '@/features/owner-portfolio/OwnerPageHeader';
import {
  OwnerKpiBreakdownDrawer,
  useOwnerKpiDrawer,
} from '@/features/owner-portfolio/OwnerKpiBreakdownDrawer';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { AlertTriangle, ShieldCheck, Users } from 'lucide-react';

const SECTION_TABS = [
  { id: 'distribution' as const, label: 'Rep Readiness' },
  { id: 'bench' as const, label: 'Bench Strength' },
  { id: 'ramp' as const, label: 'New Hire Ramp' },
  { id: 'turnover' as const, label: 'Turnover Risk' },
  { id: 'confidence' as const, label: 'Confidence Gap' },
  { id: 'performance' as const, label: 'Performance Trends' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'distribution';
}

export function OwnerPeopleReadinessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));
  const kpi = useOwnerKpiDrawer<'green' | 'yellow' | 'red'>();

  const people = useQuery({
    queryKey: ['owner-people-readiness'],
    queryFn: async () => {
      const res = await fetchPeopleReadiness();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load people & readiness');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!people.data) return null;
    return mapPeopleReadiness(people.data);
  }, [people.data]);

  useEffect(() => {
    const param = searchParams.get('section');
    if (!param) return;
    const parsed = parseSection(param);
    if (param !== parsed) {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', parsed);
      router.replace(`?${params.toString()}`, { scroll: false });
    }
  }, [searchParams, router]);

  const handleSectionChange = useCallback(
    (next: SectionId) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('section', next);
      router.replace(`?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  if (people.isError) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">Could not load People & Readiness</p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(people.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return null;

  const mix = model.portfolioMix;
  const mixPct = (n: number) => (mix.total ? Math.round((n / mix.total) * 100) : 0);
  const openBand = (band: 'green' | 'yellow' | 'red') => {
    if (kpi.kind !== band) handleSectionChange('distribution');
    kpi.toggle(band);
  };
  const bandReps = kpi.kind ? model.reps.filter((r) => r.band === kpi.kind) : [];
  const storeGroups = (() => {
    const map = new Map<string, typeof bandReps>();
    for (const r of bandReps) {
      const key = r.store || 'Unassigned store';
      const list = map.get(key);
      if (list) list.push(r);
      else map.set(key, [r]);
    }
    return [...map.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([store, rows]) => ({
        title: store,
        count: rows.length,
        items: rows.map((r) => ({
          id: r.id,
          title: r.name,
          detail: [
            r.pinpointer,
            r.weakObjectionCategories.slice(0, 2).join(', ') || null,
          ]
            .filter(Boolean)
            .join(' · '),
          trailing: r.quizScore != null ? `Quiz ${r.quizScore}` : undefined,
        })),
      }));
  })();
  const storesTouched = storeGroups.length;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="People Readiness"
        subtitle={`Who is ready, who needs help, and where coverage is thin across ${model.groupName}.`}
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Ready',
                value: `${mixPct(mix.green)}%`,
                caption: `${mix.green} of ${mix.total} reps`,
                icon: ShieldCheck,
                iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                valueClassName: 'text-[color:var(--g)]',
                onClick: () => openBand('green'),
                selected: kpi.kind === 'green',
              },
              {
                title: 'Watch',
                value: `${mixPct(mix.yellow)}%`,
                caption: `${mix.yellow} of ${mix.total} reps`,
                icon: Users,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                valueClassName: 'text-[color:var(--a)]',
                onClick: () => openBand('yellow'),
                selected: kpi.kind === 'yellow',
              },
              {
                title: 'At risk',
                value: `${mixPct(mix.red)}%`,
                caption: `${mix.red} of ${mix.total} reps`,
                icon: AlertTriangle,
                iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
                valueClassName: mix.red > 0 ? 'text-[color:var(--r)]' : undefined,
                onClick: () => openBand('red'),
                selected: kpi.kind === 'red',
              },
            ]}
          />
        }
        tabs={
          <PageSectionTabBar
            tabs={SECTION_TABS}
            active={section}
            onChange={handleSectionChange}
            ariaLabel="People and readiness sections"
            className="overflow-x-auto"
          />
        }
      >
        {section === 'distribution' ? <RepReadinessDistributionTab model={model} /> : null}
        {section === 'bench' ? <BenchStrengthTab model={model} /> : null}
        {section === 'ramp' ? <NewHireRampTrackerTab model={model} /> : null}
        {section === 'turnover' ? <TurnoverRiskTab model={model} /> : null}
        {section === 'confidence' ? <ConfidenceCompetenceGapTab model={model} /> : null}
        {section === 'performance' ? <PerformanceTrendsTab model={model} /> : null}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        title={
          kpi.kind === 'green'
            ? 'Ready to take traffic'
            : kpi.kind === 'yellow'
              ? 'Watch this week'
              : 'At-risk: coach now'
        }
        subtitle={`${model.groupName} · LMS readiness bands`}
        why={
          kpi.kind === 'green'
            ? 'These reps are green-band on Hatch: quiz and module progress are strong enough to cover the floor. Use them where Watch or At-risk stores are thin.'
            : kpi.kind === 'yellow'
              ? 'Yellow-band reps are enrolled but not floor-ready. A manager should pick a pinpointer this week before they slip into red.'
              : 'Red-band reps are failing quizzes or stalling on modules. They should not take unassisted traffic until a coaching plan is assigned.'
        }
        stats={[
          { label: 'Reps', value: String(bandReps.length), hint: `${mixPct(bandReps.length)}% of ${mix.total}` },
          { label: 'Stores', value: String(storesTouched) },
          {
            label: kpi.kind === 'red' ? 'Weak objections' : 'With quiz',
            value: String(
              kpi.kind === 'red'
                ? bandReps.filter((r) => r.weakObjectionCategories.length > 0).length
                : bandReps.filter((r) => r.quizScore != null).length,
            ),
          },
        ]}
        groups={storeGroups}
        empty={
          kpi.kind === 'green'
            ? 'No green-band reps yet. Ramp and quiz scores will land here once Hatch has enough attempts.'
            : kpi.kind === 'yellow'
              ? 'No yellow-band reps. The mix is either ready or already at risk.'
              : 'No red-band reps. Keep Watch from sliding here with weekly coaching.'
        }
        footer={
          kpi.kind === 'green'
            ? 'Next: check Bench Strength for stores that still have coverage gaps.'
            : kpi.kind === 'yellow'
              ? 'Next: open Coaching & Actions and assign the Watch pinpointer to a manager.'
              : 'Next: assign coaching from Flagged Reps. Do not wait on another quiz cycle.'
        }
      />
    </div>
  );
}
