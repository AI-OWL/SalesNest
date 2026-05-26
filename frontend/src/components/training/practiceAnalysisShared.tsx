'use client';

import { ArrowRight, Check, MessageSquare, Target, TrendingUp, Trophy } from 'lucide-react';
import { ENTERPRISE_SURFACE_PANEL, ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';

export function scoreTone(score: number): string {
  if (score >= 85) return 'text-emerald-400';
  if (score >= 70) return 'text-[color:var(--blue)]';
  if (score >= 55) return 'text-amber-400';
  return 'text-red-400';
}

export function scoreBarColor(score: number): string {
  if (score >= 85) return '#4ade80';
  if (score >= 70) return 'var(--blue)';
  if (score >= 55) return '#fbbf24';
  return '#f87171';
}

export function MetricRow({
  label,
  score,
  icon: Icon,
}: {
  label: string;
  score: number;
  icon: typeof MessageSquare;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-medium text-[color:var(--t1)]">
          <Icon className="size-3.5 text-[color:var(--blue)]" aria-hidden />
          {label}
        </span>
        <span className={cn('text-[13px] font-bold tabular-nums', scoreTone(score))}>{score}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[color:var(--s2)]">
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${Math.max(0, Math.min(100, score))}%`, background: scoreBarColor(score) }}
        />
      </div>
    </div>
  );
}

export function InsightList({
  title,
  items,
  variant,
}: {
  title: string;
  items: string[];
  variant: 'strength' | 'growth' | 'next';
}) {
  if (!items.length) return null;
  const isStrength = variant === 'strength';
  const isNext = variant === 'next';
  return (
    <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-4')}>
      <h3
        className={cn(
          'mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em]',
          isStrength ? 'text-emerald-400' : isNext ? 'text-[color:var(--blue)]' : 'text-amber-400',
        )}
      >
        {isStrength ? <Trophy className="size-3.5" /> : <ArrowRight className="size-3.5" />}
        {title}
      </h3>
      {isNext ? (
        <ol className="list-decimal space-y-2 pl-5 text-[13px] leading-relaxed text-[color:var(--t1)]">
          {items.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ol>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-[color:var(--t1)]">
              {isStrength ? (
                <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
              ) : (
                <ArrowRight className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden />
              )}
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const CORE_METRICS = [
  { key: 'tonality' as const, label: 'Tonality', icon: MessageSquare },
  { key: 'pacing' as const, label: 'Pacing', icon: TrendingUp },
  { key: 'objection_handling' as const, label: 'Objections', icon: Target },
  { key: 'talk_listen_ratio' as const, label: 'Talk / listen', icon: Trophy },
];

export function OverallScoreCard({
  overall,
  tierLabel,
  tierColor,
  xpAwarded,
}: {
  overall: number;
  tierLabel: string;
  tierColor: string;
  xpAwarded?: number;
}) {
  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-6 text-center sm:py-8')}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
        Overall score
      </p>
      <p
        className="mt-2 text-[clamp(2.75rem,7vw,3.5rem)] font-bold tabular-nums leading-none"
        style={{ color: tierColor }}
      >
        {overall}
      </p>
      <p className="mt-1 text-[12px] text-[color:var(--t2)]">
        {tierLabel} · out of 100
      </p>
      {xpAwarded != null && xpAwarded > 0 ? (
        <p className="mt-3 text-[12px] font-semibold text-amber-400">+{xpAwarded} XP</p>
      ) : null}
    </article>
  );
}
