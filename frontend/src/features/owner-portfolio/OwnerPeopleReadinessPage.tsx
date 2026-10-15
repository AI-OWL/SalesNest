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
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';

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
  const { activeId } = useOwnerActiveBranch();

  const people = useQuery({
    queryKey: ['owner-people-readiness', activeId ?? 'all'],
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
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">Could not load People & Readiness</p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(people.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return <OwnerPageLoading />;

  const branchName = model.activeBranch?.name ?? null;
  const branchReps = branchName
    ? model.reps.filter((r) => r.store === branchName)
    : [];
  const mix = {
    green: branchReps.filter((r) => r.band === 'green').length,
    yellow: branchReps.filter((r) => r.band === 'yellow').length,
    red: branchReps.filter((r) => r.band === 'red').length,
    total: branchReps.length,
  };
  const mixPct = (n: number) => (mix.total ? Math.round((n / mix.total) * 100) : 0);
  const openBand = (band: 'green' | 'yellow' | 'red') => {
    if (kpi.kind !== band) handleSectionChange('distribution');
    kpi.toggle(band);
  };
  const bandReps = kpi.kind ? branchReps.filter((r) => r.band === kpi.kind) : [];

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="People Readiness"
        subtitle={
          branchName
            ? `Ready, watch, and at risk reps at ${branchName}.`
            : 'Select a branch to see who is ready on that rooftop.'
        }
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
                onClick: () => openBand('green'),
                selected: kpi.kind === 'green',
              },
              {
                title: 'Watch',
                value: `${mixPct(mix.yellow)}%`,
                caption: `${mix.yellow} of ${mix.total} reps`,
                icon: Users,
                iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
                onClick: () => openBand('yellow'),
                selected: kpi.kind === 'yellow',
              },
              {
                title: 'At risk',
                value: `${mixPct(mix.red)}%`,
                caption: `${mix.red} of ${mix.total} reps`,
                icon: AlertTriangle,
                iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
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
        value={
          kpi.kind === 'green'
            ? `${mixPct(mix.green)}%`
            : kpi.kind === 'yellow'
              ? `${mixPct(mix.yellow)}%`
              : kpi.kind === 'red'
                ? `${mixPct(mix.red)}%`
                : undefined
        }
        title={
          kpi.kind === 'green'
            ? 'Ready to take traffic'
            : kpi.kind === 'yellow'
              ? 'Watch this week'
              : 'At risk: coach now'
        }
        subtitle={branchName ? `${branchName} · LMS readiness` : 'LMS readiness'}
        listTitle="Reps in this band"
        why={
          kpi.kind === 'green'
            ? 'Green band: floor ready on Hatch quiz and modules.'
            : kpi.kind === 'yellow'
              ? 'Yellow band: enrolled but not floor ready. Coach this week.'
              : 'Red band: failing or stalled. No solo floor time until coached.'
        }
        stats={[
          { label: 'In band', value: String(bandReps.length), hint: `${mixPct(bandReps.length)}% of ${mix.total}` },
          {
            label: kpi.kind === 'red' ? 'Weak objections' : 'Has quiz score',
            value: String(
              kpi.kind === 'red'
                ? bandReps.filter((r) => r.weakObjectionCategories.length > 0).length
                : bandReps.filter((r) => r.quizScore != null).length,
            ),
          },
          { label: 'Rooftop total', value: String(mix.total) },
        ]}
        items={bandReps.map((r) => ({
          id: r.id,
          title: r.name,
          detail: [
            r.pinpointer,
            r.weakObjectionCategories.slice(0, 2).join(', ') || null,
          ]
            .filter(Boolean)
            .join(' · '),
          trailing: r.quizScore != null ? `Quiz ${r.quizScore}` : 'No quiz yet',
        }))}
        empty={
          kpi.kind === 'green'
            ? 'No green reps yet. Scores appear after Hatch attempts.'
            : kpi.kind === 'yellow'
              ? 'No yellow reps. Everyone is ready or already at risk.'
              : 'No red reps. Keep weekly coaching so watch reps do not slip.'
        }
        footer={
          kpi.kind === 'green'
            ? 'Check Bench Strength if coverage still looks thin.'
            : kpi.kind === 'yellow'
              ? 'Assign a pinpointer on Coaching & Actions this week.'
              : 'Assign coaching from Flagged Reps before the next quiz cycle.'
        }
      />
    </div>
  );
}
