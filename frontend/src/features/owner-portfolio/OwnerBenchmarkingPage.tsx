'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, TrendingUp } from 'lucide-react';
import { fetchOwnerDashboard, ownerReportUrl } from '@/features/owner-portfolio/api';
import { getAuthToken } from '@/lib/api/authFetch';
import { buildBenchmarkingModel } from '@/features/owner-portfolio/benchmarking/model';
import { StoreVsStoreTab } from '@/features/owner-portfolio/benchmarking/StoreVsStoreTab';
import { PeerBenchmarkTab } from '@/features/owner-portfolio/benchmarking/PeerBenchmarkTab';
import { BestPracticePlaybooksTab } from '@/features/owner-portfolio/benchmarking/BestPracticePlaybooksTab';
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { cn } from '@/lib/utils';

const SECTION_TABS = [
  { id: 'stores' as const, label: 'Store vs Store' },
  { id: 'peers' as const, label: 'Peer Benchmark' },
  { id: 'playbooks' as const, label: 'Best Practice Playbooks' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function parseSection(raw: string | null): SectionId {
  if (raw && SECTION_TABS.some((t) => t.id === raw)) return raw as SectionId;
  return 'stores';
}

export function OwnerBenchmarkingPage() {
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
    return buildBenchmarkingModel(dash.data, dash.data.fingerprints);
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

  async function downloadReport() {
    const token = await getAuthToken();
    const res = await fetch(ownerReportUrl(), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'owner-board-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  if (dash.isLoading && !dash.data) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <RouteMorphLoading label="Loading benchmarking" variant="embedded" />
      </div>
    );
  }

  if (dash.isError) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">
            Could not load Benchmarking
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
            <TrendingUp className="size-7 text-[color:var(--blue)]" aria-hidden />
            Benchmarking
          </h1>
          <p className="mt-1 max-w-2xl text-[13px] text-[color:var(--t2)]">
            Answer “am I falling behind” for {model.groupName} — internally across rooftops, against
            anonymized peers, and with playbooks that clone what winning stores already do.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void downloadReport()}
          className={cn(SETTINGS_PRIMARY_BUTTON, 'mt-1 flex shrink-0 items-center gap-2')}
        >
          <Download className="size-4" aria-hidden />
          Export CSV
        </button>
      </header>

      <div className="mt-5 border-b border-[color:var(--line2)]">
        <PageSectionTabBar
          tabs={SECTION_TABS}
          active={section}
          onChange={handleSectionChange}
          ariaLabel="Benchmarking sections"
          className="overflow-x-auto"
        />
      </div>

      <div className="mt-5 space-y-5 sm:space-y-6">
        {section === 'stores' ? <StoreVsStoreTab model={model} /> : null}
        {section === 'peers' ? <PeerBenchmarkTab model={model} /> : null}
        {section === 'playbooks' ? <BestPracticePlaybooksTab model={model} /> : null}
      </div>
    </div>
  );
}
