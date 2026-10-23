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
import { AudioLines, Gauge, Mic2, Sparkles, Target, Waves } from 'lucide-react';
import { CHART_CURSOR, ChartTooltip, EmptyPanel } from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { useChartMotion } from '@/components/analytics/ui/chartMotion';
import { cn } from '@/lib/utils';
import {
  RepAnalyticsCardHeader,
  scoreTextTone,
} from './RepAnalyticsCards';
import { REP_ANALYTICS_CARD_SURFACE } from './repAnalyticsUi';
import type { CallProfileData } from './RepVoiceAnalytics';
import { RepVoiceAnalytics } from './RepVoiceAnalytics';

type Track = 'skill' | 'style';

type DeliveryParam = {
  key: string;
  label: string;
  category: string;
  categoryTitle: string;
  track: Track;
  captures: string;
  value: number | null;
  valueKind: 'score' | 'count' | 'wpm';
  status: 'good' | 'watch' | 'flag' | null;
};

const CATEGORY_ICONS: Record<string, typeof Mic2> = {
  pace_rhythm: Waves,
  pitch_intonation: AudioLines,
  tone_timbre: Sparkles,
  articulation_clarity: Mic2,
  emotional_tone: Target,
  conversational_dynamics: Waves,
  authenticity: Gauge,
};

function statusOf(score: number | null): DeliveryParam['status'] {
  if (score == null) return null;
  if (score < 60) return 'flag';
  if (score < 80) return 'watch';
  return 'good';
}

function statusFill(status: DeliveryParam['status']): string {
  if (status === 'flag') return 'var(--r)';
  if (status === 'watch') return 'var(--a)';
  if (status === 'good') return 'var(--g)';
  return 'var(--blue)';
}

function buildParams(profile: CallProfileData): DeliveryParam[] {
  const dims = profile.dimensions;
  const voice = profile.voice;
  const scores = voice?.scores ?? {};
  const out: DeliveryParam[] = [];

  const push = (
    key: string,
    label: string,
    category: string,
    categoryTitle: string,
    track: Track,
    captures: string,
    value: number | null | undefined,
    valueKind: DeliveryParam['valueKind'] = 'score',
  ) => {
    if (value == null || Number.isNaN(value)) return;
    out.push({
      key,
      label,
      category,
      categoryTitle,
      track,
      captures,
      value,
      valueKind,
      status: valueKind === 'score' ? statusOf(value) : null,
    });
  };

  push(
    'speaking_pace',
    'Speaking pace',
    'pace_rhythm',
    'Pace & rhythm',
    'skill',
    'Whether you slow on key points vs rushing filler content.',
    scores.speaking_pace ?? dims?.pacing ?? null,
  );
  push(
    'pause_quality',
    'Pause quality',
    'pace_rhythm',
    'Pace & rhythm',
    'skill',
    'Comfort with silence after a question.',
    scores.pause_quality ?? null,
  );
  push(
    'speech_rate_wpm',
    'Speech rate',
    'pace_rhythm',
    'Pace & rhythm',
    'style',
    'Your natural talking speed — descriptive, not graded.',
    voice?.avg_wpm ?? null,
    'wpm',
  );
  push(
    'vocal_confidence',
    'Vocal confidence',
    'pitch_intonation',
    'Pitch & intonation',
    'style',
    'Steady delivery vs tentative or upward-inflected closes.',
    scores.vocal_confidence ?? null,
  );
  push(
    'energy_enthusiasm',
    'Energy & pitch range',
    'pitch_intonation',
    'Pitch & intonation',
    'style',
    'Dynamic variation — flat vs expressive.',
    scores.energy_enthusiasm ?? null,
  );
  push(
    'tonality',
    'Tonality',
    'tone_timbre',
    'Tone & timbre',
    'style',
    'Warmth and approachability of your delivery.',
    dims?.tonality ?? null,
  );
  push(
    'filler_words',
    'Filler words',
    'articulation_clarity',
    'Articulation & clarity',
    'skill',
    'Um / like / you know — scored against a fixed threshold.',
    scores.filler_words ?? null,
  );
  push(
    'filler_count',
    'Fillers per call',
    'articulation_clarity',
    'Articulation & clarity',
    'skill',
    'Average filler count across scored practices.',
    voice?.avg_filler_count ?? null,
    'count',
  );
  push(
    'objection_handling',
    'Objection handling',
    'emotional_tone',
    'Emotional tone & affect',
    'skill',
    'Responding to concern without rushing or dismissing.',
    dims?.objection_handling ?? null,
  );
  push(
    'talk_listen',
    'Talk / listen balance',
    'conversational_dynamics',
    'Conversational dynamics',
    'skill',
    'Yielding the floor and letting the prospect finish.',
    dims?.talk_listen_ratio ?? null,
  );
  push(
    'overall_vocal',
    'Overall vocal delivery',
    'authenticity',
    'Authenticity markers',
    'style',
    'Composite presence across scored audio practices.',
    scores.overall_vocal ?? null,
  );
  push(
    'pacing',
    'Pacing control',
    'pace_rhythm',
    'Pace & rhythm',
    'skill',
    'Rhythm consistency on scored practice conversations.',
    dims?.pacing ?? null,
  );

  return out;
}

function formatValue(param: DeliveryParam): string {
  if (param.value == null) return '—';
  if (param.valueKind === 'wpm') return `${Math.round(param.value)} wpm`;
  if (param.valueKind === 'count') return `${Math.round(param.value * 10) / 10}`;
  return `${Math.round(param.value)}`;
}

function ParamCard({ param }: { param: DeliveryParam }) {
  const pct =
    param.valueKind === 'score' && param.value != null
      ? Math.max(0, Math.min(100, param.value))
      : null;

  return (
    <article className="flex min-h-[10rem] flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/45 p-5 dark:bg-[color:var(--s3)]/55">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sn-base font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              {param.label}
            </h4>
            <span
              className={cn(
                'inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em]',
                param.track === 'skill'
                  ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
              )}
            >
              {param.track === 'skill' ? 'Skill' : 'Style'}
            </span>
          </div>
          <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{param.captures}</p>
        </div>
        <p
          className={cn(
            'shrink-0 text-xl font-semibold tabular-nums',
            param.valueKind === 'score' ? scoreTextTone(param.value ?? 0) : 'text-[color:var(--t1)]',
          )}
        >
          {formatValue(param)}
        </p>
      </div>
      {pct != null ? (
        <div className="mt-auto pt-5">
          <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <div
              className="h-full rounded-full"
              style={{ width: `${pct}%`, background: statusFill(param.status) }}
            />
          </div>
          {param.track === 'style' ? (
            <p className="mt-2 text-sn-xs text-[color:var(--t3)]">Descriptive · not a grade</p>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export function RepVoiceDeliveryPractice({
  profile,
}: {
  profile: CallProfileData | null | undefined;
}) {
  const chartMotion = useChartMotion();
  const params = useMemo(() => (profile ? buildParams(profile) : []), [profile]);
  const categories = useMemo(() => {
    const map = new Map<string, { title: string; params: DeliveryParam[] }>();
    for (const p of params) {
      const cur = map.get(p.category) ?? { title: p.categoryTitle, params: [] };
      cur.params.push(p);
      map.set(p.category, cur);
    }
    return [...map.entries()].map(([id, v]) => ({ id, ...v }));
  }, [params]);

  const skillParams = params.filter((p) => p.track === 'skill' && p.valueKind === 'score');
  const styleParams = params.filter((p) => p.track === 'style');
  const skillAvg =
    skillParams.length > 0
      ? Math.round(skillParams.reduce((s, p) => s + (p.value ?? 0), 0) / skillParams.length)
      : null;
  const skillStatus = statusOf(skillAvg);

  const mixSlices = [
    { key: 'skill', name: 'Skill', value: skillParams.length, fill: 'var(--blue)' },
    { key: 'style', name: 'Style', value: styleParams.length, fill: '#a855f7' },
  ].filter((s) => s.value > 0);

  if (!profile || (profile.calls_analyzed === 0 && !profile.voice)) {
    return null;
  }

  if (params.length === 0) {
    return (
      <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'p-6')}>
        <RepAnalyticsCardHeader
          icon={Mic2}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="Your voice practice"
          subtitle="Skill and style markers from scored Training Hub calls"
        />
        <EmptyPanel
          title="No delivery signals yet"
          hint="Finish a scored voice practice to unlock pace, clarity, and tone markers."
        />
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className={cn(REP_ANALYTICS_CARD_SURFACE, 'space-y-6 p-6 sm:p-7')}>
        <div>
          <RepAnalyticsCardHeader
            icon={Mic2}
            iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
            title="Your voice practice"
            subtitle="Skill track uses fixed thresholds. Style track describes how you naturally sound."
          />
          <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
            {profile.voice?.sessions_with_audio ?? 0} audio sessions · {profile.calls_analyzed} scored
          </p>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-6 py-7 dark:bg-[color:var(--s3)]/50">
            <div className="relative h-[148px] w-[148px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadialBarChart
                  cx="50%"
                  cy="50%"
                  innerRadius="68%"
                  outerRadius="100%"
                  data={[
                    {
                      name: 'Skill',
                      value: skillAvg ?? 0,
                      fill: statusFill(skillStatus),
                    },
                  ]}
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
                <span className={cn('text-2xl font-semibold tabular-nums', scoreTextTone(skillAvg ?? 0))}>
                  {skillAvg == null ? '—' : skillAvg}
                </span>
                <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  skill
                </span>
              </div>
            </div>
            <p className="text-center text-sn-sm font-medium text-[color:var(--t2)]">
              Delivery skill average
            </p>
          </div>

          <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 p-5 dark:bg-[color:var(--s3)]/50">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Skill vs style mix</p>
            <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
              Parameters with data in this range
            </p>
            {mixSlices.length === 0 ? (
              <EmptyPanel title="No mix yet" hint="Practice to fill both tracks." minHeight={0} />
            ) : (
              <div className="mt-4 flex items-center gap-5">
                <div className="h-[140px] w-[140px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={mixSlices}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={40}
                        outerRadius={62}
                        strokeWidth={0}
                        paddingAngle={3}
                        isAnimationActive={chartMotion.isAnimationActive}
                      >
                        {mixSlices.map((s) => (
                          <Cell key={s.key} fill={s.fill} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip />} cursor={CHART_CURSOR} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="min-w-0 flex-1 space-y-2.5">
                  {mixSlices.map((s) => (
                    <li key={s.key} className="flex justify-between gap-2 text-sn-sm">
                      <span className="flex items-center gap-2 text-[color:var(--t2)]">
                        <span className="size-2.5 rounded-full" style={{ background: s.fill }} />
                        {s.name}
                      </span>
                      <span className="tabular-nums font-semibold text-[color:var(--t1)]">{s.value}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </section>

      {categories.map((cat) => {
        const Icon = CATEGORY_ICONS[cat.id] ?? Mic2;
        return (
          <section key={cat.id} className={cn(REP_ANALYTICS_CARD_SURFACE, 'p-6 sm:p-7')}>
            <RepAnalyticsCardHeader
              icon={Icon}
              iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
              title={cat.title}
              subtitle={`${cat.params.filter((p) => p.track === 'skill').length} skill · ${
                cat.params.filter((p) => p.track === 'style').length
              } style`}
            />
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {cat.params.map((param) => (
                <ParamCard key={param.key} param={param} />
              ))}
            </div>
          </section>
        );
      })}

      <RepVoiceAnalytics profile={profile} />
    </div>
  );
}
