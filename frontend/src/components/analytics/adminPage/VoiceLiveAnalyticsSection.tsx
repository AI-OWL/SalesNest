'use client';

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { EmptyPanel, ViewMotion } from '@/components/analytics/analyticsUi';
import { VoiceAnalyticsHeader, type VoiceView } from '@/components/analytics/adminPage/voiceAnalyticsUi';
import { VoiceAssignedScenariosPanel } from '@/components/analytics/adminPage/VoiceAssignedScenariosPanel';
import { VoiceCoachingFocusCharts } from '@/components/analytics/adminPage/VoiceCoachingFocusCharts';
import { VoicePracticeTrendChart } from '@/components/analytics/adminPage/VoicePracticeTrendChart';
import { VoiceRepDetailDialog } from '@/components/analytics/adminPage/VoiceRepDetailDialog';
import { VoiceRepScoreChart } from '@/components/analytics/adminPage/VoiceRepScoreChart';
import { VoiceScoreDistributionPanel } from '@/components/analytics/adminPage/VoiceScoreDistributionPanel';
import { VoiceSessionFunnelChart } from '@/components/analytics/adminPage/VoiceSessionFunnelChart';
import {
  ADMIN_SPLIT_3_2_GRID,
  ADMIN_EMPTY,
  AdminBlock,
  AdminDetailTable,
  AdminPill,
  AdminSplitCol,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import type { AnalyticsDateRange } from '@/lib/analytics/analyticsDateRange';
import {
  buildRepRows,
  buildVoiceScope,
  findRepPayload,
  scoreTone,
  truncateLabel,
  type VoiceRepRow,
  type VoiceRepScopeId,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { mapVoiceSummaryFromApi } from '@/lib/analytics/mapAdminAnalyticsApi';

export function VoiceLiveAnalyticsSection({
  data,
  dateRange,
}: {
  data: VoiceLiveAnalyticsPayload;
  dateRange: AnalyticsDateRange;
}) {
  const [view, setView] = useState<VoiceView>('overview');
  const [query, setQuery] = useState('');
  const [repScope, setRepScope] = useState<VoiceRepScopeId>('all');
  const [detailRep, setDetailRep] = useState<VoiceRepRow | null>(null);

  const orgSummary = useMemo(
    () => (data.summary ? mapVoiceSummaryFromApi(data.summary) : null),
    [data.summary],
  );
  const reps = useMemo(() => buildRepRows(data), [data]);
  const scoped = useMemo(() => buildVoiceScope(data, repScope), [data, repScope]);

  const q = query.trim().toLowerCase();
  const filteredReps = useMemo(() => {
    if (!q) return reps;
    return reps.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.weakestSkill?.toLowerCase().includes(q) ?? false),
    );
  }, [reps, q]);

  const detailPayload = detailRep ? findRepPayload(data, detailRep.userId) : null;

  if (!orgSummary) return null;

  if (data.practice_sessions === 0 && reps.length === 0) {
    return (
      <ViewMotion>
        <VoiceAnalyticsHeader
          summary={orgSummary}
          dateRange={dateRange}
          view={view}
          onViewChange={setView}
          repCount={0}
          skillCount={0}
          reps={[]}
          repScope="all"
          onRepScopeChange={setRepScope}
        />
        <EmptyPanel
          title="No voice training yet"
          hint="When reps start voice or text practice in the training hub, analytics will appear here."
        />
      </ViewMotion>
    );
  }

  return (
    <ViewMotion>
      <VoiceAnalyticsHeader
        summary={scoped.summary}
        dateRange={dateRange}
        view={view}
        onViewChange={(next) => {
          setView(next);
          setQuery('');
        }}
        repCount={reps.length}
        skillCount={scoped.skills.length}
        reps={reps}
        repScope={repScope}
        onRepScopeChange={setRepScope}
      />

      {view === 'overview' ? (
        <>
          <div className={ADMIN_SPLIT_3_2_GRID}>
            <AdminSplitCol span={3}>
              <VoicePracticeTrendChart series={scoped.volume} scopeLabel={scoped.scopeLabel} />
            </AdminSplitCol>
            <AdminSplitCol span={2}>
              <VoiceSessionFunnelChart
                steps={scoped.funnel}
                abandoned={scoped.summary.abandonedSessions}
                scopeLabel={scoped.scopeLabel}
              />
            </AdminSplitCol>
          </div>
          <VoiceScoreDistributionPanel
            bands={scoped.bands}
            totalScored={scoped.summary.scoredSessions}
            scopeLabel={scoped.scopeLabel}
          />
          <VoiceAssignedScenariosPanel
            data={data}
            scopeLabel={scoped.scopeLabel}
            repScope={repScope}
            onRepClick={(userId) => {
              const rep = reps.find((r) => r.userId === userId);
              if (rep) setDetailRep(rep);
            }}
          />
        </>
      ) : null}

      {view === 'coaching' ? (
        <VoiceCoachingFocusCharts
          skills={scoped.skills}
          perRep={repScope === 'all' ? data.per_rep : data.per_rep.filter((r) => r.user_id === repScope)}
          scopeLabel={scoped.scopeLabel}
          onRepClick={(userId) => {
            const rep = reps.find((r) => r.userId === userId);
            if (rep) setDetailRep(rep);
          }}
        />
      ) : null}

      {view === 'reps' ? (
        <>
          {repScope === 'all' ? <VoiceRepScoreChart reps={reps} /> : null}
          <AdminBlock
            title="Rep roster"
            subtitle={`${filteredReps.length} reps with training activity. Click a row for detailed analysis.`}
            action={
              <div className="relative w-full min-w-0 sm:min-w-[320px] sm:max-w-[400px]">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[color:var(--t2)]"
                  aria-hidden
                />
                <Input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search reps or skills"
                  className="h-9 w-full rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 text-[13px] placeholder:text-[color:var(--t2)]"
                  aria-label="Search reps"
                />
              </div>
            }
          >
            <AdminDetailTable
              columns={[
                'Rep',
                { label: 'Sessions', align: 'right' },
                { label: 'Completed', align: 'right' },
                { label: 'Avg score', align: 'right' },
                'Weakest skill',
                'Status',
              ]}
              scrollable
              empty={
                q
                  ? 'No reps match that search.'
                  : 'No training hub sessions in this window.'
              }
              rows={filteredReps.map((r) => ({
                key: r.userId,
                onClick: () => setDetailRep(r),
                cells: [
                  <span key="n" className="font-medium text-[color:var(--t1)]">
                    {r.name}
                  </span>,
                  <span key="s" className="tabular-nums">
                    {r.sessionCount}
                  </span>,
                  <span key="c" className="tabular-nums text-[color:var(--t2)]">
                    {r.completedSessions}
                  </span>,
                  r.avgScore == null ? (
                    ADMIN_EMPTY
                  ) : (
                    <AdminPill key="sc" tone={scoreTone(r.avgScore)}>
                      {r.avgScore}
                    </AdminPill>
                  ),
                  r.weakestSkill ? (
                    <span key="w">
                      {truncateLabel(r.weakestSkill, 32)}
                      {r.weakestScore != null ? (
                        <span className="tabular-nums text-[color:var(--t2)]"> · {r.weakestScore}</span>
                      ) : null}
                    </span>
                  ) : (
                    ADMIN_EMPTY
                  ),
                  <AdminPill key="st" tone={r.statusTone}>
                    {r.statusLabel}
                  </AdminPill>,
                ],
              }))}
            />
          </AdminBlock>
        </>
      ) : null}

      <VoiceRepDetailDialog rep={detailRep} payload={detailPayload} onClose={() => setDetailRep(null)} />
    </ViewMotion>
  );
}
