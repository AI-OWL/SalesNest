'use client';

import Link from 'next/link';
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDown, ArrowUp, ArrowUpRight } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Skeleton } from '@/components/analytics/ui/Skeleton';
import { humanizeDisplayText } from '@/lib/copy/humanize';
import { cn } from '@/lib/utils';
import {
  REP_ANALYTICS_OUTLINE_BTN_CLASS,
  REP_ANALYTICS_PRIMARY_BTN_CLASS,
} from './repAnalyticsUi';
import type { VoiceDeliveryCoachingExample } from './repVoiceDeliveryCoaching';
import { RepVoiceExamplePlayer } from './RepVoiceExamplePlayer';

export const VOICE_GOAL = 80;

export const INNER_CARD =
  'flex min-h-0 flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-4';

const EYEBROW =
  'text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]';
const TITLE = 'text-[15px] font-medium tracking-[-0.02em] text-[color:var(--t1)]';

export type VoiceSkillTab = {
  id: string;
  chip: string;
  score: number | null;
};

export type VoiceCallPoint = {
  score: number;
  at: string | null;
};

function formatCallDate(iso: string | null, fallback: string): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function SkillTabs({
  tabs,
  selectedId,
  focusId,
  onSelect,
}: {
  tabs: VoiceSkillTab[];
  selectedId: string;
  focusId: string | null;
  onSelect: (id: string) => void;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = tabs.findIndex((t) => t.id === selectedId);
    if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      onSelect(tabs[(i + 1) % tabs.length]!.id);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      onSelect(tabs[(i - 1 + tabs.length) % tabs.length]!.id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSelect(tabs[0]!.id);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSelect(tabs[tabs.length - 1]!.id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Voice skills"
      onKeyDown={onKeyDown}
      className="flex flex-nowrap gap-2 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((tab) => {
        const on = tab.id === selectedId;
        const focus = tab.id === focusId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sn-sm outline-none transition-colors',
              'focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
              on
                ? 'bg-[color:var(--blue)] font-medium text-white hover:bg-[color:var(--blue-h)]'
                : 'bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            {focus ? (
              <span className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-[color:var(--r)]" aria-hidden />
                <span className={cn('text-[10px] uppercase tracking-wide', on ? 'text-white' : 'text-[color:var(--r)]')}>
                  Focus
                </span>
              </span>
            ) : null}
            {tab.chip}
            <span className={cn('tabular-nums', on ? 'text-white' : 'text-[color:var(--t1)]')}>
              {tab.score ?? '—'}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ScoreGauge({
  score,
  goal,
  delta,
  callCount,
  best,
  average,
  accent = 'var(--blue)',
}: {
  score: number | null;
  goal: number;
  delta: number | null;
  callCount: number;
  best: number | null;
  average: number | null;
  accent?: string;
}) {
  const reduce = useReducedMotion() === true;
  const t = score == null ? 0 : Math.min(1, Math.max(0, score / goal));
  const r = 128;
  const cx = 160;
  const cy = 168;
  const stroke = 16;
  const toGoal = score != null ? Math.max(0, goal - score) : null;

  return (
    <div className={cn(INNER_CARD, 'h-full justify-between')}>
      <p className={EYEBROW}>Your score</p>
      {score == null ? (
        <p className="py-10 text-center text-sn-sm text-[color:var(--t2)]">No score yet for this signal.</p>
      ) : (
        <div
          className="relative mx-auto w-full max-w-[320px]"
          role="img"
          aria-label={`Score ${score} out of goal ${goal}`}
        >
          <svg viewBox="0 0 320 188" className="w-full" aria-hidden>
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke="var(--line2)"
              strokeWidth={stroke}
              strokeLinecap="round"
            />
            <path
              d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
              fill="none"
              stroke={accent}
              strokeWidth={stroke}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray={`${t * 100} 100`}
              style={reduce ? undefined : { transition: 'stroke-dasharray 0.4s ease-out' }}
            />
          </svg>
          <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-col items-center">
            <span className="text-[2.4rem] font-medium leading-none tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
              {score}
            </span>
            <span className="mt-1 text-[11px] text-[color:var(--t3)]">goal {goal}</span>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-3">
        {delta != null && callCount >= 2 ? (
          <p className="flex items-center justify-center gap-1 text-sn-sm tabular-nums">
            {delta > 0 ? (
              <ArrowUp className="size-3.5 text-[color:var(--g)]" aria-hidden />
            ) : delta < 0 ? (
              <ArrowDown className="size-3.5 text-[color:var(--r)]" aria-hidden />
            ) : null}
            <span
              className={cn(
                'font-medium',
                delta > 0 && 'text-[color:var(--g)]',
                delta < 0 && 'text-[color:var(--r)]',
                delta === 0 && 'text-[color:var(--t2)]',
              )}
            >
              {delta > 0 ? '+' : ''}
              {delta} over {callCount} calls
            </span>
          </p>
        ) : null}

        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-[color:var(--t2)]">
          {toGoal != null ? (
            <span>
              To goal: <span className="tabular-nums text-[color:var(--t1)]">{toGoal} pts</span>
            </span>
          ) : null}
          {best != null ? (
            <span>
              Best: <span className="tabular-nums text-[color:var(--t1)]">{best}</span>
            </span>
          ) : null}
          {average != null ? (
            <span>
              Average: <span className="tabular-nums text-[color:var(--t1)]">{average}</span>
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function CoachCard({
  headline,
  intro,
  example,
  skillId,
}: {
  headline: string;
  intro: string;
  example: VoiceDeliveryCoachingExample;
  skillId: string;
}) {
  return (
    <div className={cn(INNER_CARD, 'h-full justify-between gap-4')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={EYEBROW}>Next step</p>
          <h3 className={cn(TITLE, 'mt-1.5')}>{humanizeDisplayText(headline)}</h3>
          {intro ? (
            <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">{humanizeDisplayText(intro)}</p>
          ) : null}
        </div>
        <Link href="/training" className={cn(REP_ANALYTICS_OUTLINE_BTN_CLASS, 'shrink-0')}>
          Practice
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {example.text ? <RepVoiceExamplePlayer example={example} variant="clip" skillId={skillId} /> : null}
    </div>
  );
}

function TrendTip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload?: { label: string; current: number; dateLabel: string } }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)] shadow-[0_12px_32px_-18px_rgba(16,24,40,0.55)]">
      <p className="tabular-nums">
        {row.label} · score {row.current}
        {row.dateLabel ? ` · ${row.dateLabel}` : ''}
      </p>
    </div>
  );
}

export function ScoreTrendChart({
  points,
  goal,
  isFocus,
}: {
  points: VoiceCallPoint[];
  goal: number;
  isFocus: boolean;
}) {
  const reduce = useReducedMotion() === true;
  const fillId = useId().replace(/:/g, '');
  const accent = isFocus ? 'var(--r)' : 'var(--blue)';
  const [hover, setHover] = useState<number | null>(null);

  const maxScore = points.reduce((m, p) => Math.max(m, p.score), 0);
  const yMax = Math.max(40, Math.ceil((maxScore + 5) / 10) * 10);
  const goalInDomain = goal <= yMax;
  const latest = points[points.length - 1]?.score ?? null;
  const ptsAway = latest != null ? Math.max(0, goal - latest) : null;

  const data = useMemo(
    () =>
      points.map((p, i) => ({
        label: `Call ${i + 1}`,
        current: p.score,
        dateLabel: formatCallDate(p.at, ''),
        tick:
          i === 0 || i === points.length - 1 || i === Math.floor((points.length - 1) / 2)
            ? formatCallDate(p.at, `Call ${i + 1}`)
            : '',
      })),
    [points],
  );

  const last = data.length - 1;
  const active = hover ?? last;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHover((h) => Math.min(last, (h ?? last) + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHover((h) => Math.max(0, (h ?? last) - 1));
    }
  };

  if (points.length < 2) {
    return (
      <div className={INNER_CARD}>
        <p className={EYEBROW}>Score, last 20 calls</p>
        <p className="mt-3 text-sn-sm text-[color:var(--t2)]">
          Your trend shows up after two practice calls.
        </p>
        <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-4 w-fit')}>
          Practice
          <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>
    );
  }

  const summary = `${points.length} calls, latest ${latest}, average ${Math.round(
    points.reduce((s, p) => s + p.score, 0) / points.length,
  )}.`;

  return (
    <div className={INNER_CARD}>
      <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
        <p className={EYEBROW}>Score, last {points.length} calls</p>
        {!goalInDomain && ptsAway != null ? (
          <span className="rounded-full bg-[color:var(--s2)] px-2.5 py-0.5 text-[11px] tabular-nums text-[color:var(--t2)]">
            Goal {goal} · {ptsAway} pts away
          </span>
        ) : null}
      </div>
      <p className="sr-only">{summary}</p>
      <div
        className="h-[200px] w-full outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
        tabIndex={0}
        onKeyDown={onKeyDown}
        aria-label={`Score trend. ${summary} Use arrow keys to move between calls.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 12, right: 24, left: 0, bottom: 4 }}
            onMouseMove={(state) => {
              const idx = state?.activeTooltipIndex;
              if (typeof idx === 'number') setHover(idx);
            }}
            onMouseLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accent} stopOpacity={0.1} />
                <stop offset="100%" stopColor={accent} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line2)" vertical={false} strokeOpacity={0.6} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--t2)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              interval={0}
              tickFormatter={(_, i) => data[i]?.tick ?? ''}
            />
            <YAxis
              domain={[0, yMax]}
              allowDataOverflow={false}
              tick={{ fill: 'var(--t2)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={28}
            />
            <Tooltip cursor={{ stroke: 'var(--line2)' }} content={<TrendTip />} />
            {goalInDomain ? (
              <ReferenceLine
                y={goal}
                stroke="var(--t3)"
                strokeDasharray="4 6"
                label={{ value: `goal ${goal}`, position: 'insideTopRight', fill: 'var(--t3)', fontSize: 11 }}
              />
            ) : null}
            <Area
              type="monotone"
              dataKey="current"
              name="Score"
              stroke="none"
              fill={`url(#${fillId})`}
              isAnimationActive={!reduce}
              tooltipType="none"
            />
            <Line
              type="monotone"
              dataKey="current"
              name="Score"
              stroke={accent}
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={!reduce}
            />
            <Line
              type="monotone"
              dataKey="current"
              name="Highlight"
              stroke="none"
              isAnimationActive={false}
              legendType="none"
              tooltipType="none"
              dot={(props: { cx?: number; cy?: number; index?: number }) => {
                const i = props.index ?? -1;
                if (i !== last && i !== active) return <g key={`d-${i}`} />;
                return (
                  <circle
                    key={`d-${i}`}
                    cx={props.cx}
                    cy={props.cy}
                    r={5}
                    fill={accent}
                    stroke="var(--s1)"
                    strokeWidth={2}
                  />
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      {data[active] ? (
        <p className="mt-2 text-[11px] tabular-nums text-[color:var(--t2)]">
          {data[active]!.label} · score {data[active]!.current}
          {data[active]!.dateLabel ? ` · ${data[active]!.dateLabel}` : ''}
        </p>
      ) : null}
    </div>
  );
}

export function VoiceSkillsEmpty() {
  return (
    <div className={INNER_CARD}>
      <p className={EYEBROW}>Voice practice</p>
      <h3 className={cn(TITLE, 'mt-1.5')}>No practice calls yet</h3>
      <p className="mt-2 max-w-[52ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
        Complete a Training Hub call and this page will fill in with your scores, tips, and how to improve.
      </p>
      <Link href="/training" className={cn(REP_ANALYTICS_PRIMARY_BTN_CLASS, 'mt-4 w-fit')}>
        Start a practice call
        <ArrowUpRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

export function VoiceSkillsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading voice skills">
      <div className={INNER_CARD}>
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mx-auto mt-6 h-32 w-full max-w-[320px] rounded-full" />
      </div>
      <div className={INNER_CARD}>
        <Skeleton className="h-3 w-20" />
        <Skeleton className="mt-3 h-5 w-48" />
        <Skeleton className="mt-4 h-16 w-full" />
      </div>
      <div className={cn(INNER_CARD, 'lg:col-span-2')}>
        <Skeleton className="h-3 w-40" />
        <Skeleton className="mt-4 h-[180px] w-full" />
      </div>
    </div>
  );
}
