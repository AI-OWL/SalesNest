'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Download, Building2, Gauge, BookOpen } from 'lucide-react';
import { fetchOwnerDashboard, ownerReportUrl } from '@/features/owner-portfolio/api';
import { getAuthToken } from '@/lib/api/authFetch';
import { buildBenchmarkingModel } from '@/features/owner-portfolio/benchmarking/model';
import { StoreVsStoreTab } from '@/features/owner-portfolio/benchmarking/StoreVsStoreTab';
import { PeerBenchmarkTab } from '@/features/owner-portfolio/benchmarking/PeerBenchmarkTab';
import { BestPracticePlaybooksTab } from '@/features/owner-portfolio/benchmarking/BestPracticePlaybooksTab';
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
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { useOwnerActiveBranch } from '@/features/owner-portfolio/branch';
import { OwnerPageLoading } from '@/features/owner-portfolio/OwnerPageLoading';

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
  const kpi = useOwnerKpiDrawer<'rooftops' | 'readiness' | 'playbooks'>();
  const { activeId } = useOwnerActiveBranch();

  const dash = useQuery({
    queryKey: ['owner-dashboard', activeId ?? 'all'],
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

  if (dash.isError) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'p-8 text-center')}>
          <p className="text-sn-base font-semibold text-[color:var(--t1)]">
            Could not load Benchmarking
          </p>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">
            {(dash.error as Error)?.message ?? 'Please try again.'}
          </p>
        </div>
      </div>
    );
  }

  if (!model) return <OwnerPageLoading />;

  const readinessVals = model.leaderboard
    .map((r) => r.readinessAvg)
    .filter((n): n is number => n != null);
  const avgReadiness =
    readinessVals.length > 0
      ? Math.round(readinessVals.reduce((s, n) => s + n, 0) / readinessVals.length)
      : null;

  return (
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <OwnerPageHeader
        eyebrow="Executive Suite"
        title="Benchmarking"
        subtitle={`Compare stores and borrow what top performers do in ${model.groupName}.`}
        action={
          <button
            type="button"
            onClick={() => void downloadReport()}
            className={cn(SETTINGS_PRIMARY_BUTTON, 'flex shrink-0 items-center gap-2')}
          >
            <Download className="size-4" aria-hidden />
            Export CSV
          </button>
        }
      />

      <OwnerPageStack
        kpis={
          <PeopleKpiRow
            metrics={[
              {
                title: 'Rooftops',
                value: String(model.storeCount),
                caption: model.peerCohortKpiCaption,
                icon: Building2,
                iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
                onClick: () => {
                  if (kpi.kind !== 'rooftops') handleSectionChange('stores');
                  kpi.toggle('rooftops');
                },
                selected: kpi.kind === 'rooftops',
              },
              {
                title: 'Avg readiness',
                value: avgReadiness != null ? String(avgReadiness) : '0',
                caption: 'Portfolio LMS average',
                icon: Gauge,
                iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
                onClick: () => {
                  if (kpi.kind !== 'readiness') handleSectionChange('stores');
                  kpi.toggle('readiness');
                },
                selected: kpi.kind === 'readiness',
              },
              {
                title: 'Playbooks',
                value: String(model.playbooks.length),
                caption: 'Suggested practices',
                icon: BookOpen,
                iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
                onClick: () => {
                  if (kpi.kind !== 'playbooks') handleSectionChange('playbooks');
                  kpi.toggle('playbooks');
                },
                selected: kpi.kind === 'playbooks',
              },
            ]}
          />
        }
        tabs={
          <PageSectionTabBar
            tabs={SECTION_TABS}
            active={section}
            onChange={handleSectionChange}
            ariaLabel="Benchmarking sections"
            className="overflow-x-auto"
          />
        }
      >
        {section === 'stores' ? <StoreVsStoreTab model={model} /> : null}
        {section === 'peers' ? <PeerBenchmarkTab model={model} /> : null}
        {section === 'playbooks' ? <BestPracticePlaybooksTab model={model} /> : null}
      </OwnerPageStack>
      <OwnerKpiBreakdownDrawer
        open={kpi.kind != null}
        onClose={kpi.clear}
        value={
          kpi.kind === 'rooftops'
            ? String(model.storeCount)
            : kpi.kind === 'readiness'
              ? avgReadiness != null
                ? String(avgReadiness)
                : '0'
              : kpi.kind === 'playbooks'
                ? String(model.playbooks.length)
                : undefined
        }
        title={
          kpi.kind === 'rooftops'
            ? 'Every rooftop in this group'
            : kpi.kind === 'readiness'
              ? 'Readiness, weakest first'
              : 'Practices you can copy'
        }
        subtitle={model.groupName}
        why={
          kpi.kind === 'rooftops'
            ? 'This is the set that feeds every other owner KPI. Risk is the live dashboard label, not a CRM guess.'
            : kpi.kind === 'readiness'
              ? 'Readiness is LMS completion plus quiz when Hatch has enough attempts. Stores without a score are still gathering data, not “average.”'
              : 'Playbooks are mechanisms that already work at a source store. Adoption and resulting lift stay blank until Hatch measures a push. We never invent those.'
        }
        stats={
          kpi.kind === 'playbooks'
            ? [
                { label: 'Playbooks', value: String(model.playbooks.length) },
                {
                  label: 'Suggested',
                  value: String(model.playbooks.filter((p) => p.status === 'suggested').length),
                },
                {
                  label: 'Measured',
                  value: String(model.playbooks.filter((p) => p.status === 'measured').length),
                },
              ]
            : [
                { label: 'Rooftops', value: String(model.storeCount) },
                { label: 'Avg readiness', value: avgReadiness != null ? String(avgReadiness) : '0' },
                {
                  label: 'Below 40',
                  value: String(
                    model.leaderboard.filter((s) => s.readinessAvg != null && s.readinessAvg < 40)
                      .length,
                  ),
                },
              ]
        }
        items={
          kpi.kind === 'playbooks'
            ? model.playbooks.map((p) => ({
                id: p.id,
                title: p.headline,
                detail: `${p.sourceStore} · ${p.detail}`,
                trailing: p.resultingImprovement ?? p.status,
              }))
            : [...model.leaderboard]
                .sort((a, b) => (a.readinessAvg ?? 101) - (b.readinessAvg ?? 101))
                .map((s) => ({
                  id: s.id,
                  title: s.store,
                  detail: [s.brand, s.risk, s.activeHires ? `${s.activeHires} ramping` : null]
                    .filter(Boolean)
                    .join(' · '),
                  trailing: s.readinessAvg != null ? String(s.readinessAvg) : 'Gathering',
                }))
        }
        empty={
          kpi.kind === 'playbooks'
            ? 'No playbooks yet. They appear when a store’s training setup is strong enough to copy.'
            : 'No rooftops in this group yet.'
        }
        footer={
          kpi.kind === 'playbooks'
            ? 'Next: push a suggested playbook to target stores that share the same objection gap.'
            : 'Next: open Store vs Store and start with the lowest readiness rooftop that still has a score.'
        }
      />
    </div>
  );
}
