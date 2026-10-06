'use client';

import { useRouter } from 'next/navigation';
import { ArrowRight, Layers, Sparkles } from 'lucide-react';
import {
  HATCH_COMMAND_KPI_TILE_CLASS,
  HATCH_COURSE_HUB_SHELF_CLASS,
  HATCH_NESTED_INSET_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens';
import type { CoachingBriefBlock, CoachingSignal } from '@/features/hatch-admin/types/commandCenterTypes';
import { getComparisonText, READINESS_TARGET_PCT, wording } from '@/lib/wording';
import { cn } from '@/lib/utils';

export type AdminCoachingBriefProps = {
  coaching_brief: CoachingBriefBlock;
  /** Average cohort completion across assigned modules / tracks */
  cohort_course_progress_pct: number;
  sessions_this_week: number;
  published_modules: number;
  signals: CoachingSignal[];
};

export function AdminCoachingBrief({
  coaching_brief,
  cohort_course_progress_pct,
  sessions_this_week,
  published_modules,
  signals,
}: AdminCoachingBriefProps) {
  const router = useRouter();
  const kpiTile = HATCH_COMMAND_KPI_TILE_CLASS;

  return (
    <section className={cn(HATCH_COURSE_HUB_SHELF_CLASS, 'border-0 p-0 shadow-elevated ring-0')}>
      <div className="px-5 py-5 sm:px-6">
        <p className="text-sn-xs font-bold uppercase tracking-[0.2em] text-zinc-500">Overview</p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-zinc-50 sm:text-xl">Program overview</h2>
        <p className="mt-2 text-base font-semibold leading-snug text-zinc-100">{coaching_brief.title}</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400 line-clamp-2">{coaching_brief.body}</p>
      </div>

      <div className="space-y-5 px-5 pb-6 pt-0 sm:px-6 sm:pt-0">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={cn(kpiTile, 'border-l-2 border-l-emerald-400/50')}>
            <p className="text-sn-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
              {wording.manager.screens.hatch.teamReadiness}
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-emerald-300">
              {published_modules === 0 && cohort_course_progress_pct === 0 ? '—' : `${cohort_course_progress_pct}%`}
            </p>
            <p className="mt-2 text-sn-xs leading-snug text-zinc-500">
              {published_modules === 0 && cohort_course_progress_pct === 0
                ? 'Still gathering data, not yet scored'
                : getComparisonText({
                    current: cohort_course_progress_pct,
                    target: READINESS_TARGET_PCT,
                    unit: '%',
                    audience: 'manager',
                  })}
            </p>
          </div>
          <div className={cn(kpiTile, 'border-l-2 border-l-sky-400/50')}>
            <p className="text-sn-xs font-bold uppercase tracking-[0.18em] text-zinc-500">This week</p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-sky-200">{sessions_this_week}</p>
            <p className="mt-2 text-sn-xs leading-snug text-zinc-500">Module touches, sims, and scored check ins</p>
          </div>
          <div className={cn(kpiTile, 'border-l-2 border-l-rose-400/50')}>
            <p className="text-sn-xs font-bold uppercase tracking-[0.18em] text-zinc-500">Training modules</p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-rose-200">{published_modules}</p>
            <p className="mt-2 text-sn-xs leading-snug text-zinc-500">Modules in your active program</p>
          </div>
        </div>

        <div>
          <p className="mb-3 flex items-center gap-2 text-sn-xs font-semibold uppercase tracking-wide text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-nestAccent" aria-hidden />
            Signals
          </p>
          <ul className="space-y-2.5">
            {signals.map((s, i) => (
              <li
                key={`${s.label}-${i}`}
                className={cn(HATCH_NESTED_INSET_TILE_CLASS, 'flex gap-3 px-3 py-2.5 text-sn-sm leading-snug')}
              >
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full shadow-sm" style={{ background: s.color }} aria-hidden />
                <span className="min-w-0 flex-1 text-zinc-400">
                  <span className="font-semibold text-zinc-100">{s.label}</span>{' '}
                  <span className="line-clamp-2">{s.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          onClick={() => router.push('/hatch/training-hub')}
          className={cn(
            'group flex w-full items-center justify-between gap-3 rounded-xl border border-nestAccent/30 bg-gradient-to-r from-nestAccent/[0.14] via-nestAccent/[0.06] to-transparent px-4 py-3.5 text-left transition-all hover:border-nestAccent/45 hover:from-nestAccent/[0.2]',
          )}
        >
          <span className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nestAccent/20 ring-1 ring-nestAccent/25">
              <Layers className="h-4 w-4 text-nestAccent" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-zinc-50">Open training workspace</span>
              <span className="block truncate text-xs text-zinc-500">
                Assign paths, watch module progress, and keep onboarding on schedule.
              </span>
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-zinc-500 transition-transform group-hover:translate-x-0.5 group-hover:text-nestAccent" aria-hidden />
        </button>
      </div>
    </section>
  );
}
