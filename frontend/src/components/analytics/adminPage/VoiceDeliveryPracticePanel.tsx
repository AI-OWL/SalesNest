'use client';

import { useMemo } from 'react';
import {
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import {
  AudioLines,
  Gauge,
  Mic2,
  Sparkles,
  Target,
  Waves,
} from 'lucide-react';
import {
  CHART_CURSOR,
  ChartTooltip,
  EmptyPanel,
} from '@/components/analytics/analyticsUi';
import { AdminSurfacePanel } from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import type {
  VoiceDeliveryAnalyticsPayload,
  VoiceDeliveryCategory,
  VoiceDeliveryParam,
  VoiceDeliveryRepSlice,
} from '@/features/hatch-admin/api';
import { voiceCompareColor } from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

const CATEGORY_ICONS: Record<string, typeof Mic2> = {
  pace_rhythm: Waves,
  pitch_intonation: AudioLines,
  volume_projection: Gauge,
  tone_timbre: Sparkles,
  articulation_clarity: Mic2,
  emotional_tone: Target,
  conversational_dynamics: Waves,
  authenticity: Sparkles,
};

function formatValue(param: VoiceDeliveryParam): string {
  if (param.value == null) return '—';
  const v = param.value;
  if (param.value_kind === 'wpm') return `${Math.round(v)} wpm`;
  if (param.value_kind === 'count') return `${Math.round(v * 10) / 10}`;
  if (param.value_kind === 'rate') return `${Math.round(v)}%`;
  if (param.value_kind === 'seconds') return `${Math.round(v * 10) / 10}s`;
  return `${Math.round(v)}`;
}

function statusTone(status: string | null | undefined): string {
  if (status === 'flag') return 'text-[color:var(--r)]';
  if (status === 'watch') return 'text-[color:var(--a)]';
  if (status === 'good') return 'text-[color:var(--g)]';
  return 'text-[color:var(--t1)]';
}

function statusFill(status: string | null | undefined): string {
  if (status === 'flag') return 'var(--r)';
  if (status === 'watch') return 'var(--a)';
  if (status === 'good') return 'var(--g)';
  return 'var(--blue)';
}

function trackBadge(track: string) {
  const isSkill = track === 'skill';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]',
        isSkill
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)]'
          : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
      )}
    >
      {isSkill ? 'Skill' : 'Style'}
    </span>
  );
}

function ScoreRing({
  value,
  label,
  status,
}: {
  value: number | null;
  label: string;
  status?: string | null;
}) {
  const chartMotion = useChartMotion();
  const score = value == null ? 0 : Math.max(0, Math.min(100, value));
  const data = [{ name: label, value: score, fill: statusFill(status) }];

  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-6 py-6 dark:bg-[color:var(--s3)]/50">
      <div className="relative h-[140px] w-[140px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            cx="50%"
            cy="50%"
            innerRadius="68%"
            outerRadius="100%"
            data={data}
            startAngle={90}
            endAngle={-270}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
            <RadialBar
              dataKey="value"
              background={{ fill: 'color-mix(in oklab, var(--line2) 70%, transparent)' }}
              cornerRadius={8}
              isAnimationActive={chartMotion.isAnimationActive}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn('text-2xl font-semibold tabular-nums tracking-[-0.03em]', statusTone(status))}>
            {value == null ? '—' : Math.round(value)}
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
            / 100
          </span>
        </div>
      </div>
      <p className="text-center text-sn-sm font-medium text-[color:var(--t2)]">{label}</p>
    </div>
  );
}

function ParamCard({ param }: { param: VoiceDeliveryParam }) {
  const isScore = param.value_kind === 'score';
  const pct = isScore && param.value != null ? Math.max(0, Math.min(100, param.value)) : null;

  return (
    <article className="flex min-h-[9.5rem] flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:bg-[color:var(--s3)] dark:shadow-none">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {param.label}
            </h4>
            {trackBadge(param.track)}
          </div>
          <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{param.captures}</p>
        </div>
        <p className={cn('shrink-0 text-xl font-semibold tabular-nums tracking-[-0.03em]', statusTone(param.status))}>
          {formatValue(param)}
        </p>
      </div>
      {pct != null ? (
        <div className="mt-auto pt-5">
          <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s3)] dark:bg-[color:color-mix(in_oklab,var(--s1)_40%,transparent)]">
            <div
              className="h-full rounded-full transition-[width] duration-500"
              style={{ width: `${pct}%`, background: statusFill(param.status) }}
            />
          </div>
          <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
            {param.sample_count} sample{param.sample_count === 1 ? '' : 's'}
            {param.track === 'style' ? ' · descriptive, not graded' : ''}
          </p>
        </div>
      ) : (
        <p className="mt-auto pt-4 text-sn-xs text-[color:var(--t3)]">
          {param.sample_count > 0
            ? `${param.sample_count} sample${param.sample_count === 1 ? '' : 's'}`
            : param.track === 'style'
              ? 'Style marker · not a score'
              : 'Waiting for practice data'}
        </p>
      )}
    </article>
  );
}

function CategoryBlock({ category }: { category: VoiceDeliveryCategory }) {
  const Icon = CATEGORY_ICONS[category.id] ?? Mic2;
  const skills = category.params.filter((p) => p.track === 'skill');
  const styles = category.params.filter((p) => p.track === 'style');

  return (
    <AdminSurfacePanel
      icon={Icon}
      iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
      title={category.title}
      subtitle={`${skills.length} skill · ${styles.length} style`}
      className="h-full"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-2">
        {category.params.map((param) => (
          <ParamCard key={param.key} param={param} />
        ))}
      </div>
    </AdminSurfacePanel>
  );
}

function TrackMixPie({
  skillCount,
  styleCount,
}: {
  skillCount: number;
  styleCount: number;
}) {
  const chartMotion = useChartMotion();
  const slices = [
    { key: 'skill', name: 'Skill (A)', value: skillCount, fill: 'var(--blue)' },
    { key: 'style', name: 'Style (B)', value: styleCount, fill: '#a855f7' },
  ].filter((s) => s.value > 0);
  const total = skillCount + styleCount;

  if (total === 0) {
    return (
      <EmptyPanel
        title="No delivery signals yet"
        hint="Scored voice practice fills Skill and Style tracks."
        minHeight={0}
      />
    );
  }

  return (
    <div className="flex min-h-[220px] items-center gap-6">
      <div className="h-[180px] w-[180px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="name"
              innerRadius={52}
              outerRadius={78}
              strokeWidth={0}
              paddingAngle={3}
              isAnimationActive={chartMotion.isAnimationActive}
            >
              {slices.map((s) => (
                <Cell key={s.key} fill={s.fill} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="min-w-0 flex-1 space-y-3">
        {slices.map((s) => (
          <li key={s.key} className="flex items-center justify-between gap-3 text-sn-sm">
            <span className="flex items-center gap-2 text-[color:var(--t2)]">
              <span className="size-2.5 rounded-full" style={{ background: s.fill }} />
              {s.name}
            </span>
            <span className="tabular-nums font-semibold text-[color:var(--t1)]">
              {s.value} · {Math.round((s.value / total) * 100)}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RepSkillCompareBars({
  reps,
  selectedIds,
}: {
  reps: VoiceDeliveryRepSlice[];
  selectedIds: string[];
}) {
  const rows = useMemo(() => {
    const idSet = selectedIds.length > 0 ? new Set(selectedIds) : null;
    return reps
      .filter((r) => (idSet ? idSet.has(r.user_id) : true) && r.skill_score != null)
      .slice(0, 8)
      .map((r, i) => ({
        userId: r.user_id,
        name: r.full_name?.trim() || 'Rep',
        score: r.skill_score as number,
        color: voiceCompareColor(i),
      }));
  }, [reps, selectedIds]);

  if (rows.length === 0) {
    return (
      <EmptyPanel
        title="No delivery skill scores"
        hint="Select reps with scored voice practice, or widen the date range."
        minHeight={0}
      />
    );
  }

  return (
    <ul className="space-y-4">
      {rows.map((row) => (
        <li key={row.userId}>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-sn-sm font-medium text-[color:var(--t1)]">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: row.color }} />
              <span className="truncate">{row.name}</span>
            </span>
            <span className="tabular-nums text-sn-sm font-semibold text-[color:var(--t1)]">
              {Math.round(row.score)}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.max(0, Math.min(100, row.score))}%`,
                background: row.color,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function scopeDelivery(
  delivery: VoiceDeliveryAnalyticsPayload,
  selectedIds: string[],
): VoiceDeliveryAnalyticsPayload {
  if (selectedIds.length === 0) return delivery;
  const idSet = new Set(selectedIds);
  const reps = delivery.per_rep.filter((r) => idSet.has(r.user_id));
  if (reps.length === 0) {
    return { ...delivery, categories: [], skill_score: null, per_rep: [] };
  }
  if (reps.length === 1) {
    const only = reps[0]!;
    return {
      ...delivery,
      skill_score: only.skill_score,
      categories: only.categories,
      per_rep: reps,
    };
  }
  // Multi-rep: keep org categories for overview, filter compare list
  return { ...delivery, per_rep: reps };
}

export function VoiceDeliveryPracticePanel({
  delivery,
  selectedRepIds = [],
  title = 'Voice practice delivery',
}: {
  delivery: VoiceDeliveryAnalyticsPayload | null | undefined;
  selectedRepIds?: string[];
  title?: string;
}) {
  const scoped = useMemo(
    () => (delivery ? scopeDelivery(delivery, selectedRepIds) : null),
    [delivery, selectedRepIds],
  );

  if (!scoped || (scoped.scored_sessions === 0 && scoped.categories.length === 0)) {
    return (
      <AdminSurfacePanel
        icon={Mic2}
        iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
        title={title}
        subtitle="Skill vs style signals from scored Training Hub practice"
      >
        <EmptyPanel
          title="No voice delivery data yet"
          hint="When reps finish scored voice practice, Skill (A) and Style (B) markers appear here."
        />
      </AdminSurfacePanel>
    );
  }

  const allParams = scoped.categories.flatMap((c) => c.params);
  const skillParams = allParams.filter((p) => p.track === 'skill');
  const styleParams = allParams.filter((p) => p.track === 'style');
  const flagged = skillParams.filter((p) => p.status === 'flag').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Voice practices
          </p>
          <h3 className="mt-1 text-sn-lg font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
            {title}
          </h3>
          <p className="mt-2 max-w-2xl text-sn-sm leading-relaxed text-[color:var(--t2)]">
            Skill track uses fixed thresholds (fillers, interruptions, trailing volume, pacing).
            Style track describes how reps naturally sound — never a grade.
          </p>
        </div>
        <p className="text-sn-sm text-[color:var(--t2)]">
          {scoped.sessions_with_audio} audio · {scoped.scored_sessions} scored
          {flagged > 0 ? ` · ${flagged} skill flags` : ''}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <ScoreRing
          value={scoped.skill_score}
          label="Delivery skill"
          status={
            scoped.skill_score == null
              ? null
              : scoped.skill_score < 60
                ? 'flag'
                : scoped.skill_score < 80
                  ? 'watch'
                  : 'good'
          }
        />
        <AdminSurfacePanel
          icon={Target}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Skill vs style mix"
          subtitle="Parameters with live samples in range"
          className="lg:col-span-1"
        >
          <TrackMixPie skillCount={skillParams.length} styleCount={styleParams.length} />
        </AdminSurfacePanel>
        <AdminSurfacePanel
          icon={Gauge}
          iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
          title="Rep delivery skill"
          subtitle={
            selectedRepIds.length > 0
              ? 'Selected reps'
              : 'Top reps with scored delivery'
          }
        >
          <RepSkillCompareBars reps={scoped.per_rep} selectedIds={selectedRepIds} />
        </AdminSurfacePanel>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {scoped.categories.map((category) => (
          <CategoryBlock key={category.id} category={category} />
        ))}
      </div>
    </div>
  );
}
