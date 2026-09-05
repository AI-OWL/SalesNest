'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { DnaAreaHealthChart } from '@/components/analytics/adminPage/DnaAreaHealthChart';
import { DnaGapDetailDialog } from '@/components/analytics/adminPage/DnaGapDetailDialog';
import { DnaGapPriorityChart } from '@/components/analytics/adminPage/DnaGapPriorityChart';
import { DnaQuickWinsPanel } from '@/components/analytics/adminPage/DnaQuickWinsPanel';
import { DnaReadinessBlockersPanel } from '@/components/analytics/adminPage/DnaReadinessBlockersPanel';
import {
  OnboardingAnalyticsHeader,
  type OnboardingView,
} from '@/components/analytics/adminPage/onboardingAnalyticsUi';
import {
  ADMIN_BAR_TRACK,
  ADMIN_EMPTY,
  ADMIN_SPLIT_3_2_GRID,
  AdminBlock,
  AdminDetailTable,
  AdminHBarChart,
  AdminIndexCell,
  AdminPill,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import type { OnboardingSectionPayload } from '@/features/hatch-admin/api';
import {
  mapDnaAreaFromApi,
  mapDnaGapFromApi,
  mapDnaSummaryFromApi,
} from '@/lib/analytics/mapAdminAnalyticsApi';
import {
  scoreFill,
  truncateMissing,
  type DnaGapRow,
} from '@/lib/analytics/onboardingAnalyticsDerived';
import type { ProfileStrengthGapsWire } from '@/types/companyDna';
import type { OrgTrainingReadiness } from '@/lib/api/orgReadiness';
import { Bar } from 'recharts';

type Props = {
  sectionData: OnboardingSectionPayload;
};

export function OnboardingDnaAnalyticsSection({ sectionData }: Props) {
  const [view, setView] = useState<OnboardingView>('overview');
  const [query, setQuery] = useState('');
  const [detailGap, setDetailGap] = useState<DnaGapRow | null>(null);

  const gaps = (sectionData.gaps ?? null) as ProfileStrengthGapsWire | null;
  const readiness = (sectionData.readiness ?? null) as OrgTrainingReadiness | null;
  const summary = useMemo(() => mapDnaSummaryFromApi(sectionData.summary), [sectionData.summary]);
  const areas = useMemo(
    () => sectionData.areas.map((a) => mapDnaAreaFromApi(a)),
    [sectionData.areas],
  );
  const gapRows = useMemo(
    () => sectionData.gap_rows.map((g) => mapDnaGapFromApi(g)),
    [sectionData.gap_rows],
  );

  const q = query.trim().toLowerCase();
  const filteredGaps = useMemo(() => {
    const withImpact = gapRows.map((g) => ({
      ...g,
      impact: Math.round((g.potential_gain * g.weight_pct) / 100),
    }));
    const filtered = !q
      ? withImpact
      : withImpact.filter(
          (g) =>
            g.label.toLowerCase().includes(q) ||
            g.missing.some((m) => m.toLowerCase().includes(q)),
        );
    return [...filtered].sort((a, b) => b.impact - a.impact || b.potential_gain - a.potential_gain);
  }, [gapRows, q]);

  const remainingGain = summary.remainingGain || 1;

  const dnaDist = sectionData.dna_health_distribution ?? [];
  const peerDist = sectionData.peer_org_dna_distribution ?? [];
  const timing = sectionData.onboarding_timing ?? null;

  const callouts = useMemo(() => {
    const items: { key: string; tone: 'amber' | 'green' | 'red' | 'info'; text: string }[] = [];
    const overall = summary.overallPct;

    if (peerDist.some((b) => b.count > 0) && overall > 0) {
      const peerTotal = peerDist.reduce((s, b) => s + b.count, 0);
      // Band labels typically like "0–20", "20–40", … "80–100"
      const midpoints = peerDist.map((b) => {
        const m = b.label.match(/(\d+)\s*[–-]\s*(\d+)/);
        if (!m) return { label: b.label, count: b.count, mid: 50 };
        return {
          label: b.label,
          count: b.count,
          mid: (Number(m[1]) + Number(m[2])) / 2,
        };
      });
      const weighted =
        peerTotal > 0
          ? midpoints.reduce((s, b) => s + b.mid * b.count, 0) / peerTotal
          : null;
      if (weighted != null) {
        const delta = Math.round(overall - weighted);
        if (delta <= -10) {
          items.push({
            key: 'peer-behind',
            tone: 'amber',
            text: `DNA at ${overall}% sits ~${Math.abs(delta)} pts below the peer midpoint (${Math.round(weighted)}%). Close high-impact gaps first.`,
          });
        } else if (delta >= 10) {
          items.push({
            key: 'peer-ahead',
            tone: 'green',
            text: `DNA at ${overall}% is ~${delta} pts ahead of peer midpoint (${Math.round(weighted)}%). Protect strength while finishing remaining gaps.`,
          });
        } else {
          items.push({
            key: 'peer-mid',
            tone: 'info',
            text: `DNA at ${overall}% is near peer midpoint (${Math.round(weighted)}%). Focus remaining gain on weighted gaps.`,
          });
        }
      }
    }

    if (timing?.median_days != null && timing.current_org_days != null) {
      const days = timing.current_org_days;
      const median = timing.median_days;
      if (timing.current_org_status === 'in_progress' && days > median) {
        items.push({
          key: 'timing-slow',
          tone: 'amber',
          text: `Onboarding day ${days} vs peer median ${median}d — ${days - median}d slower. Unblock DNA gaps and readiness items to finish.`,
        });
      } else if (timing.current_org_status === 'completed' && days > median + 3) {
        items.push({
          key: 'timing-completed-slow',
          tone: 'info',
          text: `Reached workspace-ready in ${days}d (median ${median}d). Document what slowed ramp for the next cohort.`,
        });
      } else if (timing.current_org_status === 'completed' && days <= median) {
        items.push({
          key: 'timing-fast',
          tone: 'green',
          text: `Reached workspace-ready in ${days}d — at or faster than peer median (${median}d).`,
        });
      }
    }

    return items;
  }, [peerDist, summary.overallPct, timing]);

  const hasScores = areas.some((a) => a.score > 0) || Boolean(gaps);

  if (!gaps && !readiness) {
    return (
      <ViewMotion>
        <OnboardingAnalyticsHeader summary={summary} view={view} onViewChange={setView} />
        <EmptyPanel
          title="Company DNA not started"
          hint="Run team onboarding or build Company DNA — health scores, gap priorities, and training readiness unlock here."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <OnboardingAnalyticsHeader
        summary={summary}
        view={view}
        onViewChange={(next) => {
          setView(next);
          setQuery('');
          setDetailGap(null);
        }}
      />

      {view === 'overview' ? (
        <>
          {callouts.length > 0 ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {callouts.map((c) => (
                <div
                  key={c.key}
                  className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 px-3.5 py-2.5"
                >
                  <AdminPill tone={c.tone === 'info' ? 'neutral' : c.tone}>
                    {c.tone === 'green'
                      ? 'Ahead'
                      : c.tone === 'amber'
                        ? 'Watch'
                        : c.tone === 'red'
                          ? 'Risk'
                          : 'Benchmark'}
                  </AdminPill>
                  <p className="mt-1.5 text-[12.5px] leading-snug text-[color:var(--t1)]">{c.text}</p>
                </div>
              ))}
            </div>
          ) : null}
          <div className={ADMIN_SPLIT_3_2_GRID}>
            <AdminSplitCol span={3}>
              <DnaAreaHealthChart areas={areas} hasData={hasScores} />
            </AdminSplitCol>
            <AdminSplitCol span={2}>
              <DnaQuickWinsPanel summary={summary} gaps={gapRows} />
            </AdminSplitCol>
          </div>
          <DnaReadinessBlockersPanel summary={summary} />
          <div className={ADMIN_SPLIT_3_2_GRID}>
            <AdminSplitCol span={3}>
              <AdminBlock
                title="DNA score distribution"
                subtitle={
                  peerDist.some((b) => b.count > 0)
                    ? 'This org’s area scores, plus peer orgs on the platform.'
                    : 'Area scores for this org (0–100).'
                }
              >
                {dnaDist.every((b) => b.count === 0) ? (
                  <EmptyPanel
                    title="No area scores yet"
                    hint="Scores appear once Company DNA health is computed for each area."
                    minHeight={0}
                  />
                ) : (
                  <div className="h-[180px]">
                    <AdminHBarChart
                      data={dnaDist.map((b) => ({ name: b.label, count: b.count }))}
                      yWidth={72}
                      xAllowDecimals={false}
                      tooltipValueLabel="Areas"
                    >
                      <Bar
                        dataKey="count"
                        maxBarSize={14}
                        radius={[0, 6, 6, 0]}
                        fill="var(--blue)"
                        background={ADMIN_BAR_TRACK}
                        isAnimationActive={false}
                      />
                    </AdminHBarChart>
                  </div>
                )}
                {peerDist.some((b) => b.count > 0) ? (
                  <div className="mt-3 h-[160px]">
                    <p className="mb-1.5 text-[11px] font-medium text-[color:var(--t2)]">
                      Peer orgs (overall DNA %)
                    </p>
                    <AdminHBarChart
                      data={peerDist.map((b) => ({ name: b.label, count: b.count }))}
                      yWidth={72}
                      xAllowDecimals={false}
                      tooltipValueLabel="Orgs"
                    >
                      <Bar
                        dataKey="count"
                        maxBarSize={14}
                        radius={[0, 6, 6, 0]}
                        fill="var(--g)"
                        background={ADMIN_BAR_TRACK}
                        isAnimationActive={false}
                      />
                    </AdminHBarChart>
                  </div>
                ) : null}
              </AdminBlock>
            </AdminSplitCol>
            <AdminSplitCol span={2}>
              <AdminBlock
                title="Time to workspace-ready"
                subtitle={
                  timing == null
                    ? 'Timing fills after onboarding starts.'
                    : timing.current_org_status === 'completed'
                      ? `This org: ${timing.current_org_days ?? '—'} days`
                      : timing.current_org_status === 'in_progress'
                        ? `In progress · ${timing.current_org_days ?? 0} days so far`
                        : 'Onboarding not started'
                }
              >
                {!timing ||
                (timing.distribution.every((b) => b.count === 0) &&
                  timing.current_org_days == null) ? (
                  <EmptyPanel
                    title="No timing data yet"
                    hint="Clock starts when org onboarding begins; stops when marked ready."
                    minHeight={0}
                  />
                ) : (
                  <>
                    {timing.median_days != null ? (
                      <p className="mb-2 text-[11px] tabular-nums text-[color:var(--t2)]">
                        Median {timing.median_days}d · {timing.sample_size} completed
                        {timing.scope === 'platform' ? ' orgs' : ' run(s)'}
                      </p>
                    ) : null}
                    <div className="h-[180px]">
                      <AdminHBarChart
                        data={timing.distribution.map((b) => ({
                          name: b.label,
                          count: b.count,
                        }))}
                        yWidth={64}
                        xAllowDecimals={false}
                        tooltipValueLabel="Count"
                      >
                        <Bar
                          dataKey="count"
                          maxBarSize={14}
                          radius={[0, 6, 6, 0]}
                          fill="var(--blue)"
                          background={ADMIN_BAR_TRACK}
                          isAnimationActive={false}
                        />
                      </AdminHBarChart>
                    </div>
                  </>
                )}
              </AdminBlock>
            </AdminSplitCol>
          </div>
        </>
      ) : null}

      {view === 'gaps' ? (
        <>
          <DnaGapPriorityChart gaps={gapRows} />
          <AdminBlock
            title="Gap details"
            subtitle="Ranked by impact (gain × weight). Click a row for the fix list."
          >
            <AdminDetailTable
              density="compact"
              scrollable
              primaryColumn={1}
              toolbar={
                <div className="relative w-full max-w-[320px]">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t3)]"
                    aria-hidden
                  />
                  <Input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search areas or missing fields"
                    className="h-9 rounded-[10px] border-[color:color-mix(in_oklab,var(--t3)_38%,var(--s3))] bg-[color:var(--s1)] pl-9 text-[13px] shadow-none"
                    aria-label="Search gaps"
                  />
                </div>
              }
              footerLabel={`${filteredGaps.length} of ${gapRows.length} gaps · click for detail`}
              columns={[
                { label: '#', className: 'w-10' },
                'Area',
                { label: 'Score', align: 'right' },
                { label: 'Gain', align: 'right' },
                { label: 'Weight', align: 'right' },
                { label: 'Impact', align: 'right' },
                { label: 'Share', align: 'right' },
                'Missing',
              ]}
              empty={
                q
                  ? 'No gaps match that search.'
                  : gapRows.length === 0
                    ? 'All areas meet the DNA threshold — nothing to fix.'
                    : 'No gap items returned.'
              }
              rows={filteredGaps.map((g, index) => ({
                key: g.dimension,
                onClick: () => setDetailGap(g),
                cells: [
                  <AdminIndexCell key="i" value={index + 1} />,
                  <div key="l" className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[color:var(--t1)]">
                      {g.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
                      {g.missing.length > 0
                        ? `${g.missing.length} missing field${g.missing.length === 1 ? '' : 's'}`
                        : 'No missing fields'}
                    </p>
                  </div>,
                  <span
                    key="s"
                    className="text-[13px] font-semibold tabular-nums tracking-[-0.02em]"
                    style={{ color: scoreFill(g.score) }}
                  >
                    {g.score}%
                  </span>,
                  <span key="g" className="tabular-nums text-[13px] font-medium text-[color:var(--t1)]">
                    +{g.potential_gain}%
                  </span>,
                  <span key="w" className="tabular-nums text-[13px] text-[color:var(--t2)]">
                    {g.weight_pct}%
                  </span>,
                  <span key="i" className="tabular-nums text-[13px] font-semibold text-[color:var(--a)]">
                    {g.impact}
                  </span>,
                  <span key="pct" className="tabular-nums text-[13px] text-[color:var(--t2)]">
                    {Math.round((g.potential_gain / remainingGain) * 100)}%
                  </span>,
                  <span key="m" className="line-clamp-1 max-w-[28ch] text-[12.5px] text-[color:var(--t2)]">
                    {g.missing.length > 0 ? truncateMissing(g.missing) : ADMIN_EMPTY}
                  </span>,
                ],
              }))}
            />
          </AdminBlock>
          <DnaGapDetailDialog
            gap={detailGap}
            overallPct={summary.overallPct}
            onClose={() => setDetailGap(null)}
          />
          {summary.coachTips.length > 1 ? (
            <AdminBlock title="Coach tips" subtitle="Highest-leverage next steps from DNA analysis.">
              <ul className="space-y-1.5">
                {summary.coachTips.map((tip) => (
                  <li
                    key={tip}
                    className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/25 px-3 py-2 text-[12.5px] leading-snug text-[color:var(--t1)]"
                  >
                    {tip}
                  </li>
                ))}
              </ul>
            </AdminBlock>
          ) : null}
        </>
      ) : null}
    </ViewMotion>
  );
}
