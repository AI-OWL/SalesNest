'use client';

import { useMemo } from 'react';
import { A_META, EmptyPanel, ProgressBar, ViewMotion } from '@/components/analytics/analyticsUi';
import {
  ADMIN_DENSE_STACK,
  ADMIN_EMPTY,
  ADMIN_TWO_COL_GRID,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  CoverageHeatmap,
  EnablementPortfolioMatrix,
  RampToReadyFunnel,
} from '@/components/analytics/adminPage/DnaExecutiveCharts';
import { OnboardingPageHeader } from '@/components/analytics/adminPage/onboardingAnalyticsUi';
import type {
  DnaFreshnessPayload,
  DnaPerformancePayload,
  DnaQualityPayload,
  OnboardingSectionPayload,
  OnboardingTeamSetupPayload,
} from '@/features/hatch-admin/api';
import { mapDnaSummaryFromApi } from '@/lib/analytics/mapAdminAnalyticsApi';
import { cn } from '@/lib/utils';

type Props = {
  sectionData: OnboardingSectionPayload;
};

const CRM_LABEL: Record<string, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  followupboss: 'Follow Up Boss',
  fub: 'Follow Up Boss',
};

const SURFACE =
  'rounded-[12px] border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))] bg-[color:var(--s3)]';

function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function providerLabel(raw: string, map: Record<string, string>): string {
  const key = raw.trim().toLowerCase().replace(/\s+/g, '_');
  return map[key] ?? raw;
}

function qualityTone(label: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (label === 'Detailed') return 'green';
  if (label === 'Basic') return 'amber';
  if (label === 'Thin') return 'red';
  return 'neutral';
}

function staleTone(status: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (status === 'fresh') return 'green';
  if (status === 'may_be_outdated') return 'amber';
  if (status === 'likely_stale') return 'red';
  return 'neutral';
}

function perfTone(status: string): 'green' | 'amber' | 'red' | 'neutral' {
  if (status === 'working') return 'green';
  if (status === 'training_gap' || status === 'dna_lag' || status === 'mixed') return 'amber';
  if (status === 'priority_gap') return 'red';
  return 'neutral';
}

function InlineMetricBar({
  value,
  tone,
}: {
  value: number;
  tone: 'green' | 'amber' | 'red' | 'neutral' | 'info';
}) {
  return (
    <div className="flex w-full max-w-[7.5rem] items-center gap-1.5">
      <span className="w-7 shrink-0 text-right text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">
        {value}%
      </span>
      <ProgressBar value={value} tone={tone} size="xs" className="min-w-0 flex-1" />
    </div>
  );
}

function freshnessLabel(freshness: DnaFreshnessPayload | null): string | null {
  if (!freshness) return null;
  const first = freshness.areas[0];
  const days = first?.days_since_update ?? null;
  if (days == null) {
    const stamped = formatDate(freshness.overall_updated_at ?? first?.last_updated_at);
    return stamped ? `Updated ${stamped}` : null;
  }
  if (days === 0) return 'Updated today';
  if (days === 1) return 'Updated yesterday';
  return `Updated ${days}d ago`;
}

function FixNextSection({ quality }: { quality: DnaQualityPayload }) {
  return (
    <AdminBlock
      title="Fix next"
      subtitle="Highest-impact gaps to raise training readiness."
    >
      <div className={cn(SURFACE, 'px-4 py-1 sm:px-5')}>
        {quality.fix_next.length === 0 ? (
          <div className="py-4">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">DNA looks solid</p>
            <p className={cn('mt-1 max-w-[48ch]', A_META)}>
              Keep refreshing from CRM sync and field feedback so quality stays current.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-[color:var(--line2)]/60">
            {quality.fix_next.map((item, i) => (
              <li key={`${item.area}-${i}`} className="flex gap-3 py-3.5">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--bt)] text-[11px] font-semibold text-[color:var(--blue)]">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{item.title}</p>
                    <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
                      {item.kind === 'quality' ? 'Quality' : 'Empty'}
                    </span>
                  </div>
                  <p className={cn('mt-1', A_META)}>{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </AdminBlock>
  );
}

function DnaQualitySection({ quality }: { quality: DnaQualityPayload }) {
  return (
    <AdminBlock
      title="DNA quality by area"
      subtitle="Completeness (fields filled) and quality (content depth)."
    >
      <AdminDetailTable
        density="tight"
        columns={[
          { label: 'Area', align: 'left', className: 'min-w-[10rem] w-[40%]' },
          { label: 'Completeness', align: 'left', className: 'min-w-[6.5rem] w-[22%]' },
          { label: 'Quality', align: 'left', className: 'min-w-[6.5rem] w-[22%]' },
          { label: '', align: 'left', className: 'whitespace-nowrap w-[16%]' },
        ]}
        empty="No DNA areas scored yet."
        rows={quality.areas.map((area) => ({
          key: area.key,
          cells: [
            <div key="l" className="min-w-0">
              <p className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">
                {area.label}
              </p>
              {area.detail ? (
                <p className="mt-0.5 text-[11.5px] leading-snug text-[color:var(--t2)]">
                  {area.detail}
                </p>
              ) : null}
            </div>,
            <InlineMetricBar
              key="c"
              value={area.completeness_pct}
              tone={
                area.completeness_pct >= 80
                  ? 'green'
                  : area.completeness_pct >= 50
                    ? 'amber'
                    : 'red'
              }
            />,
            <InlineMetricBar
              key="q"
              value={area.quality_pct}
              tone={qualityTone(area.quality_label)}
            />,
            <AdminPill key="p" tone={qualityTone(area.quality_label)}>
              {area.quality_label}
            </AdminPill>,
          ],
        }))}
      />
    </AdminBlock>
  );
}

function DnaPerformanceSection({ performance }: { performance: DnaPerformancePayload }) {
  return (
    <AdminBlock
      title="DNA vs rep performance"
      subtitle="Where DNA is strong but scores lag — or reps outpace what DNA captures."
    >
      {performance.mismatches.length > 0 ? (
        <ul className="mb-4 space-y-1.5">
          {performance.mismatches.slice(0, 3).map((m) => (
            <li
              key={m}
              className={cn(SURFACE, 'px-3.5 py-2.5 text-[12.5px] leading-snug text-[color:var(--t1)]')}
            >
              {m}
            </li>
          ))}
        </ul>
      ) : null}

      <AdminDetailTable
        density="tight"
        columns={[
          { label: 'Area', align: 'left' },
          { label: 'DNA', align: 'right' },
          { label: 'Team avg', align: 'right' },
          { label: 'Sessions', align: 'right' },
          { label: 'Status', align: 'left' },
        ]}
        empty="No performance rows."
        rows={performance.areas.map((a) => ({
          key: a.key,
          cells: [
            <span key="l" className="text-[12.5px] font-medium text-[color:var(--t1)]">
              {a.label}
            </span>,
            <span key="d" className="tabular-nums text-[12.5px]">
              {a.dna_score}%
            </span>,
            <span key="t" className="tabular-nums text-[12.5px]">
              {a.team_avg_score == null ? ADMIN_EMPTY : Math.round(a.team_avg_score)}
            </span>,
            <span key="n" className="tabular-nums text-[12.5px]">
              {a.session_count}
            </span>,
            <AdminPill key="s" tone={perfTone(a.status)}>
              {a.status_label}
            </AdminPill>,
          ],
        }))}
      />
    </AdminBlock>
  );
}

function SetupChecklistSection({
  setup,
  freshness,
}: {
  setup: OnboardingTeamSetupPayload;
  freshness: DnaFreshnessPayload | null;
}) {
  const crmNames = setup.crm_providers.map((p) => providerLabel(p, CRM_LABEL));
  const courseOk = (setup.course_status || '').toLowerCase() === 'published';
  const first = freshness?.areas[0];
  const updated = formatDate(freshness?.overall_updated_at ?? first?.last_updated_at);
  const crmDate = formatDate(freshness?.crm_enrichment_at);

  const items: { key: string; ok: boolean; title: string; detail: string }[] = [
    {
      key: 'crm',
      ok: setup.connected_crms > 0,
      title: 'CRM connected',
      detail:
        setup.connected_crms > 0
          ? crmNames.join(', ') || `${setup.connected_crms} connected`
          : 'Connect HubSpot or Salesforce to enrich DNA',
    },
    {
      key: 'workspace',
      ok: setup.connected_workspaces > 0,
      title: 'Workspace tools',
      detail:
        setup.connected_workspaces > 0
          ? `${setup.connected_workspaces} connected`
          : 'Optional — Slack, Drive, Gmail for coaching context',
    },
    {
      key: 'invites',
      ok: setup.invites_sent > 0,
      title: 'Team invites',
      detail:
        setup.invites_sent > 0
          ? `${setup.invites_sent} sent · ${setup.invites_accepted} accepted · ${setup.enrolled_count} enrolled`
          : 'Invite reps so they can start training',
    },
    {
      key: 'course',
      ok: courseOk,
      title: 'Course published',
      detail: courseOk
        ? setup.course_title || 'Published and available to reps'
        : setup.course_status === 'draft'
          ? 'Draft ready — publish to go live'
          : 'Generate and publish a course from DNA',
    },
  ];

  return (
    <AdminBlock
      title="Setup checklist"
      subtitle="Gates before reps can train on live DNA."
      className="h-full min-h-0"
      action={
        first ? (
          <AdminPill tone={staleTone(first.stale_status)}>
            {updated ? `DNA ${updated}` : 'Freshness unknown'}
          </AdminPill>
        ) : null
      }
    >
      <div className={cn(SURFACE, 'flex min-h-[280px] flex-1 flex-col px-4 sm:px-5')}>
        <ul className="flex flex-1 flex-col justify-center">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex items-start gap-3 border-b border-[color:var(--line2)]/60 py-3.5 last:border-b-0"
            >
              <span
                className="mt-1.5 size-1.5 shrink-0 rounded-full"
                style={{ background: item.ok ? 'var(--g)' : 'var(--a)' }}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">{item.title}</p>
                  <span
                    className={cn(
                      'text-[11.5px] font-medium',
                      item.ok ? 'text-[color:var(--g)]' : 'text-[color:var(--a)]',
                    )}
                  >
                    {item.ok ? 'Done' : 'Needed'}
                  </span>
                </div>
                <p className={cn('mt-0.5 text-[12px]', A_META)}>{item.detail}</p>
              </div>
            </li>
          ))}
        </ul>
        {crmDate || first?.source ? (
          <p className={cn('border-t border-[color:var(--line2)]/60 py-3', A_META)}>
            Source: {first?.source ?? 'Manual'}
            {crmDate ? ` · last CRM enrichment ${crmDate}` : ''}
          </p>
        ) : null}
      </div>
    </AdminBlock>
  );
}

export function OnboardingDnaAnalyticsSection({ sectionData }: Props) {
  const quality = sectionData.dna_quality ?? null;
  const coverage = sectionData.dna_coverage ?? null;
  const freshness = sectionData.dna_freshness ?? null;
  const performance = sectionData.dna_performance ?? null;
  const teamSetup = sectionData.team_setup ?? null;
  const summary = useMemo(
    () => mapDnaSummaryFromApi(sectionData.summary ?? {}),
    [sectionData.summary],
  );

  const qualityGaps =
    quality?.areas.filter((a) => a.quality_label === 'Thin' || a.quality_label === 'Basic')
      .length ?? summary.gapCount;

  const coverageUseful = useMemo(() => {
    if (!coverage) return false;
    return (
      coverage.highlights.length > 0 ||
      coverage.areas.some((a) => a.dna_items > 0 && (a.courses > 0 || a.scenarios > 0)) ||
      coverage.areas.some((a) => a.dna_items > 0 && a.scenarios === 0 && a.courses === 0)
    );
  }, [coverage]);

  const performanceUseful = useMemo(
    () => Boolean(performance?.areas.some((a) => a.session_count > 0)),
    [performance],
  );

  const hasAnything = Boolean(quality?.areas?.length) || Boolean(sectionData.gaps);

  if (!hasAnything) {
    return (
      <ViewMotion>
        <EmptyPanel
          title="Company DNA not started"
          hint="Build Company DNA to see quality, coverage, and setup readiness for training."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion className={ADMIN_DENSE_STACK}>
      <OnboardingPageHeader
        summary={summary}
        freshnessLabel={freshnessLabel(freshness)}
        enrolled={teamSetup?.enrolled_count ?? 0}
        qualityGaps={qualityGaps}
      />

      {quality ? (
        <FixNextSection quality={quality} />
      ) : (
        <EmptyPanel
          title="DNA quality unavailable"
          hint="Quality scoring needs a Company DNA record."
          minHeight={0}
          className="py-4"
        />
      )}

      {quality ? <DnaQualitySection quality={quality} /> : null}

      {quality ? (
        <div className={cn(ADMIN_TWO_COL_GRID, 'xl:auto-rows-fr')}>
          <div className="flex min-h-0 min-w-0 flex-col [&>*]:h-full [&>*]:min-h-0">
            <EnablementPortfolioMatrix
              quality={quality}
              coverage={coverageUseful ? coverage : null}
              freshness={freshness}
              performance={performance}
            />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col [&>*]:h-full [&>*]:min-h-0">
            {coverageUseful && coverage ? (
              <CoverageHeatmap coverage={coverage} />
            ) : (
              <AdminBlock
                title="Coverage"
                subtitle="Appears once DNA maps into courses or Training Hub scenarios."
                className="h-full"
              >
                <div className={cn(SURFACE, 'flex flex-1 flex-col justify-center px-4 py-5 sm:px-5')}>
                  <EmptyPanel
                    title="No coverage signal yet"
                    hint="Publish a course or create scenarios from DNA to populate this view."
                    minHeight={0}
                  />
                </div>
              </AdminBlock>
            )}
          </div>
        </div>
      ) : null}

      {teamSetup ? (
        <div className={cn(ADMIN_TWO_COL_GRID, 'xl:auto-rows-fr')}>
          <div className="flex min-h-0 min-w-0 flex-col [&>*]:h-full [&>*]:min-h-0">
            <RampToReadyFunnel setup={teamSetup} />
          </div>
          <div className="flex min-h-0 min-w-0 flex-col [&>*]:h-full [&>*]:min-h-0">
            <SetupChecklistSection setup={teamSetup} freshness={freshness} />
          </div>
        </div>
      ) : null}

      {performanceUseful && performance ? (
        <DnaPerformanceSection performance={performance} />
      ) : null}
    </ViewMotion>
  );
}
