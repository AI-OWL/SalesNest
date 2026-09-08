'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { DollarSign } from 'lucide-react';
import { fetchOwnerDashboard } from '@/features/owner-portfolio/api';
import { buildRevenueFinancialsModel } from '@/features/owner-portfolio/revenue-financials/model';
import { RevenueVsTargetTab } from '@/features/owner-portfolio/revenue-financials/RevenueVsTargetTab';
import { RevenuePerRepTab } from '@/features/owner-portfolio/revenue-financials/RevenuePerRepTab';
import { GrossProfitPerDealTab } from '@/features/owner-portfolio/revenue-financials/GrossProfitPerDealTab';
import { CostToRampTab } from '@/features/owner-portfolio/revenue-financials/CostToRampTab';
import { RevenueAtRiskTab } from '@/features/owner-portfolio/revenue-financials/RevenueAtRiskTab';
import { ReadinessRevenueCorrelationTab } from '@/features/owner-portfolio/revenue-financials/ReadinessRevenueCorrelationTab';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'correlation' as const, label: 'Readiness → Revenue' },
  { id: 'target' as const, label: 'Revenue vs Target' },
  { id: 'per-rep' as const, label: 'Revenue per Rep' },
  { id: 'gross-profit' as const, label: 'Gross Profit' },
  { id: 'cost-ramp' as const, label: 'Cost to Ramp' },
  { id: 'at-risk' as const, label: 'Revenue at Risk' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'correlation';
}

export function OwnerRevenueFinancialsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const section = parseSection(searchParams.get('section'));

  const dash = useQuery({
    queryKey: ['owner-dashboard'],
    queryFn: async () => {
      const res = await fetchOwnerDashboard();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load portfolio');
      return res.data;
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const model = useMemo(() => {
    if (!dash.data) return null;
    return buildRevenueFinancialsModel(dash.data, dash.data.fingerprints);
  }, [dash.data]);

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

  if (dash.isLoading && !dash.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading revenue & financials" variant="embedded" />
      </div>
    );
  }

  if (dash.isError) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Revenue & Financials
          </p>
          <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
            {(dash.error as Error)?.message ?? 'Please try again.'}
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
            <DollarSign className="size-7 text-[color:var(--blue)]" aria-hidden />
            Revenue & Financials
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] text-[color:var(--t2)]">
            Translate training and readiness into money for {model.groupName} — targets, efficiency,
            discounting risk, ramp cost, and the readiness-to-revenue proof that justifies platform
            spend.
          </p>
        </div>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={section}
          onChange={handleSectionChange}
          ariaLabel="Revenue and financials sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6">
        {section === 'correlation' ? <ReadinessRevenueCorrelationTab model={model} /> : null}
        {section === 'target' ? <RevenueVsTargetTab model={model} /> : null}
        {section === 'per-rep' ? <RevenuePerRepTab model={model} /> : null}
        {section === 'gross-profit' ? <GrossProfitPerDealTab model={model} /> : null}
        {section === 'cost-ramp' ? <CostToRampTab model={model} /> : null}
        {section === 'at-risk' ? <RevenueAtRiskTab model={model} /> : null}
      </div>
    </div>
  );
}
