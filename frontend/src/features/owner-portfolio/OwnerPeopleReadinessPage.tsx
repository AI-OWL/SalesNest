'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { fetchPeopleReadiness } from '@/features/owner-portfolio/api';
import { mapPeopleReadiness } from '@/features/owner-portfolio/people-readiness/model';
import { RepReadinessDistributionTab } from '@/features/owner-portfolio/people-readiness/RepReadinessDistributionTab';
import { BenchStrengthTab } from '@/features/owner-portfolio/people-readiness/BenchStrengthTab';
import { NewHireRampTrackerTab } from '@/features/owner-portfolio/people-readiness/NewHireRampTrackerTab';
import { TurnoverRiskTab } from '@/features/owner-portfolio/people-readiness/TurnoverRiskTab';
import { ConfidenceCompetenceGapTab } from '@/features/owner-portfolio/people-readiness/ConfidenceCompetenceGapTab';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'distribution' as const, label: 'Rep Readiness' },
  { id: 'bench' as const, label: 'Bench Strength' },
  { id: 'ramp' as const, label: 'New Hire Ramp' },
  { id: 'turnover' as const, label: 'Turnover Risk' },
  { id: 'confidence' as const, label: 'Confidence Gap' },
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

  if (people.isLoading && !people.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading people & readiness" variant="embedded" />
      </div>
    );
  }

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

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Owner · Executive Suite
          </p>
          <h1 className="mt-1 flex items-center gap-2.5 text-[28px] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--t1)]">
            <ShieldCheck className="size-7 text-[color:var(--blue)]" aria-hidden />
            People & Readiness
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] text-[color:var(--t2)]">
            Portfolio readiness from live Hatch enrollments across {model.groupName} — who is
            floor-ready, where coverage is thin, and which reps need intervention before
            performance or attrition risk rises.
          </p>
        </div>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={section}
          onChange={handleSectionChange}
          ariaLabel="People and readiness sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-4">
        {section === 'distribution' ? <RepReadinessDistributionTab model={model} /> : null}
        {section === 'bench' ? <BenchStrengthTab model={model} /> : null}
        {section === 'ramp' ? <NewHireRampTrackerTab model={model} /> : null}
        {section === 'turnover' ? <TurnoverRiskTab model={model} /> : null}
        {section === 'confidence' ? <ConfidenceCompetenceGapTab model={model} /> : null}
      </div>
    </div>
  );
}
