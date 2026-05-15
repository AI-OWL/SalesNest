'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronDown, ChevronRight, Lock, Mic, Play } from 'lucide-react';
import {
  allLessonsComplete,
  firstActiveModuleId,
  getLessonAccess,
  isModuleUnlocked,
  isVoiceTrainingUnlocked,
  sortBlocks,
} from '@/features/hatch-learning/sequentialAccess';
import { cn } from '@/lib/utils';
import type { ContentBlockType, ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api';
import { getModule } from '@/features/hatch-learning/api';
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
    activity_dressing_room: 'Activity',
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

/** Short headline + optional detail so long prompt-style titles don’t blur together. */
function lessonLabels(
  title: string | null,
  blockType: ContentBlockType,
  lessonIndex: number,
): { headline: string; detail?: string; typeLabel: string } {
  const typeLabel = blockTypeLabel(blockType);
  const raw = title?.trim() ?? '';

  if (!raw) {
    return { headline: `${typeLabel} · ${lessonIndex}`, typeLabel };
  }

  if (raw.length > LONG_LESSON_TITLE) {
    return {
      headline: `Lesson ${lessonIndex}`,
      detail: raw,
      typeLabel,
    };
  }

  return { headline: raw, typeLabel };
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

function StatChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-md border border-[color:var(--line)] bg-[color:var(--s3)] px-2.5 py-1 text-[12px] font-medium text-[color:var(--t2)]">
      {label}
    </span>
  );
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

  return (
    <div className="mx-auto w-full max-w-[min(100%,76rem)] pb-20">
      {backHref ? (
        <Link
          href={backHref}
          className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:color-mix(in_oklab,var(--t1)_65%,var(--t2))]"
        >
          <ArrowLeft className="size-3.5" aria-hidden />
          Back to course map
        </Link>
      ) : null}

      <header className="rounded-2xl border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s2)_30%,transparent)] p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <div className="min-w-0 flex-1 space-y-5">
            <h1
              className={cn(
                'text-[28px] font-semibold leading-[1.15] tracking-[-0.03em] sm:text-[32px]',
                TXT.title,
              )}
            >
              {progress.course_title}
            </h1>

            {courseDesc ? (
              <div className="max-w-[42rem] border-t border-[color:var(--line)] pt-4">
                <p className={cn('mb-2', TXT.descriptionLabel)}>About this course</p>
                <p className={cn('line-clamp-3', TXT.description)}>{courseDesc}</p>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <StatChip label={`${modules.length} sections`} />
              {totalLessons > 0 ? <StatChip label={`${totalLessons} lessons`} /> : null}
              <StatChip
                label={`${progress.completed_modules} of ${progress.total_modules} complete`}
              />
              {hasPracticeTime ? <StatChip label={`${practicedLabel} practiced`} /> : null}
            </div>
          </div>

          <div className="w-full shrink-0 space-y-3 lg:w-[min(100%,260px)]">
            <div className="flex items-center justify-between gap-3 text-[12px]">
              <span className={cn('font-medium', TXT.meta)}>Progress</span>
              <span className={cn('tabular-nums font-semibold', TXT.heading)}>
                {progress.progress_percent}%
              </span>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progress.progress_percent))}%` }}
              />
            </div>
            {startModuleId ? (
              <Button
                type="button"
                size="lg"
                className="h-11 w-full rounded-lg bg-[color:var(--blue)] text-[14px] font-semibold text-white hover:bg-[color:var(--blue-h)]"
                onClick={() => onOpenModule(startModuleId)}
              >
                {progress.progress_percent > 0 ? 'Continue' : 'Start course'}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Curriculum */}
      <section className="pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line)] pb-4">
          <h2 className={cn('text-[17px] font-semibold', TXT.heading)}>Curriculum</h2>
          <div className="flex gap-5 text-[13px] font-medium">
            <button
              type="button"
              className="text-[color:color-mix(in_oklab,var(--blue)_85%,var(--t2))] transition-colors hover:text-[color:var(--blue)]"
              onClick={expandAll}
            >
              Expand all
            </button>
            <button
              type="button"
              className={cn(TXT.subtle, 'transition-colors hover:text-[color:color-mix(in_oklab,var(--t1)_65%,var(--t2))]')}
              onClick={collapseAll}
            >
              Collapse all
            </button>
          </div>
        </div>

        <div className="mt-1">
          {modules.map((mod, idx) => {
            const open = expandedIds.has(mod.id);
            const q = idToQuery.get(mod.id);
            const blocks = q?.data?.content_blocks
              ? [...q.data.content_blocks].sort((a, b) => a.order_index - b.order_index)
              : [];
            const sectionLessons = mod.blocks_total ?? blocks.length ?? 0;
            const done = mod.progress_status === 'completed';
            const inProgress = mod.progress_status === 'in_progress';
            const sectionUnlocked = isModuleUnlocked(mod, modules);
            const sortedBlocks = sortBlocks(blocks);
            const voiceUnlocked = isVoiceTrainingUnlocked(sortedBlocks);

            return (
              <div
                key={mod.id}
                id={`hatch-section-${mod.id}`}
                className="scroll-mt-24 border-b border-[color:var(--line)] last:border-b-0"
              >
                <div className="flex items-stretch gap-0">
                  <button
                    type="button"
                    onClick={() => toggle(mod.id)}
                    aria-expanded={open}
                    className={cn(
                      'flex min-w-0 flex-1 items-center gap-4 py-5 pr-2 text-left transition-colors',
                      'hover:bg-[color:color-mix(in_oklab,var(--s2)_35%,transparent)]',
                    )}
                  >
                    <ChevronDown
                      className={cn('size-5 shrink-0 transition-transform duration-200', TXT.subtle, open && 'rotate-180')}
                      aria-hidden
                    />
                    <span className={cn('w-7 shrink-0 text-[13px] font-medium tabular-nums', TXT.subtle)}>
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={TXT.sectionTitle}>{mod.title}</span>
                      <span className={cn('mt-1.5 flex flex-wrap items-center gap-2', TXT.sectionMeta)}>
                        <span>{sectionLessons > 0 ? `${sectionLessons} lessons` : 'No lessons yet'}</span>
                        {done ? (
                          <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-500/80">
                            Complete
                          </span>
                        ) : inProgress ? (
                          <span className="rounded-md bg-[color:var(--blue)]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[color:color-mix(in_oklab,var(--blue)_80%,var(--t2))]">
                            In progress
                          </span>
                        ) : !sectionUnlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">
                            <Lock className="size-3" aria-hidden />
                            Locked
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!sectionUnlocked}
                    className={cn(
                      'my-auto mr-1 shrink-0 rounded-lg text-[13px] font-medium',
                      sectionUnlocked
                        ? 'text-[color:color-mix(in_oklab,var(--blue)_85%,var(--t2))] hover:bg-[color:color-mix(in_oklab,var(--s2)_60%,transparent)] hover:text-[color:var(--blue)]'
                        : 'cursor-not-allowed text-[color:var(--t3)] opacity-60',
                    )}
                    onClick={() => sectionUnlocked && onOpenModule(mod.id)}
                  >
                    {sectionUnlocked ? 'Open' : 'Locked'}
                    {sectionUnlocked ? (
                      <ChevronRight className="size-4" aria-hidden />
                    ) : (
                      <Lock className="size-3.5" aria-hidden />
                    )}
                  </Button>
                </div>

                {open ? (
                  <div className="space-y-5 pb-6 pl-[4.25rem] pr-2 sm:pl-16">
                    {mod.description?.trim() ? (
                      <div className="max-w-[48rem] rounded-lg border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s2)_40%,transparent)] px-4 py-3.5">
                        <p className={cn('mb-2', TXT.descriptionLabel)}>Section overview</p>
                        <p className={cn('line-clamp-4', TXT.description)}>{mod.description.trim()}</p>
                      </div>
                    ) : null}

                    {q?.isPending ? (
                      <p className={cn('py-2 text-[14px]', TXT.subtle)}>Loading lessons…</p>
                    ) : q?.isError ? (
                      <p className="py-2 text-[14px] text-destructive">Couldn&apos;t load lessons.</p>
                    ) : blocks.length > 0 ? (
                      <div className="overflow-hidden rounded-xl border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s2)_32%,transparent)]">
                        <ul className="divide-y divide-[color:var(--line)]">
                          {sortedBlocks.map((b, lessonIdx) => {
                            const lessonNum = lessonIdx + 1;
                            const access = sectionUnlocked
                              ? getLessonAccess(b, sortedBlocks)
                              : 'locked';
                            const locked = access === 'locked';
                            const current = access === 'current';
                            const { headline, detail, typeLabel } = lessonLabels(
                              b.title,
                              b.block_type,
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
                                    b.is_completed &&
                                      'bg-[color:color-mix(in_oklab,var(--s3)_25%,transparent)]',
                                    current &&
                                      !b.is_completed &&
                                      'bg-[color:color-mix(in_oklab,var(--blue)_8%,transparent)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_25%,var(--line))]',
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                                      'bg-[color:var(--s3)] text-[11px] font-semibold tabular-nums',
                                      b.is_completed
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
                                    {b.is_completed ? (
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

                        <div className="border-t border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2)_20%)] px-4 py-2">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:color-mix(in_oklab,var(--blue)_70%,var(--t2))]">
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
