'use client';

import { useMemo, useState } from 'react';
import { Bar, Cell, LabelList } from 'recharts';
import { MessageSquareQuote } from 'lucide-react';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import {
  ADMIN_BAR_TRACK,
  ADMIN_EMPTY,
  AdminChartCard,
  AdminHBarChart,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import type { VoiceLiveAnalyticsPayload } from '@/features/hatch-admin/api';
import {
  scoreFill,
  truncateLabel,
  type VoiceThemeRow,
} from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

type ThemeRep = {
  userId: string;
  name: string;
  avgScore: number | null;
  themeMentions: number;
};

type Props = {
  themes: VoiceThemeRow[];
  perRep?: VoiceLiveAnalyticsPayload['per_rep'];
  limit?: number;
  onRepClick?: (userId: string) => void;
  onOpenCoaching?: () => void;
};

const VALUE_LABEL = {
  fill: 'var(--t2)',
  fontSize: 11,
  fontWeight: 600,
} as const;

function matchRepsForTheme(
  perRep: VoiceLiveAnalyticsPayload['per_rep'],
  themeLabel: string,
): ThemeRep[] {
  const needle = themeLabel.trim().toLowerCase();
  if (!needle) return [];

  return perRep
    .map((r) => {
      const themeHit = (r.focus_themes ?? []).find(
        (t) =>
          t.label.trim().toLowerCase() === needle ||
          t.label.toLowerCase().includes(needle) ||
          needle.includes(t.label.toLowerCase()),
      );
      const skillHit =
        r.weakest_skill &&
        (r.weakest_skill.toLowerCase().includes(needle) ||
          needle.includes(r.weakest_skill.toLowerCase()));
      if (!themeHit && !skillHit) return null;
      return {
        userId: r.user_id,
        name: r.full_name?.trim() || 'Rep',
        avgScore: r.avg_score,
        themeMentions: themeHit?.count ?? 1,
      };
    })
    .filter((r): r is ThemeRep => r != null)
    .sort(
      (a, b) =>
        b.themeMentions - a.themeMentions ||
        (a.avgScore ?? 101) - (b.avgScore ?? 101),
    );
}

export function VoiceCoachingThemesPanel({
  themes,
  perRep = [],
  limit = 8,
  onRepClick,
}: Props) {
  const shown = useMemo(() => themes.slice(0, limit), [themes, limit]);
  const [selected, setSelected] = useState<string | null>(() => shown[0]?.label ?? null);
  const active = shown.find((t) => t.label === selected) ?? shown[0] ?? null;

  const chartData = useMemo(
    () =>
      shown.map((t) => ({
        name: truncateLabel(t.label, 18),
        full: t.label,
        count: t.count,
      })),
    [shown],
  );

  const focusReps = useMemo(
    () => (active ? matchRepsForTheme(perRep, active.label).slice(0, 4) : []),
    [perRep, active],
  );

  if (themes.length === 0 || !active) {
    return null;
  }

  return (
    <div className="flex h-full min-h-[360px] flex-col [&_>div]:h-full [&_>div]:min-h-0">
      <AdminChartCard
        title="Coaching themes"
        subtitle={`${active.label} · ${active.count} mention${active.count === 1 ? '' : 's'}`}
        icon={MessageSquareQuote}
        iconShell={WORKSPACE_KPI_ICON_SHELL.orange}
        height="md"
        footer={
          <ul className="space-y-1">
            <li className="pb-1 text-[11px] font-medium text-[color:var(--t2)]">
              Reps on this theme
            </li>
            {focusReps.length === 0 ? (
              <li className="text-[12px] text-[color:var(--t2)]">No reps tagged yet.</li>
            ) : (
              focusReps.map((rep) => (
                <li key={rep.userId}>
                  <button
                    type="button"
                    onClick={() => onRepClick?.(rep.userId)}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-[8px] px-2 py-1.5 text-left hover:bg-[color:var(--s2)]/50',
                      A_FOCUS,
                    )}
                  >
                    <span className="truncate text-[12.5px] font-medium text-[color:var(--t1)]">
                      {rep.name}
                    </span>
                    <span
                      className="shrink-0 text-[12.5px] font-semibold tabular-nums"
                      style={{
                        color:
                          rep.avgScore == null ? 'var(--t3)' : scoreFill(rep.avgScore),
                      }}
                    >
                      {rep.avgScore == null ? ADMIN_EMPTY : Math.round(rep.avgScore)}
                    </span>
                  </button>
                </li>
              ))
            )}
          </ul>
        }
      >
        <AdminHBarChart
          data={chartData}
          yWidth={130}
          xAllowDecimals={false}
          tooltipValueLabel="Mentions"
          tooltipSuffix=""
          tooltipTitleKey="full"
        >
          <Bar
            dataKey="count"
            maxBarSize={14}
            radius={[0, 8, 8, 0]}
            background={ADMIN_BAR_TRACK}
            cursor="pointer"
            onClick={(d) => {
              const full = (d as { payload?: { full?: string } })?.payload?.full;
              if (full) setSelected(full);
            }}
          >
            {chartData.map((t) => (
              <Cell
                key={t.full}
                fill={active.label === t.full ? 'var(--blue)' : 'color mix(in oklab, var(--blue) 55%, var(--t3))'}
                opacity={active.label === t.full ? 1 : 0.75}
              />
            ))}
            <LabelList dataKey="count" position="right" {...VALUE_LABEL} />
          </Bar>
        </AdminHBarChart>
      </AdminChartCard>
    </div>
  );
}
