'use client';

import { useMemo, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, BookOpen, Percent, TrendingDown } from 'lucide-react';
import {
  Bar,
  Cell,
  LabelList,
} from 'recharts';
import {
  A_EYEBROW,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  AdminBlock,
  AdminChartCard,
  AdminHBarChart,
  AdminMetricRow,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { ModulePerformanceTable } from '@/components/ui/server-management-table';
import { modulePerformanceRowsFromHeatmap } from '@/components/workspace/workspaceModuleRows';
import {
  fetchModuleAttemptsToPass,
  fetchModuleTimeSpent,
  type HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';
import { aggregateModuleThroughput } from '@/features/hatch-admin/components/overview/hatchOverviewDerived';
import { ALL_TEAMS_ID, useAdminAnalyticsStore } from '@/store/adminAnalyticsStore';

type Health = 'on_track' | 'at_risk' | 'behind';

const HEALTH_FILL: Record<Health, string> = {
  on_track: 'var(--g)',
  at_risk: 'var(--a)',
  behind: 'var(--r)',
};

const MAX_CHART_ROWS = 8;
const AXIS_LABEL_WIDTH = 150;

function toChartHealth(
  moduleId: string,
  heatmap: HatchTeamHeatmapCell[],
  derived: string,
): Health {
  const override = heatmap.find(
    (c) => c.module_id === moduleId && c.workspace_health_status,
  )?.workspace_health_status;
  if (override === 'on_track' || override === 'at_risk' || override === 'behind') return override;
  if (derived === 'on_track' || derived === 'completed') return 'on_track';
  if (derived === 'needs_coaching' || derived === 'in_progress') return 'at_risk';
  return 'behind';
}

function truncate(title: string, max: number): string {
  return title.length > max ? `${title.slice(0, max - 1)}…` : title;
}

function overflowNote(shown: number, hidden: number): ReactNode {
  if (hidden <= 0) return null;
  return (
    <p className="text-[12px] text-[color:var(--t3)]">
      Showing {shown} of {shown + hidden} — full list in Every lesson below.
    </p>
  );
}

function heatmapForFunnel(heatmap: HatchTeamHeatmapCell[]): HatchTeamHeatmapCell[] {
  const byCourse = new Map<string, HatchTeamHeatmapCell[]>();
  for (const cell of heatmap) {
    const id = cell.course_id || '_';
    const arr = byCourse.get(id) ?? [];
    arr.push(cell);
    byCourse.set(id, arr);
  }
  if (byCourse.size <= 1) return heatmap;
  let best: HatchTeamHeatmapCell[] = heatmap;
  let n = 0;
  for (const arr of byCourse.values()) {
    if (arr.length > n) {
      n = arr.length;
      best = arr;
    }
  }
  return best;
}

function buildPathFunnel(heatmap: HatchTeamHeatmapCell[]) {
  const scoped = heatmapForFunnel(heatmap);
  const byModule = new Map<
    string,
    { title: string; order: number; assigned: number; started: number; passed: number }
  >();
  for (const cell of scoped) {
    const id = cell.module_id;
    if (!id) continue;
    const cur = byModule.get(id) ?? {
      title: cell.module_title || 'Module',
      order: typeof cell.order_index === 'number' ? cell.order_index : byModule.size,
      assigned: 0,
      started: 0,
      passed: 0,
    };
    cur.assigned += 1;
    const st = (cell.status || '').toLowerCase();
    if (st === 'passed' || st === 'in_progress') cur.started += 1;
    if (st === 'passed') cur.passed += 1;
    byModule.set(id, cur);
  }
  const steps = [...byModule.values()]
    .map((v) => ({
      title: v.title,
      order: v.order,
      startedPct: v.assigned ? Math.round((v.started / v.assigned) * 100) : 0,
      passedPct: v.assigned ? Math.round((v.passed / v.assigned) * 100) : 0,
    }))
    .sort((a, b) => a.order - b.order);
  let biggest: { title: string; drop: number } | null = null;
  for (let i = 1; i < steps.length; i++) {
    const drop = steps[i - 1]!.startedPct - steps[i]!.startedPct;
    if (drop > 0 && (biggest == null || drop > biggest.drop)) {
      biggest = { title: steps[i]!.title, drop };
    }
  }
  const courseTitle = scoped.find((c) => c.course_title)?.course_title ?? null;
  return { steps, biggest, courseTitle };
}

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

export function CoursesAnalyticsSection({
  heatmap,
  courseTitle,
}: {
  heatmap: HatchTeamHeatmapCell[];
  courseTitle?: string;
}) {
  const selectedTeamId = useAdminAnalyticsStore((s) => s.selectedTeamId);
  const courseId = selectedTeamId === ALL_TEAMS_ID ? undefined : selectedTeamId;

  const scopedHeatmap = useMemo(() => {
    if (!courseId) return heatmap;
    if (!heatmap.some((c) => c.course_id)) return heatmap;
    return heatmap.filter((c) => c.course_id === courseId);
  }, [heatmap, courseId]);

  const timeQuery = useQuery({
    queryKey: ['admin-analytics-module-time', courseId ?? 'all'],
    queryFn: async () => {
      const res = await fetchModuleTimeSpent(courseId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load time spent');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
  });

  const attemptsQuery = useQuery({
    queryKey: ['admin-analytics-attempts-to-pass', courseId ?? 'all'],
    queryFn: async () => {
      const res = await fetchModuleAttemptsToPass(courseId);
      if (res.error || !res.data) throw new Error(res.error ?? 'Failed to load attempts');
      return res.data;
    },
    staleTime: 90_000,
    placeholderData: keepPreviousData,
  });

  const rows = useMemo(() => {
    const all = aggregateModuleThroughput(scopedHeatmap, { limit: Number.POSITIVE_INFINITY });
    return all.map((r) => ({
      ...r,
      health: toChartHealth(r.moduleId, scopedHeatmap, r.status),
    }));
  }, [scopedHeatmap]);

  const tableRows = useMemo(
    () => modulePerformanceRowsFromHeatmap(scopedHeatmap, courseTitle || 'Program'),
    [scopedHeatmap, courseTitle],
  );

  const rates = rows.map((r) => r.passRate).filter((n): n is number => n != null);
  const avgPass = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;
  const reviewCount = rows.filter((r) => r.health === 'at_risk' || r.health === 'behind').length;

  const path = useMemo(() => buildPathFunnel(scopedHeatmap), [scopedHeatmap]);
  const funnelChart = useMemo(
    () =>
      path.steps.slice(0, MAX_CHART_ROWS).map((s) => ({
        name: truncate(s.title, 26),
        full: s.title,
        startedPct: s.startedPct,
        passedPct: s.passedPct,
      })),
    [path.steps],
  );
  const hiddenFunnelCount = Math.max(0, path.steps.length - funnelChart.length);

  const passChart = useMemo(
    () =>
      rows
        .filter((r) => r.passRate != null)
        .sort((a, b) => (a.passRate ?? 0) - (b.passRate ?? 0))
        .slice(0, MAX_CHART_ROWS)
        .map((r) => ({
          name: truncate(r.title, 26),
          full: r.title,
          passRate: r.passRate ?? 0,
          health: r.health,
        })),
    [rows],
  );
  const hiddenPassCount = Math.max(0, rows.filter((r) => r.passRate != null).length - passChart.length);

  const attemptsChart = useMemo(() => {
    const mods = attemptsQuery.data?.modules ?? [];
    return mods.slice(0, MAX_CHART_ROWS).map((m) => ({
      name: truncate(m.module_title, 26),
      full: m.module_title,
      attempts: m.avg_attempts,
    }));
  }, [attemptsQuery.data]);
  const hiddenAttemptsCount = Math.max(
    0,
    (attemptsQuery.data?.modules.length ?? 0) - attemptsChart.length,
  );

  const timeChart = useMemo(() => {
    const mods = timeQuery.data?.modules ?? [];
    return mods.slice(0, MAX_CHART_ROWS).map((m) => ({
      name: truncate(m.module_title, 26),
      full: m.module_title,
      minutes: Math.round(m.avg_seconds / 60),
      longer: m.longer_than_usual,
    }));
  }, [timeQuery.data]);
  const hiddenTimeCount = Math.max(0, (timeQuery.data?.modules.length ?? 0) - timeChart.length);

  const stallCaption = path.biggest
    ? `${truncate(path.biggest.title, 28)} (−${path.biggest.drop}%)`
    : 'No stall yet';

  return (
    <div className="space-y-8">
      <AdminMetricRow
        metrics={[
          {
            title: 'Lessons',
            value: String(rows.length),
            caption: path.courseTitle || courseTitle || 'In this program',
            icon: BookOpen,
          },
          {
            title: 'Avg pass rate',
            value: avgPass == null ? '—' : `${avgPass}%`,
            caption: rates.length ? 'Modules with a scored attempt' : 'No scored attempts yet',
            icon: Percent,
          },
          {
            title: 'Biggest stall',
            value: path.biggest ? `−${path.biggest.drop}%` : '—',
            caption: stallCaption,
            icon: TrendingDown,
          },
          {
            title: 'Need a rewrite',
            value: String(reviewCount),
            caption: 'At risk or behind — open the table',
            icon: AlertTriangle,
          },
        ]}
      />

      <section className="space-y-3">
        <p className={A_EYEBROW}>The path</p>
        <AdminChartCard
          title="Who reaches each lesson"
          subtitle={
            path.biggest
              ? `Biggest drop-off: ${path.biggest.title}, −${path.biggest.drop}% started vs the lesson before.`
              : path.courseTitle
                ? `Share of assigned reps who start vs pass — ${path.courseTitle}, training order.`
                : 'Share of assigned reps who start vs pass, in training order.'
          }
          legend={[
            { label: 'Started', color: 'var(--blue)' },
            { label: 'Passed', color: 'var(--g)' },
          ]}
          height="lg"
          footer={overflowNote(funnelChart.length, hiddenFunnelCount)}
        >
          {funnelChart.length === 0 ? (
            <EmptyPanel
              title="No path yet"
              hint="Assign a course and enroll reps — the funnel fills as they start lessons."
              minHeight={0}
            />
          ) : (
            <AdminHBarChart data={funnelChart} xDomain={[0, 100]} yWidth={AXIS_LABEL_WIDTH} tooltipSuffix="%">
              <Bar
                dataKey="startedPct"
                name="Started"
                fill="var(--blue)"
                maxBarSize={11}
                radius={[0, 7, 7, 0]}
              />
              <Bar
                dataKey="passedPct"
                name="Passed"
                fill="var(--g)"
                maxBarSize={11}
                radius={[0, 7, 7, 0]}
              />
            </AdminHBarChart>
          )}
        </AdminChartCard>
      </section>

      <section className="space-y-3">
        <p className={A_EYEBROW}>Lesson quality</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AdminChartCard
            title="Lowest pass rates"
            subtitle="Weakest lessons first — these are the ones to rewrite or coach."
            legend={[
              { label: 'On track', color: 'var(--g)' },
              { label: 'At risk', color: 'var(--a)' },
              { label: 'Behind', color: 'var(--r)' },
            ]}
            footer={overflowNote(passChart.length, hiddenPassCount)}
          >
            {passChart.length === 0 ? (
              <EmptyPanel
                title="No pass rates yet"
                hint="Rates appear once someone finishes a scored lesson."
                minHeight={0}
              />
            ) : (
              <AdminHBarChart
                data={passChart}
                xDomain={[0, 100]}
                yWidth={AXIS_LABEL_WIDTH}
                tooltipValueLabel="Pass rate"
                tooltipSuffix="%"
              >
                <Bar
                  dataKey="passRate"
                  maxBarSize={16}
                  radius={[0, 8, 8, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  {passChart.map((d) => (
                    <Cell key={d.full} fill={HEALTH_FILL[d.health]} />
                  ))}
                  <LabelList
                    dataKey="passRate"
                    position="right"
                    offset={8}
                    style={VALUE_LABEL}
                    formatter={(v: number) => `${v}%`}
                  />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>

          <AdminChartCard
            title="Tries before a pass"
            subtitle="High grind = the lesson is too hard, unclear, or the quiz is misaligned."
            footer={overflowNote(attemptsChart.length, hiddenAttemptsCount)}
          >
            {attemptsChart.length === 0 ? (
              <EmptyPanel
                title="No first-pass data yet"
                hint="Shows after a rep passes a quiz or call in a lesson."
                minHeight={0}
              />
            ) : (
              <AdminHBarChart
                data={attemptsChart}
                yWidth={AXIS_LABEL_WIDTH}
                xAllowDecimals={false}
                tooltipValueLabel="Avg attempts"
              >
                <Bar
                  dataKey="attempts"
                  fill="var(--a)"
                  maxBarSize={16}
                  radius={[0, 8, 8, 0]}
                  background={ADMIN_BAR_TRACK}
                >
                  <LabelList dataKey="attempts" position="right" offset={8} style={VALUE_LABEL} />
                </Bar>
              </AdminHBarChart>
            )}
          </AdminChartCard>
        </div>
      </section>

      <section className="space-y-3">
        <p className={A_EYEBROW}>Friction</p>
        <AdminChartCard
          title="Time in lesson"
          subtitle="Amber is more than 1.5× the org average — stuck, not necessarily failing."
          legend={[
            { label: 'Typical', color: 'var(--blue)' },
            { label: 'Longer than usual', color: 'var(--a)' },
          ]}
          footer={overflowNote(timeChart.length, hiddenTimeCount)}
        >
          {timeChart.length === 0 ? (
            <EmptyPanel
              title="No time logged yet"
              hint="Averages appear after reps spend time in a lesson."
              minHeight={0}
            />
          ) : (
            <AdminHBarChart
              data={timeChart}
              yWidth={AXIS_LABEL_WIDTH}
              xAllowDecimals={false}
              tooltipValueLabel="Avg time"
              tooltipSuffix=" min"
            >
              <Bar dataKey="minutes" maxBarSize={16} radius={[0, 8, 8, 0]} background={ADMIN_BAR_TRACK}>
                {timeChart.map((d) => (
                  <Cell key={d.full} fill={d.longer ? 'var(--a)' : 'var(--blue)'} />
                ))}
                <LabelList
                  dataKey="minutes"
                  position="right"
                  offset={8}
                  style={VALUE_LABEL}
                  formatter={(v: number) => `${v}m`}
                />
              </Bar>
            </AdminHBarChart>
          )}
        </AdminChartCard>
      </section>

      <AdminBlock
        title="Every lesson"
        subtitle="Click a row for scores, attempts, and a health override. Filter by course when more than one program is assigned."
      >
        {tableRows.length > 0 ? (
          <ModulePerformanceTable bare modules={tableRows} rangeDays={30} />
        ) : (
          <EmptyPanel
            title="No lessons to review"
            hint="Publish a course and enroll reps — this table is the drill-down for everything above."
          />
        )}
      </AdminBlock>
    </div>
  );
}
