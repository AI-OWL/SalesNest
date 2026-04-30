'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { ArrowSquareOut } from '@phosphor-icons/react';
import {
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  HATCH_COMMAND_CHART_WELL_CLASS,
  HATCH_COMMAND_LIGHT_PANEL_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { buildRepFocusArea } from '@/features/hatch-admin/lib/commandCenterBuilder';
import type { SkillRadarRepSeries, TeamFocusArea } from '@/features/hatch-admin/types/commandCenterTypes';
import { SKILL_RADAR_DIMENSIONS } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';

const RADAR_STROKES = [
  'hsl(var(--primary))',
  'hsl(var(--success))',
  'hsl(var(--chart-3))',
  'hsl(var(--warning))',
  'hsl(var(--accent))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
] as const;

/** Max teammates on the rim before labels crowd (order follows API). */
const MAX_REP_SPOKES = 10;

export type TeamSkillRadarProps = {
  skill_radar_reps: SkillRadarRepSeries[];
  team_focus_area: TeamFocusArea;
  /** When radar has no rows, show invite CTA inside the chart well (enterprise layout). */
  inviteEmptyState?: boolean;
  /** Reduce outer panel border/shadow so it blends with the canvas. */
  flushSurface?: boolean;
};

/** Legacy: one row per skill; columns r{i} = that rep’s score on the spoke. */
function radarRowsDimensionsAsAxes(reps: SkillRadarRepSeries[]) {
  return SKILL_RADAR_DIMENSIONS.map((dim) => {
    const row: Record<string, string | number> = { subject: dim };
    reps.forEach((rep, i) => {
      row[`r${i}`] = rep.dimensions[dim];
    });
    return row;
  });
}

/** Member spokes: one row per rep; columns dim{i} = score on that voice dimension. */
function radarRowsRepsAsAxes(reps: SkillRadarRepSeries[]) {
  return reps.map((rep) => {
    const row: Record<string, string | number> = {
      subject: rep.name.length > 14 ? `${rep.name.slice(0, 12)}…` : rep.name,
      repKey: rep.name,
    };
    SKILL_RADAR_DIMENSIONS.forEach((dim, i) => {
      row[`dim${i}`] = rep.dimensions[dim];
    });
    return row;
  });
}

function overallAvg(reps: SkillRadarRepSeries[]) {
  if (!reps.length) return 0;
  let t = 0;
  let n = 0;
  for (const r of reps) {
    for (const d of SKILL_RADAR_DIMENSIONS) {
      t += r.dimensions[d];
      n += 1;
    }
  }
  return n ? Math.round(t / n) : 0;
}

function tickDim(v: string) {
  if (v.length <= 14) return v;
  return `${v.slice(0, 12)}…`;
}

type LegendPayloadEntry = { value: string; color: string; dataKey?: string | number };

function RepLegend({
  payload,
  activeName,
  onHoverRep,
}: {
  payload?: LegendPayloadEntry[];
  activeName: string | null;
  onHoverRep: (name: string | null) => void;
}) {
  if (!payload?.length) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-2 border-t border-border pt-3">
      {payload.map((entry) => (
        <li key={String(entry.value)}>
          <button
            type="button"
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
              activeName === entry.value
                ? 'bg-primary/10 text-foreground ring-1 ring-primary/25'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
            onMouseEnter={() => onHoverRep(String(entry.value))}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: entry.color }} aria-hidden />
            {entry.value}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Legend when spokes = people: one swatch per voice dimension (skill). */
function SkillDimensionLegend({ payload }: { payload?: LegendPayloadEntry[] }) {
  if (!payload?.length) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-x-2.5 gap-y-2 border-t border-border pt-3">
      {payload.map((entry) => (
        <li key={String(entry.value)} className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: entry.color }} aria-hidden />
          <span className="max-w-[120px] truncate">{String(entry.value)}</span>
        </li>
      ))}
    </ul>
  );
}

export function TeamSkillRadar({
  skill_radar_reps,
  team_focus_area,
  inviteEmptyState = false,
  flushSurface = false,
}: TeamSkillRadarProps) {
  const chartReps = useMemo(
    () => skill_radar_reps.slice(0, MAX_REP_SPOKES),
    [skill_radar_reps],
  );
  const showMemberSpokes = chartReps.length >= 2;

  const data = useMemo(
    () => (showMemberSpokes ? radarRowsRepsAsAxes(chartReps) : radarRowsDimensionsAsAxes(skill_radar_reps)),
    [chartReps, skill_radar_reps, showMemberSpokes],
  );

  const teamAvg = overallAvg(skill_radar_reps);
  const [hoverRepName, setHoverRepName] = useState<string | null>(null);
  const onHoverRep = useCallback((name: string | null) => {
    setHoverRepName(name);
  }, []);

  const effectiveHoverRep = showMemberSpokes ? null : hoverRepName;

  const focusArea = useMemo(() => {
    if (!effectiveHoverRep) return team_focus_area;
    const rep = skill_radar_reps.find((r) => r.name === effectiveHoverRep);
    if (!rep) return team_focus_area;
    return buildRepFocusArea(rep);
  }, [effectiveHoverRep, skill_radar_reps, team_focus_area]);

  const focusAvg = useMemo(() => {
    if (!effectiveHoverRep) return teamAvg;
    const rep = skill_radar_reps.find((r) => r.name === effectiveHoverRep);
    if (!rep) return teamAvg;
    return Math.round(
      SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length,
    );
  }, [effectiveHoverRep, skill_radar_reps, teamAvg]);

  const focusTitle = effectiveHoverRep ? `Focus — ${effectiveHoverRep}` : 'Focus — team';
  const focusSubtitle = effectiveHoverRep ? 'Voice profile for this teammate' : 'Cohort average';

  const columnShell = 'flex min-h-0 min-w-0 flex-col xl:h-full';
  const radarEmpty = skill_radar_reps.length === 0;
  const wellShell = cn(
    'mt-3 flex min-h-[260px] flex-1 flex-col sm:min-h-[280px]',
    inviteEmptyState && radarEmpty
      ? flushSurface
        ? 'items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] px-5 py-8'
        : 'items-center justify-center rounded-xl border border-dashed border-white/10 bg-muted/30 px-4 py-8'
      : flushSurface
        ? 'rounded-lg border border-[color:var(--line)] bg-[color:var(--s3)] p-3 sm:p-4'
        : cn(HATCH_COMMAND_CHART_WELL_CLASS),
  );

  const radarBlurb = flushSurface
    ? 'Updates as reps complete scored simulations. Use the legend to compare teammates.'
    : showMemberSpokes
      ? chartReps.length < skill_radar_reps.length
        ? `Each spoke is a teammate (showing first ${chartReps.length}). Colored rings are the eight voice dimensions — compare how skills vary across your roster.`
        : 'Each spoke is a teammate. Colored rings are the eight voice dimensions — see how skills vary across your roster.'
      : 'Each colored outline is one person; spokes are the eight voice dimensions. Hover a name in the legend to see that teammate\'s coaching focus.';

  const surfaceClass = flushSurface
    ? cn(
        'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] p-5 shadow-none ring-0 [background-image:none]',
      )
    : cn(HATCH_COMMAND_LIGHT_PANEL_CLASS, 'p-6');

  return (
    <section
      className={surfaceClass}
      onMouseLeave={() => {
        setHoverRepName(null);
      }}
    >
      <div
        className={cn(
          'grid min-h-0 grid-cols-1 xl:grid-cols-2 xl:grid-rows-1 xl:items-stretch',
          flushSurface ? 'gap-4 xl:min-h-[340px]' : 'gap-6 xl:min-h-[400px]',
        )}
      >
        <div className={columnShell}>
          <p
            className={cn(
              'shrink-0 text-[10px] font-medium uppercase tracking-[0.06em]',
              flushSurface ? 'text-[color:var(--t3)]' : 'font-bold tracking-[0.18em] text-[#4F8EF7]',
            )}
          >
            Command center
          </p>
          <h2
            className={cn(
              'mt-1 shrink-0 font-semibold tracking-tight text-foreground',
              flushSurface ? 'text-[13px]' : 'text-lg',
            )}
          >
            Team skill radar
          </h2>
          <p
            className={cn(
              'mt-1 shrink-0 leading-relaxed text-muted-foreground',
              flushSurface ? 'line-clamp-2 text-[11px] text-[color:var(--t3)]' : 'text-xs',
            )}
          >
            {radarBlurb}
          </p>
          <div className={wellShell}>
            <div className="flex min-h-0 w-full flex-1 flex-col">
              {radarEmpty ? (
                inviteEmptyState ? (
                  <div className="flex max-w-md flex-col items-center justify-center gap-4 text-center">
                    <div>
                      <p
                        className={cn(
                          'font-semibold tracking-tight text-[color:var(--t1)]',
                          flushSurface ? 'text-[13px]' : 'text-[15px] text-foreground',
                        )}
                      >
                        No reps in the analysis yet
                      </p>
                      <p
                        className={cn(
                          'mt-2 leading-snug',
                          flushSurface ? 'text-[11px] text-[color:var(--t3)]' : 'text-[13px] leading-relaxed text-muted-foreground',
                        )}
                      >
                        Invite your team to enroll. Scores and this radar fill in after simulations run.
                      </p>
                    </div>
                    <Link
                      href="/hatch/admin/invite"
                      className="inline-flex items-center gap-2 rounded-lg border-0 bg-[#4F8EF7] px-4 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[#3D7DE0]"
                    >
                      Invite reps
                      <ArrowSquareOut className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                ) : (
                  <p className="flex flex-1 items-center justify-center px-2 py-8 text-center text-sm text-muted-foreground">
                    Radar fills in as learners complete scored practice simulations.
                  </p>
                )
              ) : (
                <div className="h-full min-h-[280px] w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data} margin={{ top: 10, right: 24, bottom: 8, left: 24 }}>
                      <PolarGrid stroke="rgba(148,163,184,0.11)" />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: '#a1a1aa', fontSize: 10 }}
                        tickFormatter={tickDim}
                      />
                      {showMemberSpokes
                        ? SKILL_RADAR_DIMENSIONS.map((dim, i) => (
                            <Radar
                              key={dim}
                              name={dim}
                              dataKey={`dim${i}`}
                              stroke={RADAR_STROKES[i % RADAR_STROKES.length]}
                              fill={RADAR_STROKES[i % RADAR_STROKES.length]}
                              fillOpacity={0.06}
                              strokeWidth={2}
                            />
                          ))
                        : skill_radar_reps.map((rep, i) => (
                            <Radar
                              key={rep.name}
                              name={rep.name}
                              dataKey={`r${i}`}
                              stroke={RADAR_STROKES[i % RADAR_STROKES.length]}
                              fill={RADAR_STROKES[i % RADAR_STROKES.length]}
                              fillOpacity={0.08}
                              strokeWidth={2}
                            />
                          ))}
                      <Tooltip
                        isAnimationActive={false}
                        shared
                        content={({ active, label, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0]?.payload as Record<string, unknown>;

                          if (showMemberSpokes) {
                            const repName = typeof row?.repKey === 'string' ? row.repKey : String(label ?? '');
                            const rows = SKILL_RADAR_DIMENSIONS.map((dim, i) => ({
                              name: dim,
                              value: Number(row[`dim${i}`] ?? 0),
                            })).sort((a, b) => a.value - b.value);
                            return (
                              <div className="max-w-xs rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xl">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{repName}</p>
                                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                                  {rows.map((r) => (
                                    <div key={r.name} className="flex justify-between gap-4 text-[11px]">
                                      <span className="min-w-0 truncate font-medium text-foreground">{r.name}</span>
                                      <span className="shrink-0 tabular-nums text-muted-foreground">{r.value}%</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          }

                          const dim = typeof label === 'string' ? label : String(label ?? '');
                          const rows = payload
                            .filter((p) => p.name && typeof p.value === 'number')
                            .map((p) => ({ name: String(p.name), value: Number(p.value) }))
                            .sort((a, b) => a.value - b.value);
                          return (
                            <div className="max-w-xs rounded-lg border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-xl">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{dim}</p>
                              <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                                {rows.map((r) => (
                                  <div key={r.name} className="flex justify-between gap-4 text-[11px]">
                                    <span className="min-w-0 truncate font-medium text-foreground">{r.name}</span>
                                    <span className="shrink-0 tabular-nums text-muted-foreground">{r.value}%</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Legend
                        verticalAlign="bottom"
                        content={({ payload }) =>
                          showMemberSpokes ? (
                            <SkillDimensionLegend payload={payload as LegendPayloadEntry[]} />
                          ) : (
                            <RepLegend
                              payload={payload as LegendPayloadEntry[]}
                              activeName={hoverRepName}
                              onHoverRep={onHoverRep}
                            />
                          )
                        }
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className={columnShell}>
          <p
            className={cn(
              'shrink-0 text-[10px] font-medium uppercase tracking-[0.06em]',
              flushSurface ? 'text-[color:var(--t3)]' : 'font-bold tracking-[0.18em] text-[#4F8EF7]',
            )}
          >
            Coaching focus
          </p>
          <h3
            className={cn(
              'mt-1 shrink-0 font-semibold tracking-tight text-foreground',
              flushSurface ? 'text-[13px]' : 'text-lg',
            )}
          >
            {focusTitle}
          </h3>
          <p
            className={cn(
              'mt-1 shrink-0 text-muted-foreground',
              flushSurface ? 'text-[11px] text-[color:var(--t3)]' : 'text-sm',
            )}
          >
            {focusSubtitle}: <span className="font-medium text-[color:var(--t1)]">{focusAvg}%</span>
          </p>
          <div className={wellShell}>
            <p
              className={cn(
                'shrink-0 leading-relaxed text-muted-foreground',
                flushSurface ? 'line-clamp-3 text-[11px] text-[color:var(--t3)]' : 'text-sm',
              )}
            >
              {focusArea.description}
            </p>
            <ul className="mt-3 min-h-0 flex-1 space-y-3">
              {focusArea.weakest.map((w) => (
                <li key={w.name}>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[color:var(--t1)]">
                    <span className="truncate">{w.name}</span>
                    <span className="shrink-0 tabular-nums text-[color:var(--t3)]">{w.pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
                    <div
                      className={cn('h-full rounded-full bg-primary', !flushSurface && 'shadow-sm')}
                      style={{ width: `${Math.min(100, w.pct)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            {!flushSurface ? (
              <div className="mt-auto flex shrink-0 justify-end border-t border-border pt-4">
                <span className="rounded-full border border-[rgba(79,142,247,0.18)] bg-[rgba(79,142,247,0.10)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#4F8EF7]">
                  Training modules
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
