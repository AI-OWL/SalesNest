'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronDown, ChevronRight, Lock, Mic } from 'lucide-react';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import {
  ModuleArt,
  moduleArtBgStyle,
  resolveModuleArtMeta,
} from '@/features/home/SalesRepHomeDashboard';
import { Skeleton } from '@/components/ui/skeleton';
import {
  firstActiveModuleId,
  getLearnerOutlineLessonAccess,
  isModuleUnlocked,
} from '@/features/hatch-learning/sequentialAccess';
import {
  getCompletedBlocks,
  getModuleFlowBlockId,
} from '@/features/hatch-course-rooms/progressStorage';
import { buildVisibleLessons, lessonOutlineTitle } from '@/lib/curriculum/visibleLessons';
import { cn } from '@/lib/utils';
import type { ContentBlockType, ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api';
import { getModule } from '@/features/hatch-learning/api';
import { resolveLearnerLessonProgressDisplay } from '@/features/home/repHomeLessonProgress';
import { Button } from '@/components/ui/button';

function formatPracticeTime(seconds: number): string {
  if (!seconds || seconds < 1) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h >= 1) return `${h}h ${m}m`;
  if (m >= 1) return `${m} min`;
  return '< 1 min';
}

function blockTypeLabel(t: ContentBlockType): string {
  const map: Partial<Record<ContentBlockType, string>> = {
    reading: 'Reading',
    read: 'Reading',
    intro: 'Intro',
    module_intro: 'Intro',
    inline_quiz: 'Quiz',
    quiz: 'Quiz',
    inline_call: 'Practice call',
    interactive_call: 'Practice call',
    arena_call: 'Practice',
    reflection: 'Reflection',
    debrief: 'Debrief',
    checkpoint: 'Checkpoint',
    key_takeaway: 'Takeaway',
    game_plan: 'Plan',
    concept: 'Concept',
    quick_answer: 'Check-in',
    flashcard: 'Cards',
    roleplay: 'Roleplay',
    good_bad: 'Examples',
    icp_profile_highlight: 'ICP',
    signal_match: 'Signals',
    phrase_picker: 'Phrases',
    activity_personality_jukebox: 'Activity',
    activity_iceberg_dig: 'Activity',
    activity_push_or_pause: 'Activity',
    activity_wire_tap: 'Activity',
    activity_conversation_mix: 'Activity',
    read_personality_types: 'Reading',
    note_icp_verify: 'Notes',
    note_personality_adapt: 'Notes',
  };
  return map[t] ?? t.replace(/_/g, ' ');
}

function isPracticeBlock(t: ContentBlockType): boolean {
  return (
    t === 'inline_call' ||
    t === 'interactive_call' ||
    t === 'arena_call' ||
    t === 'roleplay'
  );
}

const LONG_LESSON_TITLE = 56;

/** Short headline + optional detail aligned with library curriculum titles. */
function lessonLabels(
  block: { block_type: ContentBlockType; title?: string | null },
  lessonIndex: number,
): { headline: string; detail?: string; typeLabel: string } {
  const typeLabel = blockTypeLabel(block.block_type);
  const headline = lessonOutlineTitle(block, lessonIndex - 1);
  const titled = typeof block.title === 'string' ? block.title.trim() : '';
  if (titled && titled.length > LONG_LESSON_TITLE) {
    return { headline: `Lesson ${lessonIndex}`, detail: titled, typeLabel };
  }
  return { headline, typeLabel };
}

/** Muted hierarchy — avoids harsh full `--t1` on large dark surfaces. */
const TXT = {
  title: 'text-[color:var(--t1)]',
  sectionTitle: 'text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]',
  heading: 'text-[color:color-mix(in_oklab,var(--t1)_76%,var(--t2))]',
  body: 'text-[color:color-mix(in_oklab,var(--t1)_50%,var(--t2))]',
  description: 'text-[13px] leading-[1.6] text-[color:color-mix(in_oklab,var(--t2)_92%,var(--t3))]',
  descriptionLabel:
    'text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:color-mix(in_oklab,var(--t2)_65%,var(--t3))]',
  meta: 'text-[color:var(--t2)]',
  sectionMeta: 'text-[12px] text-[color:color-mix(in_oklab,var(--t2)_85%,var(--t3))]',
  subtle: 'text-[color:color-mix(in_oklab,var(--t2)_55%,var(--t3))]',
  lesson: 'text-[color:color-mix(in_oklab,var(--t1)_62%,var(--t2))]',
  lessonHover: 'group-hover:text-[color:color-mix(in_oklab,var(--t1)_82%,var(--t2))]',
  icon: 'text-[color:color-mix(in_oklab,var(--t2)_45%,var(--t3))]',
} as const;

export type HatchLearnOpenModuleOptions = {
  blockId?: string;
  focus?: 'voice';
};

const PANEL = cn(
  WORKSPACE_CARD_CLASS,
  'shadow-[0_18px_42px_-28px_rgba(0,0,0,0.5)] dark:shadow-[0_18px_42px_-28px_rgba(0,0,0,0.72)]',
);

function StatChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[12px] font-medium text-[color:var(--t2)] ring-1 ring-inset ring-white/[0.04]">
      {label}
    </span>
  );
}

function SectionStatusBadge({
  done,
  inProgress,
  locked,
}: {
  done: boolean;
  inProgress: boolean;
  locked: boolean;
}) {
  if (done) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400/90 ring-1 ring-inset ring-emerald-500/20">
        <Check className="size-3" aria-hidden />
        Complete
      </span>
    );
  }
  if (inProgress) {
    return (
      <span className="rounded-full bg-[color:var(--blue)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--blue)] ring-1 ring-inset ring-[color:var(--blue)]/25">
        In progress
      </span>
    );
  }
  if (locked) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-[color:var(--s2)] px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--t3)] ring-1 ring-inset ring-white/[0.06]">
        <Lock className="size-3" aria-hidden />
        Locked
      </span>
    );
  }
  return null;
}

function moduleArtMeta(mod: ModuleSummary) {
  return resolveModuleArtMeta(mod.order_index);
}

function moduleVisualStatus(
  mod: ModuleSummary,
  modules: ModuleSummary[],
): 'completed' | 'active' | 'locked' {
  if (mod.progress_status === 'completed') return 'completed';
  if (!isModuleUnlocked(mod, modules)) return 'locked';
  if (mod.progress_status === 'in_progress') return 'active';
  const next = modules.find((m) => m.progress_status !== 'completed');
  if (next?.id === mod.id) return 'active';
  return 'locked';
}

export type HatchLearnCourseLandingProps = {
  progress: ProgressOverview;
  modules: ModuleSummary[];
  onOpenModule: (moduleId: string, opts?: HatchLearnOpenModuleOptions) => void;
  initialExpandedModuleId?: string | null;
  /** When set, shows a compact back link above the hero card. */
  backHref?: string;
};

export function HatchLearnCourseLanding({
  progress,
  modules,
  onOpenModule,
  initialExpandedModuleId = null,
  backHref,
}: HatchLearnCourseLandingProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const didInitExpand = useRef(false);

  useEffect(() => {
    if (initialExpandedModuleId && modules.some((m) => m.id === initialExpandedModuleId)) {
      setExpandedIds(new Set([initialExpandedModuleId]));
      didInitExpand.current = true;
      return;
    }
    if (didInitExpand.current || modules.length === 0) return;
    const next =
      modules.find((m) => m.progress_status !== 'completed')?.id ?? modules[0]?.id ?? null;
    if (next) setExpandedIds(new Set([next]));
    didInitExpand.current = true;
  }, [modules, initialExpandedModuleId]);

  useEffect(() => {
    if (!initialExpandedModuleId) return;
    const id = `hatch-section-${initialExpandedModuleId}`;
    const t = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(t);
  }, [initialExpandedModuleId, expandedIds]);

  const toggle = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const expandAll = useCallback(() => {
    setExpandedIds(new Set(modules.map((m) => m.id)));
  }, [modules]);

  const collapseAll = useCallback(() => {
    setExpandedIds(new Set());
  }, []);

  const totalLessons = useMemo(
    () => modules.reduce((acc, m) => acc + (m.blocks_total ?? 0), 0),
    [modules],
  );

  const startModuleId = useMemo(() => firstActiveModuleId(modules), [modules]);

  const moduleQueries = useQueries({
    queries: modules.map((m) => ({
      queryKey: ['hatch-learn-module-outline', m.id],
      queryFn: async () => {
        const res = await getModule(m.id);
        if (res.error || res.data == null) throw new Error(res.error || 'Could not load section');
        return res.data;
      },
      enabled: expandedIds.has(m.id),
      staleTime: 120_000,
    })),
  });

  const idToQuery = useMemo(() => {
    const map = new Map<string, (typeof moduleQueries)[number]>();
    modules.forEach((m, i) => map.set(m.id, moduleQueries[i]));
    return map;
  }, [modules, moduleQueries]);

  const courseDesc = progress.course_description?.trim() ?? '';
  const practicedLabel = formatPracticeTime(progress.total_time_spent_seconds);
  const hasPracticeTime = practicedLabel !== '—';
  const focusedModule = initialExpandedModuleId
    ? modules.find((m) => m.id === initialExpandedModuleId)
    : null;
  const [lessonProgressTick, setLessonProgressTick] = useState(0);
  useEffect(() => {
    const bump = () => setLessonProgressTick((t) => t + 1);
    window.addEventListener('focus', bump);
    document.addEventListener('visibilitychange', bump);
    return () => {
      window.removeEventListener('focus', bump);
      document.removeEventListener('visibilitychange', bump);
    };
  }, []);

  const lessonProgress = useMemo(() => {
    // Re-read localStorage-backed lesson progress after focus/visibility bumps.
    void lessonProgressTick;
    return resolveLearnerLessonProgressDisplay({
      courseId: progress.course_id,
      outlineModules: [],
      progressModules: modules,
      enrollmentStatus: progress.status,
      completedAt: progress.completed_at,
    });
  }, [progress.course_id, progress.status, progress.completed_at, modules, lessonProgressTick]);
  const progressPct = lessonProgress.pct;

  return (
    <div
      className={cn(
        'sn-dashboard-readable mx-auto w-full max-w-[min(100%,72rem)] pb-16',
        '[font-family:var(--font-inter),ui-sans-serif,system-ui,sans-serif]',
      )}
    >
      {backHref ? (
        <nav className="mb-5 flex flex-wrap items-center gap-2 text-[12px]" aria-label="Breadcrumb">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Course map
          </Link>
          <span className="text-[color:var(--t3)]" aria-hidden>
            /
          </span>
          <span className="font-medium text-[color:var(--t1)] line-clamp-1">{progress.course_title}</span>
        </nav>
      ) : null}

      <header className={cn(PANEL, 'overflow-hidden p-6 sm:p-8')}>
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-[color:var(--blue)]">
          Course overview
        </p>
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-5">
            <h1 className="text-balance text-[clamp(1.5rem,3vw,2rem)] font-semibold leading-[1.12] tracking-[-0.035em] text-[color:var(--t1)]">
              {progress.course_title}
            </h1>

            {courseDesc ? (
              <div className="max-w-[42rem] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-4 py-3.5">
                <p className={cn('mb-1.5', TXT.descriptionLabel)}>About this course</p>
                <p className={cn('text-[14px] leading-relaxed', TXT.description)}>{courseDesc}</p>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <StatChip label={`${modules.length} sections`} />
              {totalLessons > 0 ? <StatChip label={`${totalLessons} lessons`} /> : null}
              <StatChip
                label={
                  lessonProgress.totalLessons > 0
                    ? `${lessonProgress.completedLessons} of ${lessonProgress.totalLessons} lessons`
                    : `${progress.completed_modules} of ${progress.total_modules} modules`
                }
              />
              {hasPracticeTime ? <StatChip label={`${practicedLabel} practiced`} /> : null}
            </div>
          </div>

          <div className="w-full shrink-0 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 lg:w-[min(100%,280px)]">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                  Your progress
                </p>
                <p className="mt-1 text-[15px] font-medium text-[color:var(--t1)]">
                  {lessonProgress.totalLessons > 0
                    ? `${lessonProgress.completedLessons} of ${lessonProgress.totalLessons} lessons`
                    : `${lessonProgress.completedModules} of ${lessonProgress.totalModules} modules`}
                </p>
                <p className="mt-1 text-[28px] font-semibold tabular-nums leading-none tracking-[-0.04em] text-[color:var(--blue)]">
                  {progressPct}
                  <span className="text-[16px] text-[color:var(--t3)]">%</span>
                </p>
              </div>
              <div
                className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[color:var(--s4)]"
                aria-hidden
              >
                <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r="15.5"
                    fill="none"
                    stroke="color-mix(in oklab, var(--blue) 18%, transparent)"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15.5"
                    fill="none"
                    stroke="var(--blue)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeDasharray={`${progressPct} 100`}
                    pathLength={100}
                  />
                </svg>
              </div>
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {startModuleId ? (
              <Button
                type="button"
                size="lg"
                className="mt-5 h-11 w-full rounded-xl bg-[color:var(--blue)] text-[14px] font-semibold text-white shadow-[0_8px_24px_-8px_color-mix(in_oklab,var(--blue)_55%,transparent)] hover:bg-[color:var(--blue-h)]"
                onClick={() => onOpenModule(startModuleId)}
              >
                {progressPct > 0 ? 'Continue course' : 'Start course'}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {focusedModule ? (
        <p className="mt-6 text-[13px] text-[color:var(--t2)]">
          Viewing section{' '}
          <span className="font-semibold text-[color:var(--t1)]">{focusedModule.title}</span>
          {' — '}open a lesson below or start practice when ready.
        </p>
      ) : null}

      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
              Curriculum
            </p>
            <h2 className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Sections & lessons
            </h2>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:border-[color:var(--bb)]"
              onClick={expandAll}
            >
              Expand all
            </button>
            <button
              type="button"
              className="rounded-lg border border-[color:var(--line2)] bg-transparent px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              onClick={collapseAll}
            >
              Collapse all
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {modules.map((mod, idx) => {
            const open = expandedIds.has(mod.id);
            const q = idToQuery.get(mod.id);
            const blocks = q?.data?.content_blocks
              ? [...q.data.content_blocks].sort((a, b) => a.order_index - b.order_index)
              : [];
            const visibleLessons = buildVisibleLessons(blocks);
            const sectionLessons = visibleLessons.length || mod.blocks_total || 0;
            const done = mod.progress_status === 'completed';
            const inProgress = mod.progress_status === 'in_progress';
            const sectionUnlocked = isModuleUnlocked(mod, modules);
            // Re-read local lesson progress when the window regains focus.
            void lessonProgressTick;
            const localCompleted = new Set(getCompletedBlocks(progress.course_id, mod.id));
            for (const b of visibleLessons) {
              if (b.is_completed) localCompleted.add(b.id);
            }
            const currentBlockId = getModuleFlowBlockId(mod.id);
            const lessonAccessFor = (lessonId: string, lessonIndex: number) =>
              getLearnerOutlineLessonAccess({
                lessonId,
                lessonIndex,
                lessons: visibleLessons,
                completedBlockIds: localCompleted,
                currentBlockId,
                apiBlocksCompleted: mod.blocks_completed ?? 0,
                moduleProgressStatus: mod.progress_status,
                moduleUnlocked: sectionUnlocked,
              });
            const voiceUnlocked =
              done ||
              (visibleLessons.length > 0 &&
                visibleLessons.every(
                  (b, i) => lessonAccessFor(b.id, i) === 'completed',
                ));
            const sectionCtaLabel = done ? 'Review' : inProgress ? 'Continue' : 'Start';

            const artMeta = moduleArtMeta(mod);
            const artStatus = moduleVisualStatus(mod, modules);
            const isFocused = initialExpandedModuleId === mod.id;

            return (
              <div
                key={mod.id}
                id={`hatch-section-${mod.id}`}
                className={cn(
                  'scroll-mt-28 overflow-hidden rounded-2xl border transition-shadow',
                  isFocused
                    ? 'border-[color:var(--blue)]/45 bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))] shadow-[0_12px_40px_-20px_color-mix(in_oklab,var(--blue)_40%,transparent)] ring-1 ring-[color:var(--blue)]/30'
                    : 'border-[color:var(--line2)] bg-[color:var(--s3)]',
                )}
              >
                <div className="flex items-stretch gap-0 border-b border-[color:var(--line2)]/80">
                  <button
                    type="button"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                    className={cn(
                      'flex min-w-0 flex-1 items-center gap-4 px-4 py-4 text-left transition-colors sm:px-5',
                      'hover:bg-[color:var(--s2)]/60',
                    )}
                  >
                    <div
                      className="relative h-12 w-[4.5rem] shrink-0 overflow-hidden rounded-lg ring-1 ring-[color:var(--line2)]"
                      style={moduleArtBgStyle(artStatus)}
                    >
                      <div className="absolute inset-0 flex items-center justify-center p-1">
                        <ModuleArt artId={artMeta.artId} status={artStatus} />
                      </div>
                    </div>
                    <ChevronDown
                      className={cn(
                        'size-5 shrink-0 text-[color:var(--t3)] transition-transform duration-200',
                        open && 'rotate-180',
                      )}
                      aria-hidden
                    />
                    <span className="w-6 shrink-0 text-center text-[12px] font-semibold tabular-nums text-[color:var(--t3)]">
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="text-[16px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)]">
                        {mod.title}
                      </span>
                      <span className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--t2)]">
                        <span>{sectionLessons > 0 ? `${sectionLessons} lessons` : 'No lessons yet'}</span>
                        <SectionStatusBadge
                          done={done}
                          inProgress={inProgress}
                          locked={!sectionUnlocked}
                        />
                      </span>
                    </span>
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!sectionUnlocked}
                    className={cn(
                      'my-auto mr-3 shrink-0 rounded-xl px-4 font-semibold',
                      sectionUnlocked
                        ? 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)]'
                        : 'bg-[color:var(--s2)] text-[color:var(--t3)]',
                    )}
                    onClick={() => sectionUnlocked && onOpenModule(mod.id)}
                  >
                    {sectionUnlocked ? sectionCtaLabel : 'Locked'}
                    {sectionUnlocked ? (
                      <ChevronRight className="size-4" aria-hidden />
                    ) : (
                      <Lock className="size-3.5" aria-hidden />
                    )}
                  </Button>
                </div>

                {open ? (
                  <div className="space-y-4 bg-[color:var(--s2)]/40 px-4 py-5 sm:px-6">
                    {mod.description?.trim() ? (
                      <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3.5">
                        <p className={cn('mb-1.5', TXT.descriptionLabel)}>Section overview</p>
                        <p className={cn('text-[14px] leading-relaxed', TXT.description)}>{mod.description.trim()}</p>
                      </div>
                    ) : null}

                    {q?.isPending ? (
                      <div className="space-y-2">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <Skeleton key={i} className="h-14 w-full rounded-xl bg-[color:var(--s3)]" />
                        ))}
                      </div>
                    ) : q?.isError ? (
                      <p className="py-2 text-[14px] text-destructive">Couldn&apos;t load lessons.</p>
                    ) : visibleLessons.length > 0 ? (
                      <div className="overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] shadow-sm">
                        <ul className="divide-y divide-[color:var(--line2)]">
                          {visibleLessons.map((b, lessonIdx) => {
                            const lessonNum = lessonIdx + 1;
                            const access = lessonAccessFor(b.id, lessonIdx);
                            const locked = access === 'locked';
                            const current = access === 'current';
                            const lessonDone = access === 'completed';
                            const { headline, detail, typeLabel } = lessonLabels(
                              b,
                              lessonNum,
                            );
                            const practice = isPracticeBlock(b.block_type);
                            const fullTitle = detail ?? headline;
                            const rowTitle = locked
                              ? 'Complete the previous lesson first'
                              : fullTitle;

                            return (
                              <li key={b.id}>
                                <button
                                  type="button"
                                  title={rowTitle}
                                  disabled={locked || !sectionUnlocked}
                                  onClick={() => {
                                    if (locked || !sectionUnlocked) return;
                                    onOpenModule(mod.id, { blockId: b.id });
                                  }}
                                  className={cn(
                                    'group flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors',
                                    !locked &&
                                      sectionUnlocked &&
                                      'hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,transparent)]',
                                    locked && 'cursor-not-allowed opacity-55',
                                    lessonDone &&
                                      'bg-[color:color-mix(in_oklab,var(--s3)_25%,transparent)]',
                                    current &&
                                      !lessonDone &&
                                      'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_25%,var(--line))]',
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                                      'bg-[color:var(--s3)] text-[11px] font-semibold tabular-nums',
                                      lessonDone
                                        ? 'text-emerald-500/90'
                                        : 'text-[color:color-mix(in_oklab,var(--t2)_80%,var(--t3))]',
                                    )}
                                    aria-hidden
                                  >
                                    {lessonNum}
                                  </span>

                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-start justify-between gap-3">
                                      <span
                                        className={cn(
                                          'text-[14px] font-medium leading-snug',
                                          detail ? TXT.heading : TXT.lesson,
                                          !detail && TXT.lessonHover,
                                        )}
                                      >
                                        {headline}
                                      </span>
                                      <span
                                        className={cn(
                                          'mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em]',
                                          practice
                                            ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:color-mix(in_oklab,var(--blue)_80%,var(--t2))]'
                                            : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                                        )}
                                      >
                                        {typeLabel}
                                      </span>
                                    </span>
                                    {detail ? (
                                      <p
                                        className={cn(
                                          'mt-1.5 text-[13px] leading-[1.45] line-clamp-2',
                                          TXT.meta,
                                        )}
                                      >
                                        {detail}
                                      </p>
                                    ) : null}
                                  </span>

                                  <span className="mt-1 shrink-0">
                                    {lessonDone ? (
                                      <Check className="size-4 text-emerald-500/75" aria-hidden />
                                    ) : locked ? (
                                      <Lock className={cn('size-4', TXT.subtle)} aria-hidden />
                                    ) : (
                                      <ChevronRight
                                        className={cn(
                                          'size-4 opacity-40 transition-opacity group-hover:opacity-75',
                                          TXT.subtle,
                                        )}
                                        aria-hidden
                                      />
                                    )}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s3))] px-4 py-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">
                            Section practice
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!sectionUnlocked || !voiceUnlocked}
                          title={
                            !sectionUnlocked
                              ? 'Complete the previous section first'
                              : !voiceUnlocked
                                ? 'Complete all lessons in this section first'
                                : undefined
                          }
                          onClick={() => {
                            if (!sectionUnlocked || !voiceUnlocked) return;
                            onOpenModule(mod.id, { focus: 'voice' });
                          }}
                          className={cn(
                            'group flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors',
                            sectionUnlocked && voiceUnlocked
                              ? 'hover:bg-[color:color-mix(in_oklab,var(--s3)_55%,transparent)]'
                              : 'cursor-not-allowed opacity-55',
                          )}
                        >
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]">
                            <Mic
                              className="size-4 text-[color:color-mix(in_oklab,var(--blue)_80%,var(--t2))]"
                              aria-hidden
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn('text-[14px] font-medium', TXT.heading, TXT.lessonHover)}>
                              Voice training
                            </span>
                            <p className={cn('mt-0.5 text-[12px]', TXT.meta)}>
                              Practice what you learned in this section
                            </p>
                          </span>
                          {sectionUnlocked && voiceUnlocked ? (
                            <ChevronRight
                              className={cn('size-4 shrink-0 opacity-40 group-hover:opacity-75', TXT.subtle)}
                              aria-hidden
                            />
                          ) : (
                            <Lock className={cn('size-4 shrink-0', TXT.subtle)} aria-hidden />
                          )}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!sectionUnlocked}
                        onClick={() => sectionUnlocked && onOpenModule(mod.id, { focus: 'voice' })}
                        className={cn(
                          'text-[14px] font-medium',
                          sectionUnlocked
                            ? 'text-[color:var(--blue)] hover:underline'
                            : 'cursor-not-allowed text-[color:var(--t3)]',
                        )}
                      >
                        Open voice training
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
