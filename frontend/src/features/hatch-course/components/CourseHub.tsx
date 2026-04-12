'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  Dna,
  Eye,
  FileStack,
  GraduationCap,
  LayoutGrid,
  Lightbulb,
  ListChecks,
  Loader2,
  Map,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
  TriangleAlert,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { AdminPipelineView } from '@/features/hatch-course/components/AdminPipelineView';
import { QuickModuleModal } from '@/features/hatch-course/components/QuickModuleModal';
import { CoursePublishModal } from '@/features/hatch-course/components/CoursePublishModal';
import { DnaCourseGeneratePanel } from '@/features/hatch-course/components/DnaCourseGeneratePanel';
import { devSelfEnroll, fetchHatchAdminProgress } from '@/features/hatch-admin/api';
import { api } from '@/lib/api/authFetch';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { useHatchCourseStore, type Course, type Module } from '@/store/hatchCourseStore';
import { cn } from '@/lib/utils';

// ── helpers ─────────────────────────────────────────────────────────────────

function computeInsertOrderIndex(sorted: Module[], afterIndex: number): number {
  if (afterIndex < 0 || sorted.length === 0) return 0;
  if (afterIndex >= sorted.length - 1)
    return (sorted[sorted.length - 1]?.order_index ?? 0) + 1;
  let oi = Math.floor(
    (sorted[afterIndex].order_index + sorted[afterIndex + 1].order_index) / 2
  );
  if (oi === sorted[afterIndex].order_index) oi = sorted[afterIndex].order_index + 1;
  return oi;
}

function isUntitledDraftTitle(title: string | undefined | null): boolean {
  return /^untitled/i.test((title || '').trim());
}

function formatShortDate(iso: string | undefined) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

function moduleReadyCount(modules: Module[]): number {
  return modules.filter((m) => m.status === 'ready').length;
}

function moduleHasContent(m: Module): boolean {
  return (m.content_blocks?.length ?? 0) > 0;
}

// ── sub-components ───────────────────────────────────────────────────────────

/** Red accent rail section label — matches Training Hub style */
function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-2">
      <span className="h-3 w-0.5 shrink-0 rounded-full bg-[var(--sn-red)]" aria-hidden />
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--sn-text-3)]">
        {children}
      </p>
    </div>
  );
}

/** Status pill */
function StatusPill({ status }: { status: string }) {
  const ready = status === 'ready';
  return (
    <span
      className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
      style={
        ready
          ? { background: 'var(--sn-margin-soft)', color: 'var(--sn-green)' }
          : { background: 'var(--sn-warning-soft)', color: 'var(--sn-warning)' }
      }
    >
      {ready ? 'Ready' : 'Needs review'}
    </span>
  );
}

/** Fills remaining space in “Add modules” column — Hatch violet accent */
function AddModulesDraftTips() {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border p-4 pl-5',
        'border-violet-500/20 bg-gradient-to-br from-violet-500/[0.06] to-transparent',
        'dark:border-violet-400/25 dark:from-violet-950/40 dark:to-transparent'
      )}
    >
      <span
        className="absolute left-2 top-3 bottom-3 w-0.5 rounded-full bg-gradient-to-b from-violet-500 to-fuchsia-500"
        aria-hidden
      />
      <p className="text-xs font-semibold text-foreground">Tips for this draft</p>
      <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
        <li>
          <span className="text-foreground/90">Handbooks & PDFs</span> — Module from document turns them into screens
          you can edit.
        </li>
        <li>
          <span className="text-foreground/90">Custom flow</span> — Use Empty module, then open it from the list below.
        </li>
        <li>
          <span className="text-foreground/90">Order</span> — Reorder modules in <span className="font-medium text-foreground">Draft modules</span>{' '}
          when you are ready.
        </li>
      </ul>
    </div>
  );
}

/** Draft progress bar */
function DraftProgress({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1 w-20 overflow-hidden rounded-full"
        style={{ background: 'var(--sn-border)' }}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, background: 'var(--sn-red)' }}
        />
      </div>
      <span className="text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
        {done} of {total} modules have content
      </span>
    </div>
  );
}

// ── main component ───────────────────────────────────────────────────────────

export function CourseHub() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const {
    course,
    courses,
    saving,
    publishing,
    generatingContent,
    addModule,
    updateModule,
    deleteModule,
    reorderModules,
    generateContent,
    publishCourse,
    deleteCourse,
    fetchCourse,
  } = useHatchCourseStore();

  const [publishedCourse, setPublishedCourse] = useState<Course | null>(null);
  const [publishedLoading, setPublishedLoading] = useState(true);
  const [enrolledCount, setEnrolledCount] = useState<number | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [quickModuleOpen, setQuickModuleOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [learnerError, setLearnerError] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [moduleToDelete, setModuleToDelete] = useState<{ id: string; title: string } | null>(null);
  const [bulkUntitledOpen, setBulkUntitledOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [generatingModuleId, setGeneratingModuleId] = useState<string | null>(null);
  const [generatingAll, setGeneratingAll] = useState(false);

  // ── data loading ────────────────────────────────────────────────────────

  const loadPublished = useCallback(async () => {
    setPublishedLoading(true);
    try {
      const res = await api.get<Course>('/api/hatch/courses/active');
      setPublishedCourse(res.error || res.status === 404 || !res.data ? null : res.data);
    } catch {
      setPublishedCourse(null);
    } finally {
      setPublishedLoading(false);
    }
  }, []);

  useEffect(() => { loadPublished(); }, [loadPublished, courses, course?.status]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetchHatchAdminProgress();
      if (!cancelled && res.data) setEnrolledCount(res.data.total_enrolled);
    })();
    return () => { cancelled = true; };
  }, [publishedCourse?.id]);

  // ── derived state ────────────────────────────────────────────────────────

  const draftCourses = useMemo(
    () =>
      courses
        .filter((c) => c.status === 'draft')
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [courses]
  );

  const untitledDrafts = useMemo(
    () => draftCourses.filter((c) => isUntitledDraftTitle(c.title)),
    [draftCourses]
  );

  const sortedModules = useMemo(
    () => [...(course?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [course?.modules]
  );

  const readyCount = useMemo(() => moduleReadyCount(sortedModules), [sortedModules]);
  const draftModuleCount = sortedModules.length - readyCount;
  const allModulesReady = sortedModules.length > 0 && draftModuleCount === 0;
  const canPublish = !!course && course.status === 'draft' && allModulesReady && sortedModules.length > 0;
  const hasDraft = course?.status === 'draft';
  const modulesWithNoContent = sortedModules.filter((m) => !moduleHasContent(m));

  // ── handlers ─────────────────────────────────────────────────────────────

  const handleAddModule = async (afterIndex: number) => {
    if (!course) return;
    await addModule(course.id, {
      title: 'New Module',
      description: 'Module description',
      order_index: computeInsertOrderIndex(sortedModules, afterIndex),
    });
  };

  const handleGenerateModule = async (moduleId: string) => {
    if (!course || generatingModuleId) return;
    setGeneratingModuleId(moduleId);
    try {
      await generateContent(course.id, moduleId);
    } finally {
      setGeneratingModuleId(null);
    }
  };

  const handleGenerateAll = async () => {
    if (!course || generatingAll) return;
    setGeneratingAll(true);
    try {
      for (const m of modulesWithNoContent) {
        await generateContent(course.id, m.id);
      }
    } finally {
      setGeneratingAll(false);
    }
  };

  const refreshPublishedAndMaybeWorking = async (publishedId: string) => {
    await loadPublished();
    const working = useHatchCourseStore.getState().course;
    if (working?.id === publishedId) await fetchCourse(publishedId);
  };

  const handlePublishedAddModule = async (afterIndex: number) => {
    if (!publishedCourse) return;
    const sorted = [...(publishedCourse.modules || [])].sort((a, b) => a.order_index - b.order_index);
    await addModule(publishedCourse.id, {
      title: 'New Module',
      description: 'Module description',
      order_index: computeInsertOrderIndex(sorted, afterIndex),
    });
    await refreshPublishedAndMaybeWorking(publishedCourse.id);
  };

  const handlePublishedReorder = async (items: { id: string; order_index: number }[]) => {
    if (!publishedCourse) return;
    await reorderModules(publishedCourse.id, items);
    await refreshPublishedAndMaybeWorking(publishedCourse.id);
  };

  const handlePublishedDelete = async (moduleId: string) => {
    if (!publishedCourse) return;
    await deleteModule(publishedCourse.id, moduleId);
    await refreshPublishedAndMaybeWorking(publishedCourse.id);
  };

  const handlePublishedUpdate = async (
    moduleId: string,
    data: Partial<Pick<Module, 'title' | 'description' | 'is_required'>>
  ) => {
    if (!publishedCourse) return;
    await updateModule(publishedCourse.id, moduleId, data);
    await refreshPublishedAndMaybeWorking(publishedCourse.id);
  };

  const handleTryAsLearner = async () => {
    if (!publishedCourse || enrollLoading) return;
    setEnrollLoading(true);
    setLearnerError(null);
    try {
      const result = await devSelfEnroll(publishedCourse.id);
      if (result.error || !result.data?.success) {
        setLearnerError(result.error || result.data?.message || 'Could not open the learner view.');
        return;
      }
      router.push('/hatch/learn');
    } catch {
      setLearnerError('Could not open the learner view.');
    } finally {
      setEnrollLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!course) return;
    const ok = await publishCourse(course.id);
    if (ok) {
      setPublishOpen(false);
      await loadPublished();
    }
  };

  const confirmDeleteDraft = async () => {
    if (!deleteTargetId) return;
    await deleteCourse(deleteTargetId);
    setDeleteTargetId(null);
    await loadPublished();
  };

  const confirmDeleteModule = async () => {
    if (!moduleToDelete || !course) return;
    await deleteModule(course.id, moduleToDelete.id);
    setModuleToDelete(null);
  };

  const runBulkDeleteUntitled = async () => {
    setBulkDeleting(true);
    try {
      let allOk = true;
      for (const c of untitledDrafts) {
        const ok = await deleteCourse(c.id);
        if (!ok) { allOk = false; break; }
      }
      if (allOk) setBulkUntitledOpen(false);
      await loadPublished();
    } finally {
      setBulkDeleting(false);
    }
  };

  const scrollToModules = () =>
    document.getElementById('hub-modules')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // ── render ───────────────────────────────────────────────────────────────

  return (
    <div className="space-y-10">

      {/* ── STATUS BAR ─────────────────────────────────────────────────── */}
      <div
        className="flex flex-wrap items-center gap-3 rounded-2xl border px-5 py-3.5"
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
      >
        {/* Live indicator */}
        {publishedLoading ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : publishedCourse ? (
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ background: 'var(--sn-green)', boxShadow: '0 0 0 3px var(--sn-margin-soft)' }}
            />
            <span className="text-sm" style={{ color: 'var(--sn-text-2)' }}>
              <span className="font-semibold" style={{ color: 'var(--sn-text-1)' }}>
                {publishedCourse.title}
              </span>{' '}
              is live ·{' '}
              {enrolledCount === null ? '…' : `${enrolledCount} reps enrolled`}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-muted-foreground/40" />
            <span className="text-sm text-muted-foreground">No live course yet</span>
          </div>
        )}

        {/* Divider */}
        {hasDraft && <span className="h-4 w-px shrink-0" style={{ background: 'var(--sn-border-md)' }} />}

        {/* Draft indicator */}
        {hasDraft && course && (
          <div className="flex items-center gap-2">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--sn-warning)' }} />
            <span className="text-sm" style={{ color: 'var(--sn-text-2)' }}>
              Draft:{' '}
              <span className="font-semibold" style={{ color: 'var(--sn-text-1)' }}>
                {course.title}
              </span>
              {modulesWithNoContent.length > 0 && (
                <> · {modulesWithNoContent.length} modules need content</>
              )}
              {allModulesReady && ' · All modules ready'}
            </span>
          </div>
        )}

        {/* Generate all CTA */}
        {modulesWithNoContent.length > 0 && (
          <button
            onClick={handleGenerateAll}
            disabled={generatingAll}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors"
            style={{
              background: 'var(--sn-warning-soft)',
              borderColor: 'var(--sn-warning-border)',
              color: 'var(--sn-warning)',
            }}
          >
            {generatingAll ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Zap className="h-3 w-3" />
            )}
            {generatingAll ? 'Generating…' : 'Generate all content →'}
          </button>
        )}

        {canPublish && (
          <button
            onClick={() => setPublishOpen(true)}
            className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border-0 px-3 py-1.5 text-xs font-semibold text-white"
            style={{ background: 'var(--sn-red)', boxShadow: '0 2px 8px rgba(229,57,53,0.35)' }}
          >
            <Send className="h-3 w-3" />
            Publish now
          </button>
        )}
      </div>

      {/* ── LIVE COURSE ────────────────────────────────────────────────── */}
      <section aria-labelledby="hub-live-heading">
        <SectionLabel>Live for your team</SectionLabel>
        <p id="hub-live-heading" className="mb-4 text-sm" style={{ color: 'var(--sn-text-2)' }}>
          The course your reps are enrolled in today.
        </p>
        <div
          className="rounded-2xl border p-5 sm:p-6"
          style={{
            background:
              'linear-gradient(145deg, var(--sn-green-soft) 0%, var(--sn-bg-card) 44%, var(--sn-bg-card) 100%)',
            borderColor: 'var(--sn-margin-border)',
            boxShadow: '0 20px 48px -26px rgba(34, 197, 94, 0.18)',
          }}
        >
          {publishedLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading…
            </div>
          ) : !publishedCourse ? (
            <div className="px-4 py-10 text-center">
              <BookOpen className="mx-auto mb-3 h-10 w-10 opacity-40 text-muted-foreground" />
              <p className="text-sm font-semibold text-foreground">Nothing published yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                Finish a draft below and click Publish — it will appear here.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <span
                  className="inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={{ background: 'var(--sn-margin-soft)', color: 'var(--sn-green)' }}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--sn-green)]" />
                  Live
                </span>
                <h3 className="truncate text-xl font-bold text-foreground">{publishedCourse.title}</h3>
                <p className="text-sm text-muted-foreground">
                  Version {String(publishedCourse.version)} ·{' '}
                  {publishedCourse.modules?.length ?? 0} modules ·{' '}
                  {enrolledCount === null ? '…' : `${enrolledCount} enrolled`}
                </p>
              </div>
              <div className="flex min-h-[2.25rem] shrink-0 flex-wrap items-stretch gap-2 sm:gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'gap-2 border font-medium shadow-sm transition-colors',
                    'hover:bg-[var(--sn-bg-hover)]',
                    'focus-visible:ring-2 focus-visible:ring-[var(--sn-border-md)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sn-bg-card)]'
                  )}
                  style={{
                    background: 'var(--sn-bg-card)',
                    borderColor: 'var(--sn-border-md)',
                    color: 'var(--sn-text-1)',
                  }}
                  onClick={() => setPreviewOpen(true)}
                  disabled={!publishedCourse.modules?.length}
                >
                  <Eye className="h-3.5 w-3.5" style={{ color: 'var(--sn-text-2)' }} />
                  Preview
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className={cn(
                    'gap-2 border-2 font-semibold shadow-sm transition-colors',
                    'border-[color:var(--sn-teal-border)]',
                    'bg-[color:color-mix(in_srgb,var(--sn-teal)_11%,var(--sn-bg-card))]',
                    'text-[color:var(--sn-teal)]',
                    'hover:bg-[color:color-mix(in_srgb,var(--sn-teal)_20%,var(--sn-bg-card))]',
                    'hover:border-[color:color-mix(in_srgb,var(--sn-teal)_55%,var(--sn-teal-border))]',
                    'focus-visible:ring-2 focus-visible:ring-[var(--sn-teal)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sn-bg-card)]',
                    'disabled:opacity-60',
                    'dark:border-teal-400/40 dark:bg-teal-400/14 dark:text-teal-200',
                    'dark:hover:border-teal-300/50 dark:hover:bg-teal-400/24',
                    'dark:focus-visible:ring-teal-400'
                  )}
                  onClick={handleTryAsLearner}
                  disabled={enrollLoading}
                >
                  {enrollLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <GraduationCap className="h-3.5 w-3.5" strokeWidth={2.25} />
                  )}
                  Try as rep
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className={cn(
                    'gap-2 border-0 font-semibold text-white shadow-md transition-opacity',
                    'hover:opacity-[0.96] active:opacity-90',
                    'focus-visible:ring-2 focus-visible:ring-[var(--sn-red)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sn-bg-card)]'
                  )}
                  style={{
                    background: 'var(--sn-red)',
                    boxShadow: '0 4px 14px -4px rgba(229, 58, 54, 0.45)',
                  }}
                  onClick={scrollToModules}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Edit modules
                </Button>
              </div>
            </div>
          )}
          {learnerError ? (
            <div
              className="mt-4 flex gap-2.5 rounded-xl border px-3 py-2.5 text-sm"
              role="alert"
              style={{
                background: 'var(--sn-danger-soft)',
                borderColor: 'var(--sn-danger-border)',
                color: 'var(--sn-text-1)',
              }}
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                style={{ color: 'var(--sn-red)' }}
                aria-hidden
              />
              <span className="leading-snug">{learnerError}</span>
            </div>
          ) : null}
        </div>
      </section>

      {/* ── CREATE & EXTEND — two columns, equal height on large screens ─ */}
      <div className="grid gap-6 lg:grid-cols-2 lg:items-stretch">

        {/* Start a new course */}
        <section className="flex h-full min-h-0 flex-col" aria-labelledby="hub-new-heading">
          <SectionLabel>Start a new course</SectionLabel>
          <p id="hub-new-heading" className="mb-4 text-sm text-muted-foreground">
            Creates a fresh draft. Your current draft stays until you switch or delete it.
          </p>
          <div
            className="flex flex-1 flex-col gap-3 rounded-2xl border p-4 min-h-0"
            style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
          >
            {/* Wizard tile */}
            <div
              className="relative overflow-hidden rounded-xl border p-4 pl-5"
              style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
            >
              <span
                className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full"
                style={{ background: 'var(--sn-gold)' }}
              />
              <div className="flex items-start gap-3 mb-4">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: 'var(--sn-gold-soft)' }}
                >
                  <Sparkles className="h-4 w-4" style={{ color: 'var(--sn-gold)' }} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">AI Course Wizard</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Answer 3 questions — Hatch builds the full structure for you.
                  </p>
                </div>
              </div>
              <Button
                className="w-full gap-2 border-0 text-white"
                style={{ background: 'var(--sn-red)' }}
                onClick={() => router.push(paths.courseCreate)}
              >
                Start wizard
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {/* DNA tile */}
            <div
              className="relative overflow-hidden rounded-xl border p-4 pl-5"
              style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
            >
              <span
                className="absolute left-0 top-3 bottom-3 w-0.5 rounded-full"
                style={{ background: 'var(--sn-teal)' }}
              />
              <div className="flex items-start gap-3 mb-4">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: 'var(--sn-teal-soft)' }}
                >
                  <Dna className="h-4 w-4" style={{ color: 'var(--sn-teal)' }} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">From Company DNA</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Skip the interview — auto-generate from your saved company profile.
                  </p>
                </div>
              </div>
              <div className="space-y-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  style={{ borderColor: 'var(--sn-border-md)' }}
                  onClick={() => router.push(paths.dna)}
                >
                  Edit company DNA
                </Button>
                <DnaCourseGeneratePanel />
              </div>
            </div>
          </div>
        </section>

        {/* Add to draft */}
        <section className="flex h-full min-h-0 flex-col" aria-labelledby="hub-add-heading">
          <SectionLabel>Add modules</SectionLabel>
          <p id="hub-add-heading" className="mb-4 text-sm text-muted-foreground">
            {hasDraft && course ? (
              <>
                Adding to{' '}
                <span className="font-semibold text-foreground">{course.title}</span>
                {' '}— your current draft.
              </>
            ) : (
              'Create or open a draft first.'
            )}
          </p>
          <div
            className={cn(
              'flex flex-1 flex-col rounded-2xl border p-4 min-h-0 transition-opacity',
              !hasDraft && 'pointer-events-none opacity-50'
            )}
            style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
          >
            {!hasDraft ? (
              <div
                className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center min-h-[12rem]"
                style={{ borderColor: 'var(--sn-border-md)', background: 'var(--sn-bg-elevated)' }}
              >
                <p className="text-sm font-medium text-foreground">No draft open</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Use <span className="font-medium text-foreground">Start a new course</span> on the left,
                  or continue a draft from the list below.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Featured: from document — Hatch violet / fuchsia */}
                <div
                  className={cn(
                    'rounded-xl border-2 p-4 shadow-lg shadow-violet-500/10',
                    'border-violet-500/25 bg-gradient-to-br from-violet-500/[0.09] via-card to-card',
                    'dark:border-violet-400/30 dark:from-violet-500/15 dark:shadow-violet-950/25'
                  )}
                >
                    <div className="mb-4 flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                        <FileStack className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-foreground">Module from Document</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                          Paste text or a PDF — Hatch generates a full draft module in ~2 minutes.
                        </p>
                        <span
                          className={cn(
                            'mt-2 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                            'border-violet-400/25 bg-violet-500/10 text-violet-900',
                            'dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200'
                          )}
                        >
                          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-300" />
                          New product launch or pricing update? Use this.
                        </span>
                      </div>
                    </div>
                    <Button
                      className="w-full gap-2 border-0 bg-gradient-to-r from-violet-600 to-fuchsia-600 font-semibold text-white shadow-lg shadow-violet-900/25 hover:brightness-110 dark:shadow-violet-950/40"
                      disabled={saving}
                      onClick={() => setQuickModuleOpen(true)}
                    >
                      <FileStack className="h-4 w-4" />
                      Choose document…
                    </Button>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="h-px flex-1" style={{ background: 'var(--sn-border)' }} />
                    <span
                      className="text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--sn-text-3)' }}
                    >
                      or
                    </span>
                    <div className="h-px flex-1" style={{ background: 'var(--sn-border)' }} />
                  </div>

                  <div
                    className="flex items-center justify-between rounded-xl border px-4 py-3"
                    style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: 'var(--sn-bg-hover)' }}
                      >
                        <Plus className="h-4 w-4" style={{ color: 'var(--sn-text-3)' }} />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-foreground">Empty module</p>
                        <p className="text-xs text-muted-foreground">Blank — you fill it in the editor.</p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 gap-1.5"
                      style={{ borderColor: 'var(--sn-border-md)' }}
                      disabled={saving}
                      onClick={() => course && handleAddModule(course.modules.length - 1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add empty
                    </Button>
                  </div>

                <AddModulesDraftTips />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* ── DRAFT MODULES ──────────────────────────────────────────────── */}
      <section id="hub-modules" className="scroll-mt-8">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <SectionLabel>
              {course ? `Draft modules — ${course.title}` : 'Draft modules'}
            </SectionLabel>
            <p className="text-sm text-muted-foreground">
              {course
                ? course.status === 'draft'
                  ? 'Not live until you publish. Mark each module ready when satisfied.'
                  : 'This course is published.'
                : courses.length > 1
                  ? 'Pick a course from the dropdown at the top.'
                  : 'Start a course above — modules will show here.'}
            </p>
          </div>
          {canPublish && (
            <Button
              size="sm"
              className="shrink-0 gap-1.5 border-0 text-white"
              style={{ background: 'var(--sn-red)' }}
              onClick={() => setPublishOpen(true)}
            >
              <Send className="h-3.5 w-3.5" />
              Publish
            </Button>
          )}
          {!canPublish && sortedModules.length > 0 && draftModuleCount > 0 && (
            <span className="text-xs text-muted-foreground">
              Fix {draftModuleCount} draft{draftModuleCount > 1 ? 's' : ''} to enable publish
            </span>
          )}
        </div>

        <div
          className="overflow-hidden rounded-2xl border"
          style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        >
          {!course ? (
            <div className="px-4 py-12 text-center">
              <LayoutGrid className="mx-auto mb-3 h-10 w-10 opacity-40 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No course selected</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {courses.length > 1
                  ? 'Pick a course from the dropdown, or start one above.'
                  : 'Use Start a new course above.'}
              </p>
            </div>
          ) : sortedModules.length === 0 ? (
            <div className="px-4 py-12 text-center">
              <ListChecks className="mx-auto mb-3 h-10 w-10 opacity-40 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No modules yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add one using <span className="font-medium">Module from document</span> or{' '}
                <span className="font-medium">Empty module</span> above.
              </p>
            </div>
          ) : (
            <>
              {/* Health banner */}
              <div
                className="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-sm"
                style={
                  allModulesReady
                    ? {
                        background: 'var(--sn-margin-soft)',
                        borderColor: 'var(--sn-margin-border)',
                        color: 'var(--sn-green)',
                      }
                    : {
                        background: 'var(--sn-warning-soft)',
                        borderColor: 'var(--sn-warning-border)',
                        color: 'var(--sn-text-1)',
                      }
                }
                role="status"
              >
                {allModulesReady ? (
                  <>
                    <ListChecks className="h-4 w-4 shrink-0" />
                    <span>All modules ready — you can publish.</span>
                  </>
                ) : (
                  <>
                    <TriangleAlert className="h-4 w-4 shrink-0" style={{ color: 'var(--sn-warning)' }} />
                    <span className="font-semibold" style={{ color: 'var(--sn-warning)' }}>
                      {draftModuleCount} to review
                    </span>
                    <span className="text-muted-foreground">
                      · Mark each module ready when you are happy with it · {readyCount} ready so far
                    </span>
                    {modulesWithNoContent.length > 0 && (
                      <button
                        onClick={handleGenerateAll}
                        disabled={generatingAll}
                        className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg border-0 px-3 py-1 text-xs font-semibold text-white"
                        style={{ background: 'var(--sn-warning)' }}
                      >
                        {generatingAll ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )}
                        {generatingAll ? 'Generating…' : `Generate ${modulesWithNoContent.length} empty modules`}
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Module rows */}
              <ul
                className="divide-y divide-[color:var(--sn-border)]"
                style={{ background: 'var(--sn-bg-elevated)' }}
              >
                {sortedModules.map((m, idx) => {
                  const isGenerating = generatingModuleId === m.id;
                  const noContent = !moduleHasContent(m);
                  return (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--sn-bg-hover)]"
                      style={{ borderColor: 'var(--sn-border)' }}
                    >
                      {/* Module number */}
                      <div
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-semibold"
                        style={{ background: 'var(--sn-bg-hover)', color: 'var(--sn-text-3)' }}
                      >
                        {idx + 1}
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{m.title}</p>
                        <div className="mt-1 flex items-center gap-2">
                          <StatusPill status={m.status} />
                          <span className="text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
                            · {m.content_blocks?.length ?? 0} screens
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        {noContent && !isGenerating && (
                          <Button
                            size="sm"
                            className="gap-1.5 border-0 text-white text-xs"
                            style={{ background: 'var(--sn-warning)', padding: '4px 10px' }}
                            onClick={() => handleGenerateModule(m.id)}
                            disabled={!!generatingModuleId || generatingAll}
                          >
                            <Zap className="h-3 w-3" />
                            Generate
                          </Button>
                        )}
                        {isGenerating && (
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground px-2">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Generating…
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5"
                          style={{ borderColor: 'var(--sn-border-md)' }}
                          onClick={() => router.push(`/hatch/admin/course/modules/${m.id}`)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Open
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                          onClick={() => setModuleToDelete({ id: m.id, title: m.title })}
                          disabled={saving}
                          aria-label={`Delete module ${m.title}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </section>

      {/* ── SAVED DRAFTS ───────────────────────────────────────────────── */}
      <section aria-labelledby="hub-drafts-heading">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <SectionLabel>Saved drafts</SectionLabel>
            <p id="hub-drafts-heading" className="text-sm text-muted-foreground">
              {courses.length > 1
                ? 'Continue a different draft or clean up old ones.'
                : 'Your current draft is shown in the modules section above.'}
            </p>
          </div>
          {untitledDrafts.length > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="shrink-0 gap-1.5 text-destructive"
              style={{ borderColor: 'rgba(239,68,68,0.3)' }}
              onClick={() => setBulkUntitledOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove {untitledDrafts.length} untitled
            </Button>
          )}
        </div>

        <div
          className="overflow-hidden rounded-2xl border"
          style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
        >
          {draftCourses.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <BookOpen className="mx-auto mb-3 h-8 w-8 opacity-40 text-muted-foreground" />
              <p className="text-sm font-medium text-foreground">No extra drafts</p>
              <p className="mt-1 text-sm text-muted-foreground">One draft at a time is perfectly normal.</p>
            </div>
          ) : (
            <ul
              className="divide-y divide-[color:var(--sn-border)]"
              style={{ background: 'var(--sn-bg-elevated)' }}
            >
              {draftCourses.map((d) => {
                const isCurrent = course?.id === d.id;
                const dModules = (d as any).modules as Module[] | undefined;
                const total = dModules?.length ?? 0;
                const withContent = dModules?.filter(moduleHasContent).length ?? 0;
                const pct = total > 0 ? Math.round((withContent / total) * 100) : 0;

                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-4 transition-colors hover:bg-[var(--sn-bg-hover)]"
                    style={{ borderColor: 'var(--sn-border)' }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className="text-sm font-semibold"
                          style={{
                            color: isUntitledDraftTitle(d.title)
                              ? 'var(--sn-text-3)'
                              : 'var(--sn-text-1)',
                          }}
                        >
                          {d.title || 'Untitled'}
                        </p>
                        {isCurrent && (
                          <span
                            className="text-[10px] font-bold uppercase tracking-wide"
                            style={{ color: 'var(--sn-red)' }}
                          >
                            Current
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        {total > 0 && (
                          <>
                            <div
                              className="h-1 w-20 overflow-hidden rounded-full"
                              style={{ background: 'var(--sn-border)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${pct}%`, background: 'var(--sn-red)' }}
                              />
                            </div>
                            <span className="text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
                              {withContent} of {total} modules have content
                            </span>
                            <span className="text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
                              ·
                            </span>
                          </>
                        )}
                        <span className="text-[11px]" style={{ color: 'var(--sn-text-3)' }}>
                          {formatShortDate(d.created_at)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {!isCurrent && (
                        <Button
                          size="sm"
                          variant="outline"
                          style={{ borderColor: 'var(--sn-border-md)' }}
                          onClick={() => fetchCourse(d.id)}
                        >
                          Continue
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setDeleteTargetId(d.id)}
                        aria-label="Delete draft"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* ── DIALOGS ─────────────────────────────────────────────────────── */}

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto border-border bg-card">
          <DialogHeader>
            <DialogTitle>Course map</DialogTitle>
            <DialogDescription>
              Module order for{' '}
              <span className="font-medium text-foreground">{publishedCourse?.title}</span>.
            </DialogDescription>
          </DialogHeader>
          {publishedCourse?.modules?.length ? (
            <AdminPipelineView
              modules={publishedCourse.modules}
              onEnterModule={(moduleId) => {
                setPreviewOpen(false);
                router.push(`/hatch/admin/course/modules/${moduleId}`);
              }}
              onReorder={handlePublishedReorder}
              onAddModule={handlePublishedAddModule}
              onDeleteModule={handlePublishedDelete}
              onUpdateModule={handlePublishedUpdate}
            />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No modules in this course.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {course && (
        <QuickModuleModal
          open={quickModuleOpen}
          onOpenChange={setQuickModuleOpen}
          courseId={course.id}
          onSuccess={(m) => router.push(`/hatch/admin/course/modules/${m.id}`)}
        />
      )}

      {course && (
        <CoursePublishModal
          course={course}
          isOpen={publishOpen}
          onClose={() => setPublishOpen(false)}
          onPublish={handlePublish}
          publishing={publishing}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => !open && setDeleteTargetId(null)}
        title="Delete this draft?"
        description="All modules in this draft will be removed. Published courses cannot be deleted here."
        confirmLabel="Delete draft"
        confirmVariant="destructive"
        onConfirm={confirmDeleteDraft}
      />

      <ConfirmModal
        open={Boolean(moduleToDelete)}
        onOpenChange={(open) => !open && setModuleToDelete(null)}
        title="Delete this module?"
        description={
          moduleToDelete
            ? `"${moduleToDelete.title}" and all its screens will be removed. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete module"
        confirmVariant="destructive"
        onConfirm={confirmDeleteModule}
      />

      <Dialog
        open={bulkUntitledOpen}
        onOpenChange={(o) => !bulkDeleting && setBulkUntitledOpen(o)}
      >
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle>Remove all untitled drafts?</DialogTitle>
            <DialogDescription>
              {untitledDrafts.length} draft{untitledDrafts.length === 1 ? '' : 's'} titled
              "Untitled" will be deleted. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={bulkDeleting}
              onClick={() => setBulkUntitledOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={bulkDeleting}
              onClick={() => void runBulkDeleteUntitled()}
            >
              {bulkDeleting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Working…
                </>
              ) : (
                'Remove all'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}