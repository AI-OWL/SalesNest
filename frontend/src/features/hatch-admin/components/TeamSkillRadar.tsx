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
    <ul className="flex flex-wrap justify-center gap-x-3 gap-y-2 border-t border-white/[0.07] pt-3">
      {payload.map((entry) => (
        <li key={String(entry.value)}>
          <button
            type="button"
            className={cn(
              'flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors',
              activeName === entry.value
                ? 'bg-nestAccent/20 text-zinc-50 ring-1 ring-nestAccent/30'
                : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100',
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
    <ul className="flex flex-wrap justify-center gap-x-2.5 gap-y-2 border-t border-white/[0.07] pt-3">
      {payload.map((entry) => (
        <li key={String(entry.value)} className="flex items-center gap-1.5 text-[10px] font-semibold text-zinc-400">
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
    'mt-4 flex min-h-[300px] flex-1 flex-col sm:min-h-[320px]',
    inviteEmptyState && radarEmpty
      ? 'items-center justify-center rounded-xl border-0 bg-zinc-900/15 px-4 py-8 dark:bg-black/20'
      : cn(HATCH_COMMAND_CHART_WELL_CLASS),
  );

  const radarBlurb = showMemberSpokes
    ? chartReps.length < skill_radar_reps.length
      ? `Each spoke is a teammate (showing first ${chartReps.length}). Colored rings are the eight voice dimensions — compare how skills vary across your roster.`
      : 'Each spoke is a teammate. Colored rings are the eight voice dimensions — see how skills vary across your roster.'
      : 'Each colored outline is one person; spokes are the eight voice dimensions. Hover a name in the legend to see that teammate\'s coaching focus.';

  return (
    <section
      className={cn(
        HATCH_COMMAND_LIGHT_PANEL_CLASS,
        'p-6',
        flushSurface && 'border-0 shadow-md ring-0 dark:border-0 dark:shadow-sm',
      )}
      onMouseLeave={() => {
        setHoverRepName(null);
      }}
    >
      <div className="grid min-h-0 grid-cols-1 gap-6 xl:min-h-[400px] xl:grid-cols-2 xl:grid-rows-1 xl:items-stretch">
        <div className={columnShell}>
          <h2 className="shrink-0 text-lg font-semibold tracking-tight text-zinc-50">Team skill radar</h2>
          <p className="mt-1 shrink-0 text-xs leading-relaxed text-zinc-500">{radarBlurb}</p>
          <div className={wellShell}>
            <div className="flex min-h-0 w-full flex-1 flex-col">
              {radarEmpty ? (
                inviteEmptyState ? (
                  <div className="flex flex-col items-center justify-center gap-4 text-center">
                    <div className="max-w-md">
                      <p className="text-[15px] font-semibold tracking-tight text-zinc-50">No reps in the analysis yet</p>
                      <p className="mt-2 text-[13px] leading-relaxed text-zinc-400">
                        Invite your team to enroll so session counts, scores, and coaching columns populate here.
                      </p>
                    </div>
                    <Link
                      href="/hatch/admin/invite"
                      className="inline-flex items-center gap-2 rounded-lg bg-nestAccent px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-opacity hover:opacity-90"
                    >
                      Invite reps
                      <ArrowSquareOut className="h-4 w-4" aria-hidden />
                    </Link>
                    <p className="text-xs text-zinc-500">
                      After a few scored simulations, the team radar will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <p className="flex flex-1 items-center justify-center px-2 py-8 text-center text-sm text-zinc-500">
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
                              <div className="max-w-xs rounded-lg border border-white/[0.1] bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 shadow-xl backdrop-blur-sm">
                                <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">{repName}</p>
                                <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                                  {rows.map((r) => (
                                    <div key={r.name} className="flex justify-between gap-4 text-[11px]">
                                      <span className="min-w-0 truncate font-medium text-zinc-100">{r.name}</span>
                                      <span className="shrink-0 tabular-nums text-zinc-400">{r.value}%</span>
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
                            <div className="max-w-xs rounded-lg border border-white/[0.1] bg-zinc-900/95 px-3 py-2 text-xs text-zinc-100 shadow-xl backdrop-blur-sm">
                              <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">{dim}</p>
                              <div className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                                {rows.map((r) => (
                                  <div key={r.name} className="flex justify-between gap-4 text-[11px]">
                                    <span className="min-w-0 truncate font-medium text-zinc-100">{r.name}</span>
                                    <span className="shrink-0 tabular-nums text-zinc-400">{r.value}%</span>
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
          <h3 className="shrink-0 text-lg font-semibold tracking-tight text-zinc-50">{focusTitle}</h3>
          <p className="mt-1 shrink-0 text-sm text-zinc-500">
            {focusSubtitle}: <span className="font-semibold text-zinc-200">{focusAvg}%</span>
          </p>
          <div className={wellShell}>
            <p className="shrink-0 text-sm leading-relaxed text-zinc-300">{focusArea.description}</p>
            <ul className="mt-4 min-h-0 flex-1 space-y-4">
              {focusArea.weakest.map((w) => (
                <li key={w.name}>
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-200">
                    <span>{w.name}</span>
                    <span className="tabular-nums text-zinc-400">{w.pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted/60 dark:bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-nestAccent shadow-[0_0_12px_rgba(45,212,191,0.35)]"
                      style={{ width: `${Math.min(100, w.pct)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-auto flex shrink-0 justify-end border-t border-white/[0.06] pt-4">
              <span className="rounded-full border border-white/[0.08] bg-muted/40 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-nestAccent dark:bg-white/[0.035]">
                Training modules
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
