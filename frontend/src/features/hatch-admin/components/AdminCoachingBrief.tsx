'use client';

import { useRouter } from 'next/navigation';
import { ArrowRight, Layers, Sparkles } from 'lucide-react';
import {
  HATCH_COMMAND_KPI_TILE_CLASS,
  HATCH_COURSE_HUB_SHELF_CLASS,
  HATCH_NESTED_INSET_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import type { CoachingBriefBlock, CoachingSignal } from '@/features/hatch-admin/types/commandCenterTypes';
import { ProgramSnapshotGrid } from '@/features/hatch-admin/components/ProgramSnapshotGrid';
import { cn } from '@/lib/utils';

export type AdminCoachingBriefProps = {
  dashboard: EnhancedDashboardData;
  coaching_brief: CoachingBriefBlock;
  /** Average cohort completion across assigned modules / tracks */
  cohort_course_progress_pct: number;
  sessions_this_week: number;
  published_modules: number;
  signals: CoachingSignal[];
  /** Enterprise command center: program map + softer chrome */
  showProgramMap?: boolean;
};

export function AdminCoachingBrief({
  dashboard,
  coaching_brief,
  cohort_course_progress_pct,
  sessions_this_week,
  published_modules,
  signals,
  showProgramMap = false,
}: AdminCoachingBriefProps) {
  const router = useRouter();
  const kpiTile = cn(
    HATCH_COMMAND_KPI_TILE_CLASS,
    showProgramMap &&
      'border-white/[0.06] shadow-none ring-0 dark:border-white/[0.06] dark:shadow-none dark:ring-0 dark:hover:border-white/[0.09]',
  );

  return (
    <section
      className={cn(
        HATCH_COURSE_HUB_SHELF_CLASS,
        'border-0 p-0 shadow-elevated ring-0',
        showProgramMap &&
          'border border-white/[0.05] shadow-none ring-0 dark:border-white/[0.05] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]',
      )}
    >
      <div className="px-5 py-5 sm:px-6">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Overview</p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight text-zinc-50 sm:text-xl">Program overview</h2>
        <p className="mt-2 text-base font-semibold leading-snug text-zinc-100">{coaching_brief.title}</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400 line-clamp-2">{coaching_brief.body}</p>
      </div>

      <div className="space-y-5 px-5 pb-6 pt-5 sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className={cn(kpiTile, 'border-l-2 border-l-emerald-400/50')}>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Course progress</p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-emerald-300">
              {cohort_course_progress_pct > 0 ? `${cohort_course_progress_pct}%` : '—'}
            </p>
            <p className="mt-2 text-[11px] leading-snug text-zinc-500">
              Average completion across assigned modules for enrolled learners
            </p>
          </div>
          <div className={cn(kpiTile, 'border-l-2 border-l-sky-400/50')}>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">This week</p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-sky-200">{sessions_this_week}</p>
            <p className="mt-2 text-[11px] leading-snug text-zinc-500">Module touches, sims, and scored check-ins</p>
          </div>
          <div className={cn(kpiTile, 'border-l-2 border-l-rose-400/50')}>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">Training modules</p>
            <p className="mt-1 text-3xl font-bold tabular-nums tracking-tight text-rose-200">{published_modules}</p>
            <p className="mt-2 text-[11px] leading-snug text-zinc-500">Published modules in your active program</p>
          </div>
        </div>

        {showProgramMap ? (
          <div className="rounded-xl border border-white/[0.05] bg-zinc-950/20 px-4 py-4 dark:bg-black/15">
            <ProgramSnapshotGrid dashboard={dashboard} />
          </div>
        ) : null}

        <div>
          <p className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-nestAccent" aria-hidden />
            Signals
          </p>
          <ul className="space-y-2.5">
            {signals.map((s, i) => (
              <li
                key={`${s.label}-${i}`}
                className={cn(HATCH_NESTED_INSET_TILE_CLASS, 'flex gap-3 px-3 py-2.5 text-[13px] leading-snug')}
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
