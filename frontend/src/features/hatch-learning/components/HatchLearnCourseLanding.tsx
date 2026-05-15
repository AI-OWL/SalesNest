'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQueries } from '@tanstack/react-query';
import { BookOpen, Check, ChevronDown, ChevronRight, Clock, Layers, Mic, Play } from 'lucide-react';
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

function clipText(text: string, max: number): string {
  const t = text.trim();
  if (!t) return '';
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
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

/** One short outcome line per section — scannable, not a paragraph. */
function outcomeLine(mod: ModuleSummary): string {
  const raw = (mod.description?.trim() || mod.title || '').split(/\n+/)[0] ?? '';
  return clipText(raw, 86);
}

function voiceHint(mod: ModuleSummary): string {
  if (mod.has_milestone_call) return 'Voice milestone after lessons';
  if (mod.has_assessment_quiz) return 'Quiz & assessment in player';
  return 'Capstone steps in player';
}

export type HatchLearnOpenModuleOptions = {
  blockId?: string;
  focus?: 'voice';
};

export type HatchLearnCourseLandingProps = {
  progress: ProgressOverview;
  modules: ModuleSummary[];
  onOpenModule: (moduleId: string, opts?: HatchLearnOpenModuleOptions) => void;
  initialExpandedModuleId?: string | null;
};

export function HatchLearnCourseLanding({
  progress,
  modules,
  onOpenModule,
  initialExpandedModuleId = null,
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
  }, [modules]);

  const totalLessons = useMemo(
    () => modules.reduce((acc, m) => acc + (m.blocks_total ?? 0), 0),
    [modules],
  );

  const learnBullets = useMemo(() => {
    const out: string[] = [];
    for (const m of modules) {
      const line = outcomeLine(m);
      if (line) out.push(line);
      if (out.length >= 6) break;
    }
    return out;
  }, [modules]);

  const startModuleId = useMemo(() => {
    const next = modules.find((m) => m.progress_status !== 'completed');
    return next?.id ?? modules[0]?.id ?? null;
  }, [modules]);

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

  const courseDescFull = progress.course_description?.trim() ?? '';

  return (
    <div className="mx-auto w-full max-w-3xl pb-16">
      {/* Top — flat, no card frame */}
      <header className="border-b border-[color:var(--line2)] pb-10 pt-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">Training</p>
        <h1 className="mt-3 text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[color:var(--t1)] sm:text-[32px]">
          {progress.course_title}
        </h1>

        {courseDescFull ? (
          <p
            className="mt-4 max-w-2xl text-[13px] leading-[1.55] text-[color:var(--t2)]"
            title={courseDescFull.length > 220 ? courseDescFull : undefined}
          >
            {clipText(courseDescFull, 220)}
          </p>
        ) : (
          <p className="mt-4 max-w-2xl text-[13px] leading-[1.55] text-[color:var(--t2)]">
            Open a section below to preview lessons, then continue in the player.
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[12px] tabular-nums text-[color:var(--t2)]">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            {modules.length} sections
          </span>
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            {totalLessons > 0 ? `${totalLessons} lessons` : 'Lessons per section'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5 text-[color:var(--t3)]" aria-hidden />
            {formatPracticeTime(progress.total_time_spent_seconds)} practiced
          </span>
        </div>

        {/* Progress + actions — one band, no second card */}
        <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
          <div className="min-w-0 max-w-md flex-1 space-y-2">
            <div className="h-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div
                className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progress.progress_percent))}%` }}
              />
            </div>
            <p className="text-[12px] text-[color:var(--t2)]">
              <span className="font-medium text-[color:var(--t1)]">{progress.progress_percent}%</span>
              {' · '}
              {progress.completed_modules}/{progress.total_modules} sections
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {startModuleId ? (
              <Button
                type="button"
                size="default"
                className="rounded-lg bg-[color:var(--blue)] px-5 text-[13px] font-medium text-white hover:bg-[color:var(--blue-h)]"
                onClick={() => onOpenModule(startModuleId)}
              >
                {progress.progress_percent > 0 ? 'Continue' : 'Start'}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="default"
              className="rounded-lg text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              asChild
            >
              <Link href="/hatch/learn/training">Rooms</Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Outcomes — divider only, no box */}
      {learnBullets.length > 0 ? (
        <section className="border-b border-[color:var(--line2)] py-10">
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
            What you&apos;ll learn
          </h2>
          <ul className="mt-5 grid gap-x-10 gap-y-3 sm:grid-cols-2">
            {learnBullets.map((line, i) => (
              <li key={i} className="flex gap-2.5 text-[13px] leading-snug">
                <span
                  className="mt-[0.55em] h-1 w-1 shrink-0 rounded-full bg-[color:var(--blue)]"
                  aria-hidden
                />
                <span className="min-w-0 text-[color:var(--t2)]">{line}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Curriculum */}
      <section className="pt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Curriculum
            </h2>
            <p className="mt-1 text-[12px] text-[color:var(--t3)]">
              {modules.length} sections
              {totalLessons > 0 ? ` · ${totalLessons} lessons` : ''}
            </p>
          </div>
          <div className="flex gap-4 text-[12px] font-medium">
            <button
              type="button"
              className="text-[color:var(--blue)] hover:underline"
              onClick={expandAll}
            >
              Expand all
            </button>
            <button
              type="button"
              className="text-[color:var(--t3)] hover:text-[color:var(--t1)] hover:underline"
              onClick={collapseAll}
            >
              Collapse
            </button>
          </div>
        </div>

        <div className="mt-4 divide-y divide-[color:var(--line2)]">
          {modules.map((mod, idx) => {
            const open = expandedIds.has(mod.id);
            const q = idToQuery.get(mod.id);
            const blocks = q?.data?.content_blocks
              ? [...q.data.content_blocks].sort((a, b) => a.order_index - b.order_index)
              : [];
            const sectionLessons = mod.blocks_total ?? blocks.length ?? 0;
            const done = mod.progress_status === 'completed';

            return (
              <div key={mod.id} id={`hatch-section-${mod.id}`} className="scroll-mt-4">
                <button
                  type="button"
                  onClick={() => toggle(mod.id)}
                  aria-expanded={open}
                  className={cn(
                    'flex w-full items-start gap-3 py-4 text-left transition-colors',
                    'hover:bg-[color:color-mix(in_oklab,var(--s2)_40%,transparent)]',
                  )}
                >
                  <ChevronDown
                    className={cn(
                      'mt-0.5 size-4 shrink-0 text-[color:var(--t3)] transition-transform duration-200',
                      open && 'rotate-180',
                    )}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-[11px] font-medium tabular-nums text-[color:var(--t3)]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[15px] font-medium text-[color:var(--t1)]">{mod.title}</span>
                    </span>
                    {!open && mod.description?.trim() ? (
                      <span className="mt-1 block line-clamp-1 text-[12px] text-[color:var(--t3)]">
                        {clipText(mod.description.trim(), 100)}
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0 whitespace-nowrap pt-0.5 text-right text-[11px] tabular-nums text-[color:var(--t3)]">
                    {sectionLessons > 0 ? `${sectionLessons} lessons` : '—'}
                    {done ? <span className="ml-1.5 text-emerald-500">· Done</span> : null}
                  </span>
                </button>

                {open ? (
                  <div className="border-l-2 border-[color:color-mix(in_oklab,var(--blue)_45%,transparent)] pb-4 pl-4 sm:pl-5">
                    {mod.description?.trim() ? (
                      <p className="pb-3 text-[12px] leading-relaxed text-[color:var(--t2)]">
                        {clipText(mod.description.trim(), 240)}
                      </p>
                    ) : null}

                    {q?.isPending ? (
                      <p className="py-3 text-[12px] text-[color:var(--t3)]">Loading…</p>
                    ) : q?.isError ? (
                      <p className="py-3 text-[12px] text-destructive">Couldn&apos;t load lessons.</p>
                    ) : (
                      <>
                        {blocks.length > 0 ? (
                          <ul className="space-y-0.5">
                            {blocks.map((b) => {
                              const rawLabel = (b.title && b.title.trim()) || blockTypeLabel(b.block_type);
                              const label = clipText(rawLabel, 78);
                              const practice = isPracticeBlock(b.block_type);
                              return (
                                <li key={b.id}>
                                  <button
                                    type="button"
                                    onClick={() => onOpenModule(mod.id, { blockId: b.id })}
                                    className={cn(
                                      'group flex w-full items-center gap-3 rounded-md py-2.5 pl-1 pr-2 text-left',
                                      'transition-colors hover:bg-[color:var(--s2)]',
                                    )}
                                  >
                                    {practice ? (
                                      <Play className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                                    ) : (
                                      <BookOpen className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden />
                                    )}
                                    <span className="min-w-0 flex-1 text-[13px] text-[color:var(--t1)] group-hover:text-[color:var(--t1)]">
                                      {label}
                                    </span>
                                    <ChevronRight
                                      className="size-4 shrink-0 text-[color:var(--t3)] opacity-0 transition-opacity group-hover:opacity-100"
                                      aria-hidden
                                    />
                                    {b.is_completed ? (
                                      <Check className="size-3.5 shrink-0 text-emerald-500" aria-hidden />
                                    ) : null}
                                  </button>
                                </li>
                              );
                            })}
                            <li>
                              <button
                                type="button"
                                onClick={() => onOpenModule(mod.id, { focus: 'voice' })}
                                className="group flex w-full items-center gap-3 rounded-md py-2.5 pl-1 pr-2 text-left transition-colors hover:bg-[color:var(--s2)]"
                              >
                                <Mic className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[13px] font-medium text-[color:var(--t1)]">
                                    Voice training
                                  </span>
                                  <span className="text-[11px] text-[color:var(--t3)]">{voiceHint(mod)}</span>
                                </span>
                                <ChevronRight
                                  className="size-4 shrink-0 text-[color:var(--t3)] opacity-0 transition-opacity group-hover:opacity-100"
                                  aria-hidden
                                />
                              </button>
                            </li>
                          </ul>
                        ) : (
                          <div className="space-y-2 py-1">
                            <p className="text-[12px] text-[color:var(--t3)]">No lessons published yet.</p>
                            <button
                              type="button"
                              onClick={() => onOpenModule(mod.id, { focus: 'voice' })}
                              className="flex items-center gap-2 rounded-md py-2 text-[13px] font-medium text-[color:var(--blue)] hover:underline"
                            >
                              <Mic className="size-3.5" aria-hidden />
                              Voice training
                            </button>
                          </div>
                        )}
                      </>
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
