'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Flame,
  Lightbulb,
  Mic,
  Play,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { isUiEmDash } from '@/lib/ui/uiEmptyDash';
import type { SkillRadarData } from '@/components/analytics/SkillRadar';
import { capSkillScore } from '@/components/analytics/SkillRadar';
import type { WeeklyIntelligenceReport } from '@/components/analytics/WeeklyIntelligencePanel';
import type { CallProfileData } from './RepDeepAnalytics';
import { deltaQuip, formatSkillLabel, scoreVibe, skillMeta } from './repAnalyticsCopy';

type FrictionItem = { text: string; severity: string; frequency: number };
type GoldenItem = { title: string };

export type LiveCoachInput = {
  skillRadar: SkillRadarData | null | undefined;
  weekly: WeeklyIntelligenceReport | null | undefined;
  callProfile: CallProfileData | null | undefined;
  objections: FrictionItem[] | null | undefined;
  strengths: GoldenItem[] | null | undefined;
};

type PlaybookItem = {
  id: string;
  icon: typeof Target;
  accent: string;
  title: string;
  body: string;
  action: string;
  href: string;
};

function buildPlaybook(input: LiveCoachInput): PlaybookItem[] {
  const items: PlaybookItem[] = [];
  const current = input.skillRadar?.current;

  if (current) {
    const rows = Object.entries(current)
      .filter(([k, v]) => typeof v === 'number' && !['calls_analyzed', 'computed_at'].includes(k))
      .map(([key, value]) => ({ key, score: capSkillScore(Number(value)) }))
      .sort((a, b) => a.score - b.score);
    const weakest = rows[0];
    if (weakest) {
      const meta = skillMeta(weakest.key);
      items.push({
        id: 'weakest-skill',
        icon: Target,
        accent: 'border-amber-500/25 bg-amber-500/8',
        title: `Level up: ${meta.name}`,
        body: `${meta.fix} Your ${meta.name.toLowerCase()} sits at ${weakest.score} right now.`,
        action: 'Practice this skill',
        href: '/training',
      });
    }
    const strongest = rows[rows.length - 1];
    if (strongest && strongest.score >= 60) {
      const meta = skillMeta(strongest.key);
      items.push({
        id: 'strength',
        icon: Trophy,
        accent: 'border-emerald-500/25 bg-emerald-500/8',
        title: `Weapon: ${meta.name}`,
        body: meta.win,
        action: 'Use it on your next call',
        href: '/training',
      });
    }
  }

  const topObj = input.objections?.[0];
  if (topObj) {
    items.push({
      id: 'objection',
      icon: Flame,
      accent: 'border-red-400/20 bg-red-400/6',
      title: 'Deal blocker spotted',
      body: `"${topObj.text.slice(0, 80)}${topObj.text.length > 80 ? '…' : ''}" keeps showing up when scores dip. Drill it.`,
      action: 'Run objection reps',
      href: '/training',
    });
  }

  const voice = input.callProfile?.voice;
  const voiceFix = voice?.top_improvements?.[0];
  if (voiceFix) {
    items.push({
      id: 'voice',
      icon: Mic,
      accent: 'border-violet-500/25 bg-violet-500/8',
      title: 'Voice upgrade',
      body: voiceFix,
      action: 'Jump into voice practice',
      href: '/training',
    });
  }

  const tp = input.weekly?.time_pattern;
  if (tp?.best_day && !isUiEmDash(tp.best_day)) {
    items.push({
      id: 'timing',
      icon: Sparkles,
      accent: 'border-[color:var(--blue)]/25 bg-[color:var(--blue)]/6',
      title: `Power hour: ${tp.best_day}`,
      body: `You score best around ${tp.best_hour_range}. Block practice then and ride the momentum.`,
      action: 'Schedule a rep now',
      href: '/training',
    });
  }

  const declining = input.weekly?.skill_trends?.find((t) => t.trend === 'declining');
  if (declining) {
    const meta = skillMeta(declining.skill_name);
    items.push({
      id: 'declining',
      icon: Lightbulb,
      accent: 'border-amber-500/20 bg-amber-500/6',
      title: `${meta.name} slipped`,
      body: `${meta.fix} Down ${Math.abs(Math.round(declining.delta))} pts vs last week.`,
      action: 'Get it back',
      href: '/training',
    });
  }

  const topStrength = input.strengths?.[0];
  if (topStrength && items.length < 5) {
    items.push({
      id: 'golden',
      icon: Trophy,
      accent: 'border-emerald-500/20 bg-emerald-500/6',
      title: 'Keep doing this',
      body: topStrength.title,
      action: 'Double down',
      href: '/training',
    });
  }

  if (items.length === 0) {
    items.push({
      id: 'start',
      icon: Play,
      accent: 'border-[color:var(--blue)]/25 bg-[color:var(--blue)]/6',
      title: 'Your playbook is loading…',
      body: 'Run one scored practice call and we will tell you exactly what to fix and what to flex.',
      action: 'Start first session',
      href: '/training',
    });
  }

  return items.slice(0, 5);
}

export function RepLiveCoachStrip({ input }: { input: LiveCoachInput }) {
  const items = useMemo(() => buildPlaybook(input), [input]);
  const [active, setActive] = useState(0);
  const current = items[active] ?? items[0];
  const Icon = current.icon;

  const headlineScore = input.skillRadar?.current
    ? (() => {
        const rows = Object.entries(input.skillRadar!.current!)
          .filter(([k, v]) => typeof v === 'number' && !['calls_analyzed', 'computed_at'].includes(k))
          .map(([, v]) => capSkillScore(Number(v)));
        if (!rows.length) return null;
        return Math.round(rows.reduce((a, b) => a + b, 0) / rows.length);
      })()
    : null;

  const vibe = headlineScore != null ? scoreVibe(headlineScore) : null;

  return (
    <section
      aria-label="Live deal coach"
      className="overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-gradient-to-br from-[color:var(--blue)]/10 via-[color:var(--s3)] to-[color:var(--s3)] shadow-[0_4px_24px_rgba(0,0,0,0.28)]"
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-stretch sm:gap-5 sm:p-6">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[color:var(--blue)]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[color:var(--blue)]">
              Live coach
            </span>
            {vibe ? (
              <span className={cn('text-[11px] font-semibold', vibe.className)}>
                {vibe.label}
                {headlineScore != null ? ` · ${headlineScore} avg` : ''}
              </span>
            ) : null}
          </div>
          <h2 className="text-[clamp(1.1rem,2.2vw,1.35rem)] font-bold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
            What to fix to close more deals
          </h2>
          <p className="max-w-[48ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
            Pulled from your real scores, objections, and voice data. Tap a card for your next move.
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActive(i)}
                className={cn(
                  'rounded-full px-3 py-1.5 text-[11px] font-semibold transition-all',
                  i === active
                    ? 'bg-[color:var(--blue)] text-white shadow-[0_2px_12px_rgba(79,142,247,0.35)]'
                    : 'bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s2)]/80 hover:text-[color:var(--t1)]',
                )}
              >
                {item.title.split(':')[0]}
              </button>
            ))}
          </div>
        </div>

        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col justify-between rounded-xl border p-4 sm:max-w-[min(100%,22rem)]',
            current.accent,
          )}
        >
          <div>
            <div className="mb-2 flex items-center gap-2">
              <Icon className="size-4 shrink-0 text-[color:var(--t1)]" aria-hidden />
              <p className="text-[14px] font-semibold leading-snug text-[color:var(--t1)]">{current.title}</p>
            </div>
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{current.body}</p>
          </div>
          <Link
            href={current.href}
            className="mt-4 inline-flex h-9 w-fit items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[12px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
          >
            {current.action}
            <ChevronRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
