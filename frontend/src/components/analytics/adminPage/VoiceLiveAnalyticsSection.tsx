'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, Clock, Radio, Star, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  A_EYEBROW,
  CHART_AXIS,
  CHART_CURSOR,
  CHART_GRID,
  ChartTooltip,
  EmptyPanel,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminBlock,
  AdminChartCard,
  AdminDetailTable,
  AdminHBarChart,
  AdminMetricRow,
  AdminPill,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { Input } from '@/components/ui/input';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';

const BAND_FILL: Record<string, string> = {
  'Needs coaching': 'var(--r)',
  Solid: 'var(--a)',
  Strong: 'var(--g)',
};

function formatDuration(sec: number | null): string {
  if (sec == null) return '—';
  if (sec < 60) return `${sec}s`;
  return `${Math.round(sec / 60)}m avg`;
}

function scoreTone(score: number | null): AnalyticsTone {
  if (score == null) return 'neutral';
  if (score < 60) return 'red';
  if (score < 80) return 'amber';
  return 'green';
}

function scoreFill(score: number): string {
  if (score < 60) return 'var(--r)';
  if (score < 80) return 'var(--a)';
  return 'var(--g)';
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  // Prefer breaking on a word boundary so a stat value never clips mid-word
  // (e.g. "Objection ha…") — only fall back to a hard cut if there's no
  // space to break on within a reasonable distance.
  if (lastSpace > max * 0.5) return `${cut.slice(0, lastSpace)}…`;
  return `${cut}…`;
}

function repStatus(avg: number | null, weakest: number | null): { label: string; tone: AnalyticsTone } {
  if (avg != null && avg < 60) return { label: 'Needs coaching', tone: 'red' };
  if (weakest != null && weakest < 60) return { label: 'Weak skill', tone: 'amber' };
  if (avg != null && avg < 80) return { label: 'Solid', tone: 'amber' };
  if (avg != null) return { label: 'Strong', tone: 'green' };
  return { label: 'Unscored', tone: 'neutral' };
}

export function VoiceLiveAnalyticsSection({ data }: { data: VoiceLiveAnalyticsPayload }) {
  const [rosterQuery, setRosterQuery] = useState('');
  const days = data.range_days || 30;
  const windowCaption = `Last ${days} days`;
  const completionPct =
    data.practice_sessions > 0
      ? Math.round((data.completed_sessions / data.practice_sessions) * 100)
      : null;
  const unscored = Math.max(0, data.practice_sessions - data.scored_sessions);

  const volume = useMemo(
    () =>
      data.volume_over_time.map((d) => ({
        label: d.date.slice(5),
        sessions: d.sessions,
        avgScore: d.avg_score,
      })),
    [data.volume_over_time],
  );

  const hubFunnel = useMemo(
    () => [
      { name: 'Started', full: 'Practice sessions started', count: data.practice_sessions },
      { name: 'Completed', full: 'Sessions marked completed', count: data.completed_sessions },
      { name: 'Scored', full: 'Sessions with a report card or score', count: data.scored_sessions },
    ],
    [data.practice_sessions, data.completed_sessions, data.scored_sessions],
  );

  const bandChart = useMemo(
    () =>
      (data.score_bands ?? []).map((b) => ({
        name: b.label,
        full: b.label,
        count: b.count,
      })),
    [data.score_bands],
  );
  const bandTotal = bandChart.reduce((n, b) => n + b.count, 0);

  const skillChart = useMemo(
    () =>
      (data.skill_gaps ?? [])
        .filter((g) => g.avg_score != null)
        .slice(0, 8)
        .map((g) => ({
          name: truncate(g.label, 22),
          full: g.label,
          score: g.avg_score as number,
        })),
    [data.skill_gaps],
  );

  const focusChart = useMemo(
    () =>
      (data.focus_themes ?? []).map((t) => ({
        name: truncate(t.label, 28),
        full: t.label,
        count: t.count,
      })),
    [data.focus_themes],
  );

  const lowestReps = useMemo(
    () =>
      data.per_rep
        .filter((r) => r.avg_score != null)
        .slice()
        .sort((a, b) => (a.avg_score ?? 0) - (b.avg_score ?? 0))
        .slice(0, 8)
        .map((r) => ({
          name: truncate(r.full_name?.trim() || 'Rep', 18),
          full: r.full_name?.trim() || 'Rep',
          score: r.avg_score as number,
        })),
    [data.per_rep],
  );

  const roster = useMemo(() => {
    const q = rosterQuery.trim().toLowerCase();
    return data.per_rep.filter((r) => {
      if (!q) return true;
      return (r.full_name || '').toLowerCase().includes(q);
    });
  }, [data.per_rep, rosterQuery]);

  const hasVolume = volume.some((d) => d.sessions > 0);
  const hasScoreTrend = volume.some((d) => d.avgScore != null);

  return (
    <div className="space-y-8">
      <AdminMetricRow
        metrics={[
          {
            title: 'Practice sessions',
            value: data.practice_sessions.toLocaleString(),
            caption:
              completionPct == null
                ? windowCaption
                : `${completionPct}% completed · ${data.abandoned_sessions} abandoned`,
            icon: Radio,
          },
          {
            title: 'Avg session score',
            value: data.avg_session_score == null ? '—' : String(data.avg_session_score),
            caption:
              data.scored_sessions > 0
                ? `${data.scored_sessions} scored · ${unscored} without a score`
                : 'No scored sessions yet',
            icon: Star,
          },
          {
            title: 'Needs coaching',
            value: String(data.needs_coaching_reps ?? 0),
            caption: 'Reps averaging below 60',
            icon: AlertTriangle,
          },
          {
            title: 'Weakest skill',
            value: data.weakest_skill ? truncate(data.weakest_skill, 16) : '—',
            caption:
              data.weakest_skill_score == null
                ? 'From scored practice'
                : `Team avg ${data.weakest_skill_score}`,
            icon: Target,
          },
        ]}
      />

      <section className="space-y-3">
        <p className={A_EYEBROW}>Training hub</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AdminChartCard
            title="Practice volume"
            subtitle="Daily voice and text training sessions."
            legend={[{ label: 'Sessions', color: 'var(--blue)' }]}
            height="lg"
          >
            {!hasVolume ? (
              <EmptyPanel
                title="No practice in this window"
                hint="Sessions show here when reps start training-hub practice."
                minHeight={0}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={volume} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="voicePracticeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis dataKey="label" {...CHART_AXIS} />
                  <YAxis allowDecimals={false} {...CHART_AXIS} />
                  <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                  <Area
                    type="monotone"
                    dataKey="sessions"
                    name="Sessions"
                    stroke="var(--blue)"
                    strokeWidth={2}
                    fill="url(#voicePracticeFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </AdminChartCard>

          <AdminChartCard
            title="Hub throughput"
            subtitle={`Voice ${data.voice_sessions.toLocaleString()} · text ${data.text_sessions.toLocaleString()} · ${formatDuration(data.avg_duration_seconds)}`}
            height="lg"
            footer={
              <p className="flex items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
                <Clock className="h-3.5 w-3.5" aria-hidden />
                Started → completed → scored. Abandoned sessions never reach completed.
              </p>
            }
          >
            {data.practice_sessions === 0 ? (
              <EmptyPanel
                title="No practice yet"
                hint="When reps start voice or text training, this funnel fills."
                minHeight={0}
              />
            ) : (
              <AdminHBarChart
                data={hubFunnel}
                yWidth={92}
                xAllowDecimals={false}
                tooltipValueLabel="Sessions"
              >
                <Bar
                  dataKey="count"
                  name="Sessions"
                  fill="var(--blue)"
                  maxBarSize={14}
                  radius={[0, 7, 7, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  <LabelList dataKey="count" position="right" fill="var(--t2)" fontSize={11} />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>
        </div>
      </section>

      <section className="space-y-3">
        <p className={A_EYEBROW}>Who is lacking, and where</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AdminChartCard
            title="Lowest scoring reps"
            subtitle="Average training-hub score, weakest first."
            height="lg"
          >
            {lowestReps.length === 0 ? (
              <EmptyPanel title="No scored reps" hint="Scores appear after practice is graded." minHeight={0} />
            ) : (
              <AdminHBarChart data={lowestReps} yWidth={120} xDomain={[0, 100]} tooltipSuffix="">
                <Bar
                  dataKey="score"
                  name="Avg score"
                  maxBarSize={14}
                  radius={[0, 7, 7, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  {lowestReps.map((r) => (
                    <Cell key={r.full} fill={scoreFill(r.score)} />
                  ))}
                  <LabelList dataKey="score" position="right" fill="var(--t2)" fontSize={11} />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>

          <AdminChartCard
            title="Skill gaps"
            subtitle="Tonality, pacing, objections, plus report-card radar — lowest first."
            height="lg"
          >
            {skillChart.length === 0 ? (
              <EmptyPanel
                title="No skill scores yet"
                hint="Dimension scores fill from session scores and report cards."
                minHeight={0}
              />
            ) : (
              <AdminHBarChart data={skillChart} yWidth={132} xDomain={[0, 100]} tooltipValueLabel="Avg">
                <Bar
                  dataKey="score"
                  name="Avg"
                  maxBarSize={14}
                  radius={[0, 7, 7, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  {skillChart.map((s) => (
                    <Cell key={s.full} fill={scoreFill(s.score)} />
                  ))}
                  <LabelList dataKey="score" position="right" fill="var(--t2)" fontSize={11} />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>
        </div>

        {focusChart.length > 0 ? (
          <AdminChartCard
            title="Coaching themes"
            subtitle="Focus areas called out most often on report cards."
            height="md"
          >
            <AdminHBarChart data={focusChart} yWidth={168} xAllowDecimals={false} tooltipValueLabel="Sessions">
              <Bar
                dataKey="count"
                name="Mentions"
                fill="var(--a)"
                maxBarSize={12}
                radius={[0, 7, 7, 0]}
                background={ADMIN_BAR_TRACK}
              >
                <LabelList dataKey="count" position="right" fill="var(--t2)" fontSize={11} />
              </Bar>
            </AdminHBarChart>
          </AdminChartCard>
        ) : null}
      </section>

      <section className="space-y-3">
        <p className={A_EYEBROW}>Quality</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AdminChartCard
            title="Score trend"
            subtitle="Daily average of report-card or session scores (0–100)."
            legend={[{ label: 'Avg score', color: 'var(--g)' }]}
            height="lg"
          >
            {!hasScoreTrend ? (
              <EmptyPanel
                title="No scores yet"
                hint="Scores appear after a session gets a report card or overall score."
                minHeight={0}
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={volume} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="voiceScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--g)" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="var(--g)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis dataKey="label" {...CHART_AXIS} />
                  <YAxis domain={[0, 100]} {...CHART_AXIS} />
                  <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                  <Area
                    type="monotone"
                    dataKey="avgScore"
                    name="Avg score"
                    stroke="var(--g)"
                    strokeWidth={2}
                    fill="url(#voiceScoreFill)"
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </AdminChartCard>

          <AdminChartCard
            title="Score bands"
            subtitle="Needs coaching below 60 · solid 60–79 · strong 80+."
            height="lg"
            footer={
              bandTotal > 0 ? (
                <p className="text-[12px] text-[color:var(--t3)]">
                  {bandTotal.toLocaleString()} scored sessions in this window.
                </p>
              ) : null
            }
          >
            {bandTotal === 0 ? (
              <EmptyPanel title="No scored sessions" hint="Bands fill once practice is scored." minHeight={0} />
            ) : (
              <AdminHBarChart
                data={bandChart}
                yWidth={128}
                xAllowDecimals={false}
                tooltipValueLabel="Sessions"
              >
                <Bar
                  dataKey="count"
                  name="Sessions"
                  maxBarSize={16}
                  radius={[0, 7, 7, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  {bandChart.map((b) => (
                    <Cell key={b.name} fill={BAND_FILL[b.name] ?? 'var(--blue)'} />
                  ))}
                  <LabelList dataKey="count" position="right" fill="var(--t2)" fontSize={11} />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>
        </div>
      </section>

      <AdminBlock
        title="Rep performance"
        subtitle="Lowest scores first. Weakest area is that rep’s lowest scored skill in this window."
        action={
          <Input
            type="search"
            value={rosterQuery}
            onChange={(e) => setRosterQuery(e.target.value)}
            placeholder="Find a rep"
            className="h-9 w-full sm:w-[220px] rounded-[10px] border-[color:var(--line2)] bg-[color:var(--s1)]"
            aria-label="Search reps"
          />
        }
      >
        <AdminDetailTable
          columns={['Rep', 'Sessions', 'Avg score', 'Lacking', 'Status']}
          empty="No training-hub sessions in this window."
          rows={roster.map((r) => {
            const st = repStatus(r.avg_score, r.weakest_score);
            return {
              key: r.user_id,
              cells: [
                r.full_name?.trim() || 'Rep',
                <span key="n" className="tabular-nums">
                  {r.session_count}
                  {r.completed_sessions > 0 ? (
                    <span className="text-[color:var(--t3)]"> · {r.completed_sessions} done</span>
                  ) : null}
                </span>,
                r.avg_score == null ? (
                  '—'
                ) : (
                  <AdminPill key="s" tone={scoreTone(r.avg_score)}>
                    {r.avg_score}
                  </AdminPill>
                ),
                r.weakest_skill ? (
                  <span key="w">
                    {truncate(r.weakest_skill, 28)}
                    {r.weakest_score != null ? (
                      <span className="tabular-nums text-[color:var(--t3)]"> · {r.weakest_score}</span>
                    ) : null}
                  </span>
                ) : (
                  '—'
                ),
                <AdminPill key="st" tone={st.tone}>
                  {st.label}
                </AdminPill>,
              ],
            };
          })}
        />
      </AdminBlock>
    </div>
  );
}
