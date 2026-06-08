'use client';

import Link from 'next/link';
import { WorkspaceOnboardingEmptyActions } from '@/components/workspace/WorkspaceOnboardingEmptyActions';
import {
  workspaceEmptyStateCopy,
  onboardingAssignCtaPhase,
  type WorkspaceOnboardingPhase,
} from '@/lib/workspace/workspaceOnboardingCta';
import { useCallback, useMemo, useState } from 'react';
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

// ─────────────────────────────────────────────────────────────────────────────
// Palettes
// ─────────────────────────────────────────────────────────────────────────────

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

/** Muted blue-family palette — readable on dark without being neon. */
const ANALYTICS_RADAR_STROKES = [
  '#4f8ef7',
  '#7eb3fa',
  '#a5c8fc',
  '#c084fc',
  '#818cf8',
  '#38bdf8',
  '#f472b6',
  '#fb923c',
] as const;

const MAX_REP_SPOKES = 10;

// ─────────────────────────────────────────────────────────────────────────────
// Data helpers
// ─────────────────────────────────────────────────────────────────────────────

function radarRowsDimensionsAsAxes(reps: SkillRadarRepSeries[]) {
  return SKILL_RADAR_DIMENSIONS.map((dim) => {
    const row: Record<string, string | number> = { subject: dim };
    reps.forEach((rep, i) => { row[`r${i}`] = rep.dimensions[dim]; });
    return row;
  });
}

function radarRowsRepsAsAxes(reps: SkillRadarRepSeries[]) {
  return reps.map((rep) => {
    const row: Record<string, string | number> = {
      subject: rep.name.length > 14 ? `${rep.name.slice(0, 12)}…` : rep.name,
      repKey: rep.name,
    };
    SKILL_RADAR_DIMENSIONS.forEach((dim, i) => { row[`dim${i}`] = rep.dimensions[dim]; });
    return row;
  });
}

function overallAvg(reps: SkillRadarRepSeries[]) {
  if (!reps.length) return 0;
  let t = 0, n = 0;
  for (const r of reps) {
    for (const d of SKILL_RADAR_DIMENSIONS) { t += r.dimensions[d]; n++; }
  }
  return n ? Math.round(t / n) : 0;
}

function tickDim(v: string) {
  return v.length <= 14 ? v : `${v.slice(0, 12)}…`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tooltip
// ─────────────────────────────────────────────────────────────────────────────

function scoreColor(v: number): string {
  if (v >= 70) return '#4f8ef7';
  if (v >= 40) return '#f59e0b';
  return '#ef4444';
}

function RadarTooltip({
  active, label, payload, showMemberSpokes,
}: {
  active?: boolean;
  label?: string;
  payload?: { name?: string; value?: number; payload?: Record<string, unknown> }[];
  showMemberSpokes: boolean;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload as Record<string, unknown>;

  if (showMemberSpokes) {
    const repName = typeof row?.repKey === 'string' ? row.repKey : String(label ?? '');
    const rows = SKILL_RADAR_DIMENSIONS
      .map((dim, i) => ({ name: dim, value: Number(row[`dim${i}`] ?? 0) }))
      .sort((a, b) => a.value - b.value);

    return (
      <div
        style={{
          background: 'var(--s2)',
          border: '1px solid var(--line2)',
          borderRadius: 10,
          padding: '10px 14px',
          boxShadow: '0 12px 32px color-mix(in oklab, var(--t1) 14%, transparent)',
          minWidth: 200,
        }}
      >
        <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--t3)', marginBottom: 8 }}>
          {repName}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {rows.map((r) => (
            <div key={r.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <span style={{ fontSize: 11, color: 'var(--t1)', fontWeight: 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {r.name}
              </span>
              <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(r.value), flexShrink: 0, tabularNums: true } as React.CSSProperties}>
                {r.value}%
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const dim = typeof label === 'string' ? label : String(label ?? '');
  const rows = (payload ?? [])
    .filter((p) => p.name && typeof p.value === 'number')
    .map((p) => ({ name: String(p.name), value: Number(p.value) }))
    .sort((a, b) => a.value - b.value);

  return (
    <div
      style={{
        background: 'var(--s2)',
        border: '1px solid var(--line2)',
        borderRadius: 10,
        padding: '10px 14px',
        boxShadow: '0 12px 32px color-mix(in oklab, var(--t1) 14%, transparent)',
        minWidth: 200,
      }}
    >
      <p style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--t3)', marginBottom: 8 }}>
        {dim}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        {rows.map((r) => (
          <div key={r.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <span style={{ fontSize: 11, color: 'var(--t1)', fontWeight: 500 }}>{r.name}</span>
            <span style={{ fontSize: 11, fontWeight: 700, color: scoreColor(r.value), flexShrink: 0 }}>
              {r.value}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Legends
// ─────────────────────────────────────────────────────────────────────────────

type LegendPayloadEntry = { value: string; color: string; dataKey?: string | number };

function RepLegend({
  payload, activeName, onHoverRep,
}: {
  payload?: LegendPayloadEntry[];
  activeName: string | null;
  onHoverRep: (name: string | null) => void;
}) {
  if (!payload?.length) return null;
  return (
    <ul
      style={{
        display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
        gap: '6px 10px', borderTop: '1px solid var(--line2)', paddingTop: 12, marginTop: 4, listStyle: 'none', padding: '12px 0 0',
      }}
    >
      {payload.map((entry) => (
        <li key={String(entry.value)}>
          <button
            type="button"
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '3px 8px', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer',
              border: activeName === entry.value ? '1px solid color-mix(in oklab, var(--blue) 32%, var(--line2))' : '1px solid transparent',
              background: activeName === entry.value ? 'color-mix(in oklab, var(--blue) 10%, transparent)' : 'transparent',
              color: activeName === entry.value ? 'var(--t1)' : 'var(--t2)',
              transition: 'all 0.12s',
            }}
            onMouseEnter={() => onHoverRep(String(entry.value))}
          >
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: entry.color, flexShrink: 0 }} />
            {entry.value}
          </button>
        </li>
      ))}
    </ul>
  );
}

function SkillDimensionLegend({ payload }: { payload?: LegendPayloadEntry[] }) {
  if (!payload?.length) return null;
  return (
    <ul
      style={{
        display: 'flex', flexWrap: 'wrap', justifyContent: 'center',
        gap: '5px 10px', borderTop: '1px solid var(--line2)', paddingTop: 12, marginTop: 4, listStyle: 'none', padding: '12px 0 0',
      }}
    >
      {payload.map((entry) => (
        <li key={String(entry.value)} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 600, color: 'var(--t2)' }}>
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: entry.color, flexShrink: 0 }} />
          <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {String(entry.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Props
// ─────────────────────────────────────────────────────────────────────────────

export type TeamSkillRadarProps = {
  skill_radar_reps: SkillRadarRepSeries[];
  team_focus_area: TeamFocusArea;
  /** @deprecated Use `onboardingEmptyPhase` */
  inviteEmptyState?: boolean;
  onboardingEmptyPhase?: WorkspaceOnboardingPhase;
  onboardingEmptyLoading?: boolean;
  onboardingEmptyVariant?: 'default' | 'repProgress';
  flushSurface?: boolean;
  analyticsVariant?: boolean;
};

// ─────────────────────────────────────────────────────────────────────────────
// Main component
// ─────────────────────────────────────────────────────────────────────────────

export function TeamSkillRadar({
  skill_radar_reps,
  team_focus_area,
  inviteEmptyState = false,
  onboardingEmptyPhase,
  onboardingEmptyLoading = false,
  onboardingEmptyVariant = 'default',
  flushSurface = false,
  analyticsVariant = false,
}: TeamSkillRadarProps) {
  const emptyPhase =
    onboardingEmptyPhase ?? (inviteEmptyState ? ('invite_team' as const) : undefined);
  const emptyCopy =
    !onboardingEmptyLoading && emptyPhase
      ? workspaceEmptyStateCopy(
          onboardingEmptyVariant === 'repProgress'
            ? onboardingAssignCtaPhase(emptyPhase)
            : emptyPhase,
        )
      : null;
  const strokePalette = analyticsVariant ? ANALYTICS_RADAR_STROKES : RADAR_STROKES;

  const chartReps = useMemo(() => skill_radar_reps.slice(0, MAX_REP_SPOKES), [skill_radar_reps]);
  const showMemberSpokes = chartReps.length >= 2;

  const data = useMemo(
    () => showMemberSpokes ? radarRowsRepsAsAxes(chartReps) : radarRowsDimensionsAsAxes(skill_radar_reps),
    [chartReps, skill_radar_reps, showMemberSpokes],
  );

  const teamAvg = overallAvg(skill_radar_reps);
  const [hoverRepName, setHoverRepName] = useState<string | null>(null);
  const onHoverRep = useCallback((name: string | null) => setHoverRepName(name), []);
  const effectiveHoverRep = showMemberSpokes ? null : hoverRepName;

  const focusArea = useMemo(() => {
    if (!effectiveHoverRep) return team_focus_area;
    const rep = skill_radar_reps.find((r) => r.name === effectiveHoverRep);
    return rep ? buildRepFocusArea(rep) : team_focus_area;
  }, [effectiveHoverRep, skill_radar_reps, team_focus_area]);

  const focusAvg = useMemo(() => {
    if (!effectiveHoverRep) return teamAvg;
    const rep = skill_radar_reps.find((r) => r.name === effectiveHoverRep);
    if (!rep) return teamAvg;
    return Math.round(SKILL_RADAR_DIMENSIONS.reduce((s, d) => s + rep.dimensions[d], 0) / SKILL_RADAR_DIMENSIONS.length);
  }, [effectiveHoverRep, skill_radar_reps, teamAvg]);

  const focusTitle = effectiveHoverRep ? `Focus — ${effectiveHoverRep}` : 'Focus — team';
  const focusSubtitle = effectiveHoverRep ? 'Voice profile for this teammate' : 'Cohort average';

  const radarEmpty = skill_radar_reps.length === 0;

  const radarBlurb = flushSurface
    ? 'Updates as reps complete scored simulations. Use the legend to compare teammates.'
    : showMemberSpokes
      ? chartReps.length < skill_radar_reps.length
        ? `Each spoke is a teammate (showing first ${chartReps.length}). Colored rings are the eight voice dimensions.`
        : 'Each spoke is a teammate. Colored rings are the eight voice dimensions — see how skills vary across your roster.'
      : 'Each colored outline is one person; spokes are the eight voice dimensions. Hover a name to see that teammate\'s coaching focus.';

  // ── Surface wrapper ───────────────────────────────────────────────────────
  const surfaceClass = analyticsVariant && flushSurface
    ? 'p-0'
    : flushSurface
      ? 'rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-5'
      : cn(HATCH_COMMAND_LIGHT_PANEL_CLASS, 'p-6');

  // ── Chart well ────────────────────────────────────────────────────────────
  const wellClass =
    analyticsVariant && !radarEmpty
      ? 'flex min-h-[260px] flex-1 flex-col bg-transparent p-0 sm:min-h-[300px]'
      : cn(
          'mt-3 flex min-h-[260px] flex-1 flex-col sm:min-h-[300px]',
          emptyPhase && radarEmpty
            ? 'items-center justify-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s3)] px-5 py-8'
            : 'rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] p-3 sm:p-4',
        );

  const columnShell = 'flex min-h-0 min-w-0 flex-col xl:h-full';

  return (
    <section
      className={surfaceClass}
      onMouseLeave={() => setHoverRepName(null)}
    >
      <div
        className={cn(
          'grid min-h-0 grid-cols-1 xl:grid-rows-1 xl:items-stretch',
          analyticsVariant ? 'xl:min-h-[380px]' : 'xl:grid-cols-2',
          !analyticsVariant && (flushSurface ? 'gap-4 xl:min-h-[340px]' : 'gap-6 xl:min-h-[400px]'),
        )}
      >
        {/* ── LEFT: chart column ──────────────────────────────────────────── */}
        <div className={columnShell}>
          {!analyticsVariant ? (
            <>
              <p className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
                Command center
              </p>
              <h2 className="mt-1 shrink-0 text-[13px] font-semibold tracking-tight text-[color:var(--t1)]">
                Team skill radar
              </h2>
              <p className="mt-1 shrink-0 line-clamp-2 text-[11px] leading-relaxed text-[color:var(--t3)]">
                {radarBlurb}
              </p>
            </>
          ) : null}

          <div className={wellClass}>
            <div className="flex min-h-0 w-full flex-1 flex-col">
              {radarEmpty ? (
                emptyPhase || onboardingEmptyLoading ? (
                  <div className="flex max-w-md flex-col items-center justify-center gap-4 text-center">
                    <div>
                      <p className="text-[13px] font-semibold tracking-tight text-[color:var(--t1)]">
                        {emptyCopy?.title || 'No skill data yet'}
                      </p>
                      <p className="mt-2 text-[11px] leading-snug text-[color:var(--t3)]">
                        {emptyCopy?.description ||
                          'Invite reps and assign courses to see skill profiles here.'}
                      </p>
                    </div>
                    <WorkspaceOnboardingEmptyActions
                      phase={emptyPhase ?? null}
                      loading={onboardingEmptyLoading}
                      variant={onboardingEmptyVariant}
                      assignHref="/library?tab=courses"
                    />
                  </div>
                ) : (
                  <p className="flex flex-1 items-center justify-center px-2 py-8 text-center text-[12px] text-[color:var(--t3)]">
                    Radar fills in as learners complete scored practice simulations.
                  </p>
                )
              ) : (
                <div className="h-full min-h-[280px] w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data} margin={{ top: 14, right: 28, bottom: 8, left: 28 }}>
                      {/* Theme-aware grid for both dark and light surfaces. */}
                      <PolarGrid
                        stroke="var(--t3)"
                        strokeOpacity={0.34}
                        strokeDasharray="0"
                      />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: 'var(--t2)', fontSize: 10, fontWeight: 600 }}
                        tickFormatter={tickDim}
                        tickLine={false}
                        axisLine={false}
                      />
                      {showMemberSpokes
                        ? SKILL_RADAR_DIMENSIONS.map((dim, i) => (
                            <Radar
                              key={dim}
                              name={dim}
                              dataKey={`dim${i}`}
                              stroke={strokePalette[i % strokePalette.length]}
                              fill={strokePalette[i % strokePalette.length]}
                              fillOpacity={0.07}
                              strokeWidth={1.5}
                              dot={false}
                            />
                          ))
                        : skill_radar_reps.map((rep, i) => (
                            <Radar
                              key={rep.name}
                              name={rep.name}
                              dataKey={`r${i}`}
                              stroke={strokePalette[i % strokePalette.length]}
                              fill={strokePalette[i % strokePalette.length]}
                              fillOpacity={hoverRepName && hoverRepName !== rep.name ? 0.02 : 0.1}
                              strokeWidth={hoverRepName === rep.name ? 2.5 : 1.5}
                              strokeOpacity={hoverRepName && hoverRepName !== rep.name ? 0.25 : 1}
                              dot={false}
                            />
                          ))}
                      <Tooltip
                        isAnimationActive={false}
                        shared
                        cursor={false}
                        content={({ active, label, payload }) => (
                          <RadarTooltip
                            active={active}
                            label={typeof label === 'string' ? label : String(label ?? '')}
                            payload={payload as { name?: string; value?: number; payload?: Record<string, unknown> }[]}
                            showMemberSpokes={showMemberSpokes}
                          />
                        )}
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

        {/* ── RIGHT: coaching focus column (non-analytics variant only) ───── */}
        {!analyticsVariant && (
          <div className={columnShell}>
            <p className="shrink-0 text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">
              Coaching focus
            </p>
            <h3 className="mt-1 shrink-0 text-[13px] font-semibold tracking-tight text-[color:var(--t1)]">
              {focusTitle}
            </h3>
            <p className="mt-1 shrink-0 text-[11px] text-[color:var(--t3)]">
              {focusSubtitle}:{' '}
              <span className="font-semibold text-[color:var(--t1)]">{focusAvg}%</span>
            </p>

            <div className={wellClass}>
              <p className="shrink-0 line-clamp-3 text-[11px] leading-relaxed text-[color:var(--t3)]">
                {focusArea.description}
              </p>
              <ul className="mt-4 min-h-0 flex-1 space-y-3.5">
                {focusArea.weakest.map((w) => (
                  <li key={w.name}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="truncate text-[11px] font-semibold text-[color:var(--t1)]">{w.name}</span>
                      <span
                        className="ml-3 flex-shrink-0 text-[11px] font-bold tabular-nums"
                        style={{ color: scoreColor(w.pct) }}
                      >
                        {w.pct}%
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, w.pct)}%`,
                          background: scoreColor(w.pct),
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              {!flushSurface && (
                <div className="mt-auto flex shrink-0 justify-end border-t border-[color:var(--line)] pt-4">
                  <span className="rounded-full border border-[color:var(--blue)]/20 bg-[color:var(--blue)]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--blue)]">
                    Training modules
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}