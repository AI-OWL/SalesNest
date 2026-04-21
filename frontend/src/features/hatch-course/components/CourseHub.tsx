'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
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
  Send,
  Sparkles,
  Trash2,
  TriangleAlert,
  Users,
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
import {
  HATCH_BENTO_TILE_CLASS,
  HATCH_COURSE_HUB_SHELF_CLASS,
  HATCH_NESTED_INSET_TILE_CLASS,
  HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
  HATCH_TRAINING_PROGRAM_SHELL_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import {
  getBuildSectionCoachLine,
  getCourseOverviewCoach,
  getDraftModulesCoachLine,
  getLiveSectionCoachLine,
  getSavedDraftsCoachLine,
  type CourseOverviewCoach,
} from '@/features/hatch-course/lib/courseHubCoach';

/** Snapshot tiles — same flat surface as dashboard “Live cohort” panels (`bg-card`). */
const SNAPSHOT_METRIC_CARD =
  'border-border bg-card dark:border-white/10';

/** Course overview / draft panels — deeper shelf under lighter `bg-card` tiles (Hatch dashboard rhythm). */
const TRAINING_HUB_HERO = cn('relative z-0 overflow-hidden p-6 sm:p-8', HATCH_COURSE_HUB_SHELF_CLASS);
const TRAINING_HUB_PANEL = cn(
  'relative z-0 space-y-6 overflow-hidden p-5 sm:p-7',
  HATCH_COURSE_HUB_SHELF_CLASS,
  'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-gradient-to-r before:from-transparent before:via-zinc-400/25 before:to-transparent dark:before:via-white/10',
);

/** Framed list / table region — reads as a single “document” on the shelf. */
const HUB_TABLE_SHELL =
  'overflow-hidden rounded-2xl border border-border/80 bg-card/80 shadow-sm ring-1 ring-black/[0.02] dark:border-white/[0.08] dark:bg-[hsl(224_32%_12%)]/80 dark:ring-white/[0.04]';

const TRAINING_HUB_ICON_TILE_BASE =
  'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border shadow-sm ring-1 ring-black/[0.03] dark:ring-white/[0.05]';

function trainingHubIconTileClass(accent: 'emerald' | 'sky' | 'amber' | 'red') {
  const map = {
    emerald:
      'border-emerald-200/70 bg-gradient-to-br from-emerald-50/90 to-emerald-100/40 text-emerald-800 dark:border-emerald-400/15 dark:from-emerald-950/40 dark:to-emerald-950/20 dark:text-emerald-200',
    sky: 'border-sky-200/70 bg-gradient-to-br from-sky-50/90 to-sky-100/40 text-sky-800 dark:border-sky-400/15 dark:from-sky-950/40 dark:to-sky-950/20 dark:text-sky-200',
    amber:
      'border-amber-200/70 bg-gradient-to-br from-amber-50/90 to-amber-100/45 text-amber-900 dark:border-amber-400/15 dark:from-amber-950/35 dark:to-amber-950/18 dark:text-amber-200',
    red: 'border-red-200/60 bg-gradient-to-br from-[var(--sn-red-soft)] to-red-50/50 text-[var(--sn-red)] dark:border-white/10 dark:from-[var(--sn-red)]/15 dark:to-red-950/25',
  } as const;
  return cn(TRAINING_HUB_ICON_TILE_BASE, map[accent]);
}
const TRAINING_HUB_DARK_SHELL = cn(
  'relative z-0 overflow-hidden p-5 sm:p-8',
  HATCH_TRAINING_PROGRAM_SHELL_CLASS,
  'ring-1 ring-black/[0.06] dark:ring-white/[0.06]',
);

/** Build & extend — elevated cards on the program shell (exec / curriculum styling). */
const BUILD_ACTION_CARD = cn(
  HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
  'group relative flex h-full min-h-[260px] flex-col p-4 text-left transition-all duration-200',
  'before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-[1] before:h-px before:bg-gradient-to-r before:from-transparent before:via-zinc-400/35 before:to-transparent dark:before:via-white/14',
  'hover:-translate-y-0.5 hover:border-zinc-300/90 hover:shadow-lg motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:hover:border-white/16 sm:min-h-[280px] sm:p-5',
);
const BUILD_ICON_WELL = cn(
  'mb-4 flex h-24 shrink-0 items-center justify-center rounded-xl border border-zinc-200/80 bg-gradient-to-b from-zinc-50 to-zinc-100/80 shadow-sm dark:border-white/10 dark:from-zinc-800/40 dark:to-zinc-900/50',
);

/** Company DNA tiles — teal (clear of purple/fuchsia); pairs with document cyan + wizard red. */
const BUILD_DNA_ICON_WELL = cn(
  'mb-4 flex h-24 shrink-0 items-center justify-center rounded-xl border border-teal-200/60 bg-gradient-to-br from-teal-50/95 to-teal-100/50 text-teal-900 shadow-sm dark:border-teal-400/15 dark:from-teal-950/45 dark:to-teal-950/22 dark:text-teal-100',
);

/** Document path — cyan frame tuned for clarity on the dark shell. */
const BUILD_DOC_ICON_WELL = cn(
  'mb-4 flex h-24 shrink-0 items-center justify-center rounded-xl border border-cyan-200/60 bg-gradient-to-br from-cyan-50/90 to-sky-50/40 text-cyan-900 shadow-sm dark:border-cyan-500/15 dark:from-cyan-950/40 dark:to-slate-900/40 dark:text-cyan-100',
);

/** Fills vertical space in wizard tiles — numbered flow, brand red only. */
function BuildWizardStepsFiller() {
  const steps = ['Audience & goals', 'Topics & tone', 'Outline & modules'] as const;
  return (
    <div
      className={cn(
        HATCH_NESTED_INSET_TILE_CLASS,
        'mt-3 flex min-h-[5.75rem] flex-1 flex-col justify-center px-3 py-3',
        'border-zinc-200/70 bg-zinc-50/80 dark:border-white/10 dark:bg-white/[0.04]',
      )}
    >
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">In the wizard</p>
      <ol className="mt-2 space-y-2">
        {steps.map((label, i) => (
          <li key={label} className="flex items-center gap-2.5 text-[11px] leading-snug">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-zinc-300/80 bg-white text-[10px] font-bold tabular-nums text-[var(--sn-red)] shadow-sm dark:border-white/15 dark:bg-white/[0.06]">
              {i + 1}
            </span>
            <span className="text-muted-foreground">{label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Short blurb under DNA card copy so the tile does not feel hollow. */
function BuildDnaContextFiller() {
  return (
    <div
      className={cn(
        HATCH_NESTED_INSET_TILE_CLASS,
        'mt-3 flex min-h-[4.5rem] flex-1 flex-col justify-center border-dashed px-3 py-3 text-[11px] leading-relaxed text-muted-foreground',
        'border-zinc-300/60 bg-zinc-50/60 dark:border-white/12 dark:bg-white/[0.03]',
      )}
    >
      <span className="font-medium text-foreground/90">Uses your saved profile</span>
      <span className="mt-1 block">
        Products, positioning, and buyer context flow straight into generated modules — edit screens after.
      </span>
    </div>
  );
}

/** Extra context in the document tile — keeps the card visually weighted. */
function BuildModuleDocMiddleFiller() {
  return (
    <div
      className={cn(
        HATCH_NESTED_INSET_TILE_CLASS,
        'mt-3 flex min-h-[4rem] flex-1 flex-col justify-center px-3 py-2.5 text-[11px] leading-relaxed text-muted-foreground',
        'border-cyan-200/50 bg-cyan-50/40 dark:border-white/10 dark:bg-cyan-950/20',
      )}
    >
      <span className="font-medium text-foreground/90 dark:text-cyan-100/90">Best for</span>
      <p className="mt-1">PDFs, pasted enablement docs, pricing grids, or long-form product notes.</p>
    </div>
  );
}

/** Matches `SessionsPageClient` session table page size */
const DRAFTS_PER_PAGE = 10;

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

/** Section kicker — color matches SalesNest home metric accents per section. */
function SectionLabel({
  children,
  accent = 'red',
}: {
  children: ReactNode;
  accent?: 'red' | 'violet' | 'emerald' | 'sky' | 'amber' | 'cyan' | 'fuchsia' | 'teal';
}) {
  const bar = {
    red: 'bg-[var(--sn-red)]',
    violet: 'bg-gradient-to-b from-violet-400 to-fuchsia-500',
    emerald: 'bg-emerald-500',
    sky: 'bg-sky-500',
    amber: 'bg-amber-500',
    cyan: 'bg-cyan-500',
    fuchsia: 'bg-fuchsia-500',
    teal: 'bg-teal-500',
  }[accent];
  const text = {
    red: 'text-[var(--sn-red)]',
    violet: 'text-violet-800 dark:text-violet-300',
    emerald: 'text-emerald-800 dark:text-emerald-300',
    sky: 'text-sky-800 dark:text-sky-300',
    amber: 'text-amber-900 dark:text-amber-300',
    cyan: 'text-cyan-800 dark:text-cyan-300',
    fuchsia: 'text-fuchsia-900 dark:text-fuchsia-300',
    teal: 'text-teal-900 dark:text-teal-300',
  }[accent];
  return (
    <div className="mb-4 flex items-center gap-2.5">
      <span className={cn('h-3 w-0.5 shrink-0 rounded-full', bar)} aria-hidden />
      <p className={cn('text-[11px] font-bold uppercase tracking-[0.12em]', text)}>{children}</p>
    </div>
  );
}

function CoachBanner({ coach }: { coach: CourseOverviewCoach }) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border bg-card p-4 text-foreground shadow-sm sm:p-5',
        'ring-1 ring-black/[0.03] dark:ring-white/[0.06]',
      )}
      role="status"
    >
      <div className="flex gap-3 sm:gap-4">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-muted/50 shadow-sm dark:border-white/10 dark:bg-muted/25"
          aria-hidden
        >
          <Sparkles className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              AI coach
            </p>
            <p className="mt-1 text-base font-semibold leading-snug text-foreground">{coach.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{coach.summary}</p>
          </div>
          {coach.bullets.length > 0 ? (
            <ul className="list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-foreground/95">
              {coach.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          ) : null}
          <p className="text-[10px] leading-normal text-muted-foreground/85">
            Smart tips from your live course, draft, and modules — updated as you work.
          </p>
        </div>
      </div>
    </div>
  );
}

function InlineCoachLine({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        'mt-3 flex gap-2.5 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground',
        'dark:bg-muted/25 dark:text-foreground/85 sm:text-sm',
      )}
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <p className="min-w-0 flex-1">{children}</p>
    </div>
  );
}

/** Status pill */
function StatusPill({ status }: { status: string }) {
  const ready = status === 'ready';
  return (
    <span
      className={cn(
        'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
        ready
          ? 'border-border/60 bg-emerald-500/10 text-emerald-800 dark:border-white/10 dark:bg-emerald-950/40 dark:text-emerald-300'
          : 'border-transparent',
      )}
      style={
        ready
          ? undefined
          : { background: 'var(--sn-warning-soft)', color: 'var(--sn-warning)' }
      }
    >
      {ready ? 'Ready' : 'Needs review'}
    </span>
  );
}

function AddModulesDraftTips() {
  return (
    <div
      className={cn(
        'flex items-start gap-3 rounded-xl border border-amber-200/60 bg-gradient-to-br from-amber-50/90 to-card px-4 py-3 text-left text-xs shadow-sm',
        'dark:border-amber-500/15 dark:from-amber-950/25 dark:to-card',
        'ring-1 ring-amber-900/[0.04] dark:ring-amber-400/10',
      )}
    >
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <div className="min-w-0 flex-1 space-y-2">
        <p className="font-bold text-foreground">Tips for this draft</p>
        <ul className="list-disc space-y-1.5 pl-4 leading-relaxed text-muted-foreground">
          <li>
            <span className="font-medium text-foreground">Handbooks & PDFs</span> — Module from document turns them into
            screens you can edit.
          </li>
          <li>
            <span className="font-medium text-foreground">Quality bar</span> — Open each module from{' '}
            <span className="font-semibold text-foreground">Draft modules</span>, mark <strong>Ready</strong> when you are
            happy, then publish.
          </li>
          <li>
            <span className="font-medium text-foreground">Order</span> — Reorder modules in{' '}
            <span className="font-semibold text-foreground">Draft modules</span> when you are ready.
          </li>
        </ul>
      </div>
    </div>
  );
}

/** Draft progress bar */
function DraftProgress({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 w-20 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[var(--sn-red)] via-red-500 to-[var(--sn-red)] transition-all"
          style={{ width: `${pct}%` }}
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

  const [draftsPage, setDraftsPage] = useState(1);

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

  const draftsTotalPages = useMemo(
    () => Math.max(1, Math.ceil(draftCourses.length / DRAFTS_PER_PAGE)),
    [draftCourses.length]
  );

  const paginatedDrafts = useMemo(() => {
    const start = (draftsPage - 1) * DRAFTS_PER_PAGE;
    return draftCourses.slice(start, start + DRAFTS_PER_PAGE);
  }, [draftCourses, draftsPage]);

  useEffect(() => {
    setDraftsPage((p) => Math.min(p, draftsTotalPages));
  }, [draftsTotalPages]);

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

  const overviewCoach = useMemo(
    () =>
      getCourseOverviewCoach({
        publishedLoading,
        publishedCourse,
        enrolledCount,
        course,
        hasDraft,
        sortedModules,
        readyCount,
        modulesWithNoContent,
        canPublish,
        draftCourseCount: draftCourses.length,
        untitledDraftCount: untitledDrafts.length,
      }),
    [
      publishedLoading,
      publishedCourse,
      enrolledCount,
      course,
      hasDraft,
      sortedModules,
      readyCount,
      modulesWithNoContent,
      canPublish,
      draftCourses.length,
      untitledDrafts.length,
    ]
  );

  const liveCoachLine = useMemo(
    () => getLiveSectionCoachLine({ publishedLoading, publishedCourse, enrolledCount }),
    [publishedLoading, publishedCourse, enrolledCount]
  );

  const buildCoachLine = useMemo(
    () => getBuildSectionCoachLine({ hasDraft, courseTitle: course?.title }),
    [hasDraft, course?.title]
  );

  const draftModulesCoachLine = useMemo(
    () =>
      getDraftModulesCoachLine({
        course,
        sortedModules,
        readyCount,
        draftModuleCount,
      }),
    [course, sortedModules, readyCount, draftModuleCount]
  );

  const savedDraftsCoachLine = useMemo(
    () =>
      getSavedDraftsCoachLine({
        draftCourseCount: draftCourses.length,
        untitledDraftCount: untitledDrafts.length,
      }),
    [draftCourses.length, untitledDrafts.length]
  );

  // ── handlers ─────────────────────────────────────────────────────────────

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
    <div className="relative space-y-8 sm:space-y-10">
      {/* ── Overview — snapshot, AI coach, metric tiles ─ */}
      <div className={cn(TRAINING_HUB_HERO, 'relative overflow-hidden')}>
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-6">
          <div className={trainingHubIconTileClass('emerald')} aria-hidden>
            <Map className="h-6 w-6" />
          </div>
          <div className="min-w-0 flex-1 space-y-5">
            <div>
              <SectionLabel accent="emerald">Snapshot</SectionLabel>
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">Course overview</h2>
              <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                Live publish, enrollments, and draft progress — with a coach that surfaces the next best
                action.
              </p>
            </div>
            <CoachBanner coach={overviewCoach} />
            <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-5 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: 'Live course',
                  value: publishedLoading ? (
                    <span className="inline-flex items-center gap-2 text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading…
                    </span>
                  ) : publishedCourse ? (
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden />
                      <span className="line-clamp-2 font-semibold leading-snug text-foreground">
                        {publishedCourse.title}
                      </span>
                    </span>
                  ) : (
                    <span className="font-semibold text-muted-foreground">None yet</span>
                  ),
                  hint: publishedCourse
                    ? `v${String(publishedCourse.version)} · ${publishedCourse.modules?.length ?? 0} modules`
                    : 'Publish a draft to go live',
                  icon: BookOpen,
                },
                {
                  label: 'Enrolled reps',
                  value:
                    publishedLoading ? (
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                      </span>
                    ) : !publishedCourse ? (
                      <span className="font-semibold text-muted-foreground">—</span>
                    ) : (
                      <span className="text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-[1.65rem]">
                        {enrolledCount === null ? '…' : enrolledCount.toLocaleString()}
                      </span>
                    ),
                  hint: publishedCourse ? 'Learners on the live course' : 'Available after you publish',
                  icon: Users,
                },
                {
                  label: 'Working draft',
                  value:
                    hasDraft && course ? (
                      <span className="flex min-w-0 items-center gap-2">
                        <TriangleAlert
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--sn-warning)' }}
                        />
                        <span className="line-clamp-2 font-semibold leading-snug text-foreground">
                          {course.title}
                        </span>
                      </span>
                    ) : (
                      <span className="font-semibold text-muted-foreground">No draft</span>
                    ),
                  hint:
                    hasDraft && modulesWithNoContent.length > 0
                      ? `${modulesWithNoContent.length} module${modulesWithNoContent.length !== 1 ? 's' : ''} need content`
                      : hasDraft && allModulesReady
                        ? 'All modules ready'
                        : 'Start or open a draft below',
                  icon: Pencil,
                },
                {
                  label: 'Draft progress',
                  value: course ? (
                    <span className="text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-[1.65rem]">
                      {readyCount}
                      <span className="text-lg font-semibold text-muted-foreground">
                        /{sortedModules.length}
                      </span>
                    </span>
                  ) : (
                    <span className="font-semibold text-muted-foreground">—</span>
                  ),
                  hint: course ? 'Modules marked ready' : 'Select a course to edit',
                  icon: ListChecks,
                },
              ].map(({ label, value, hint, icon: Icon }) => {
                return (
                  <div
                    key={label}
                    className={cn(
                      'rounded-xl border p-4 shadow-sm transition-shadow hover:shadow-md',
                      SNAPSHOT_METRIC_CARD,
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {label}
                      </span>
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    </div>
                    <div className="mt-2 min-h-[2.5rem] text-sm leading-snug">{value}</div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-4">
              {modulesWithNoContent.length > 0 && (
                <button
                  type="button"
                  onClick={handleGenerateAll}
                  disabled={generatingAll}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
                  style={{
                    background: 'var(--sn-warning-soft)',
                    borderColor: 'var(--sn-warning-border)',
                    color: 'var(--sn-warning)',
                  }}
                >
                  {generatingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5" />
                  )}
                  {generatingAll ? 'Generating…' : 'Generate all empty modules'}
                </button>
              )}
              {canPublish && (
                <button
                  type="button"
                  onClick={() => setPublishOpen(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border-0 px-3 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-[0.96]"
                  style={{
                    background: 'var(--sn-red)',
                    boxShadow: '0 2px 10px rgba(99,102,241,0.35)',
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  Publish now
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── LIVE COURSE — Training Hub hero pattern ─────────────────────── */}
      <section aria-labelledby="hub-live-heading">
        <div className={cn(TRAINING_HUB_HERO, 'relative overflow-hidden')}>
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
            <div className={trainingHubIconTileClass('sky')} aria-hidden>
              <BookOpen className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <SectionLabel accent="sky">Live for your team</SectionLabel>
              <h2 id="hub-live-heading" className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Rep-facing course
              </h2>
              <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
                The course your reps are enrolled in today.
              </p>
              {liveCoachLine ? <InlineCoachLine>{liveCoachLine}</InlineCoachLine> : null}
              <div className="mt-5 border-t border-border/60 pt-5">
                {publishedLoading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Loading…
                  </div>
                ) : !publishedCourse ? (
                  <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-12 text-center dark:border-white/10 dark:bg-muted/15 sm:px-10">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-card shadow-sm dark:border-white/10">
                      <BookOpen className="h-6 w-6 text-muted-foreground" />
                    </div>
                    <p className="text-sm font-bold text-foreground">Nothing published yet</p>
                    <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
                      Finish a draft below and click Publish — it will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] lg:items-stretch">
                    <div className="min-w-0">
                      <div className="flex items-start gap-3 rounded-xl border border-border bg-card px-4 py-3.5 text-left text-xs shadow-sm dark:border-white/10">
                        <Sparkles
                          className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-foreground">Live now</p>
                          <p className="mt-0.5 text-sm font-semibold leading-snug text-foreground">
                            {publishedCourse.title}
                          </p>
                          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                            Reps see this course in training. Use Preview or Try as rep to verify the
                            learner experience.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex min-h-0 flex-col justify-center rounded-xl border border-border bg-card px-3 py-3 shadow-sm dark:border-white/10">
                      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-sky-800/90 dark:text-sky-300/90">
                        At a glance
                      </p>
                      <dl className="grid grid-cols-3 gap-2 text-center sm:gap-3">
                        <div className="rounded-lg border border-border bg-card px-2 py-2 text-center shadow-sm dark:border-white/10">
                          <dt className="text-[10px] font-medium uppercase tracking-wide text-teal-800 dark:text-teal-300">
                            Version
                          </dt>
                          <dd className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                            {String(publishedCourse.version)}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-card px-2 py-2 text-center shadow-sm dark:border-white/10">
                          <dt className="text-[10px] font-medium uppercase tracking-wide text-amber-900 dark:text-amber-300">
                            Modules
                          </dt>
                          <dd className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                            {publishedCourse.modules?.length ?? 0}
                          </dd>
                        </div>
                        <div className="rounded-lg border border-border bg-card px-2 py-2 text-center shadow-sm dark:border-white/10">
                          <dt className="text-[10px] font-medium uppercase tracking-wide text-sky-800 dark:text-sky-300">
                            Enrolled
                          </dt>
                          <dd className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
                            {enrolledCount === null ? '…' : enrolledCount}
                          </dd>
                        </div>
                      </dl>
                    </div>
                    <div className="flex min-h-[2.25rem] shrink-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-stretch sm:justify-end sm:gap-2 lg:flex-col lg:items-stretch xl:flex-row xl:justify-end">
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
                          'gap-2 border font-semibold shadow-sm transition-colors',
                          'hover:bg-[var(--sn-bg-hover)]',
                          'focus-visible:ring-2 focus-visible:ring-[var(--sn-border-md)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--sn-bg-card)]',
                        )}
                        style={{
                          background: 'var(--sn-bg-card)',
                          borderColor: 'var(--sn-border-md)',
                          color: 'var(--sn-text-1)',
                        }}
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
            </div>
          </div>
        </div>
      </section>

      {/* ── Build & extend — calm panel + category tiles ─ */}
      <section aria-label="Build and extend">
        <div className={TRAINING_HUB_DARK_SHELL}>
          <div className="relative flex flex-col gap-6">
            {/* Column titles — same baseline */}
            <div className="grid gap-6 sm:gap-8 lg:grid-cols-2 lg:items-start">
              <div aria-labelledby="hub-new-heading">
                <SectionLabel>Start a new course</SectionLabel>
                <p id="hub-new-heading" className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  Creates a fresh draft. Your current draft stays until you switch or delete it.
                </p>
              </div>
              <div aria-labelledby="hub-add-heading">
                <SectionLabel accent="cyan">Add modules</SectionLabel>
                <p id="hub-add-heading" className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {hasDraft && course ? (
                    <>
                      Adding to <span className="font-semibold text-foreground">{course.title}</span> — your
                      current draft.
                    </>
                  ) : (
                    'Create or open a draft first.'
                  )}
                </p>
              </div>
            </div>

            <InlineCoachLine>{buildCoachLine}</InlineCoachLine>

            {!hasDraft ? (
              <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch lg:gap-6">
                <div className="flex flex-col gap-3">
                  <div className={BUILD_ACTION_CARD}>
                    <div className={cn(BUILD_ICON_WELL, 'text-[var(--sn-red)]')}>
                      <Sparkles className="h-9 w-9 sm:h-10 sm:w-10" aria-hidden />
                    </div>
                    <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">
                      AI Course Wizard
                    </span>
                    <span className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                      Answer 3 questions — Hatch builds the full structure for you.
                    </span>
                    <BuildWizardStepsFiller />
                    <div className="mt-auto pt-4">
                      <Button
                        className="w-full gap-2 rounded-xl border-0 text-white shadow-sm"
                        style={{ background: 'var(--sn-red)' }}
                        onClick={() => router.push(paths.courseCreate)}
                      >
                        Start wizard
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <div className={BUILD_ACTION_CARD}>
                    <div className={BUILD_DNA_ICON_WELL}>
                      <Dna className="h-9 w-9 sm:h-10 sm:w-10" aria-hidden />
                    </div>
                    <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">
                      From Company DNA
                    </span>
                    <span className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                      Skip the interview — auto-generate from your saved company profile.
                    </span>
                    <BuildDnaContextFiller />
                    <div className="mt-auto space-y-2 pt-4">
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full rounded-xl border-border dark:border-white/15 bg-muted/35 dark:bg-white/5 hover:bg-muted/60 dark:hover:bg-white/10"
                        onClick={() => router.push(paths.dna)}
                      >
                        Edit company DNA
                      </Button>
                      <DnaCourseGeneratePanel />
                    </div>
                  </div>
                </div>
                <div
                  className={cn(
                    HATCH_BENTO_TILE_CLASS,
                    'flex h-full min-h-[280px] flex-col items-center justify-center border-dashed px-6 py-10 text-center text-muted-foreground',
                    'border-zinc-300/70 bg-gradient-to-b from-zinc-50/90 via-card to-zinc-100/40 shadow-inner',
                    'ring-1 ring-black/[0.02] dark:border-white/12 dark:from-zinc-900/30 dark:via-card dark:to-zinc-950/40 dark:ring-white/[0.03]',
                  )}
                >
                  <p className="text-sm font-bold text-foreground">No draft open</p>
                  <p className="mt-2 max-w-xs text-xs leading-relaxed text-muted-foreground">
                    Use <span className="font-medium text-foreground">Start a new course</span> on the left, or
                    continue a draft from the list below.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2 lg:grid-rows-2 lg:items-stretch">
                <div className={BUILD_ACTION_CARD}>
                  <div className={cn(BUILD_ICON_WELL, 'text-[var(--sn-red)]')}>
                    <Sparkles className="h-9 w-9 sm:h-10 sm:w-10" aria-hidden />
                  </div>
                  <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">
                    AI Course Wizard
                  </span>
                  <span className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                    Answer 3 questions — Hatch builds the full structure for you.
                  </span>
                  <BuildWizardStepsFiller />
                  <div className="mt-auto pt-4">
                    <Button
                      className="w-full gap-2 rounded-xl border-0 text-white shadow-sm"
                      style={{ background: 'var(--sn-red)' }}
                      onClick={() => router.push(paths.courseCreate)}
                    >
                      Start wizard
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                <div className={BUILD_ACTION_CARD}>
                  <div className={BUILD_DOC_ICON_WELL}>
                    <FileStack className="h-8 w-8 sm:h-9 sm:w-9" aria-hidden />
                  </div>
                  <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">
                    Module from Document
                  </span>
                  <span className="mt-1 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                    Paste text or a PDF — Hatch generates a full draft module in ~2 minutes.
                  </span>
                  <BuildModuleDocMiddleFiller />
                  <div
                    className={cn(
                      'mt-3 rounded-xl border border-border px-3 py-2.5 text-[11px] leading-relaxed',
                      'bg-cyan-50/90 text-cyan-950 dark:border-white/10 dark:bg-muted/30',
                      'dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]',
                    )}
                  >
                    <span className="font-semibold text-cyan-900 dark:text-cyan-300">Tip:</span>{' '}
                    <span className="text-cyan-900/95 dark:text-foreground/90">
                      New product launch or pricing update? Use this path first.
                    </span>
                  </div>
                  <div className="mt-auto pt-4">
                    <button
                      type="button"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--sn-red)] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--sn-red-hover)] disabled:pointer-events-none disabled:opacity-50"
                      disabled={saving}
                      onClick={() => setQuickModuleOpen(true)}
                    >
                      <FileStack className="h-4 w-4 shrink-0" aria-hidden />
                      Choose document…
                    </button>
                  </div>
                </div>

                <div className={cn(BUILD_ACTION_CARD, 'min-h-0 lg:min-h-[280px]')}>
                  <div className={BUILD_DNA_ICON_WELL}>
                    <Dna className="h-9 w-9 sm:h-10 sm:w-10" aria-hidden />
                  </div>
                  <span className="text-[11px] font-bold leading-tight text-foreground sm:text-xs">
                    From Company DNA
                  </span>
                  <span className="mt-1 line-clamp-2 text-[10px] leading-snug text-muted-foreground sm:text-[11px]">
                    Skip the interview — auto-generate from your saved company profile.
                  </span>
                  <BuildDnaContextFiller />
                  <div className="mt-auto min-h-0 space-y-2 pt-4">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full rounded-xl border-border dark:border-white/15 bg-muted/35 dark:bg-white/5 hover:bg-muted/60 dark:hover:bg-white/10"
                      onClick={() => router.push(paths.dna)}
                    >
                      Edit company DNA
                    </Button>
                    <DnaCourseGeneratePanel />
                  </div>
                </div>

                <div className="flex min-h-0 flex-col gap-3 lg:min-h-[280px]">
                  <div className={cn(BUILD_ACTION_CARD, 'min-h-0 flex-1 justify-between py-5 sm:py-6')}>
                    <div className="flex flex-col gap-4">
                      <div className="flex items-start gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-[var(--sn-red)]/10 text-[var(--sn-red)] dark:border-white/10 sm:h-14 sm:w-14">
                          <ListChecks className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.25} aria-hidden />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-base font-semibold text-foreground sm:text-lg">Draft modules</p>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            {sortedModules.length === 0
                              ? 'After you add content from a document, your modules appear below — open each one to edit screens and mark it ready.'
                              : allModulesReady
                                ? 'Every module is marked ready. Scroll down to publish or double-check order and copy.'
                                : draftModuleCount > 0
                                  ? `${draftModuleCount} module${draftModuleCount !== 1 ? 's' : ''} still need review before you can publish.`
                                  : 'Review order and content in the list below, then publish when you are satisfied.'}
                          </p>
                          {sortedModules.length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center gap-3">
                              <div
                                className="h-2 min-w-[6rem] flex-1 overflow-hidden rounded-full sm:max-w-[12rem]"
                                style={{ background: 'var(--sn-border)' }}
                              >
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${sortedModules.length ? Math.round((readyCount / sortedModules.length) * 100) : 0}%`,
                                    background: 'var(--sn-red)',
                                  }}
                                />
                              </div>
                              <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                                {readyCount} / {sortedModules.length} ready
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full gap-2 rounded-xl border-border py-4 text-sm font-semibold dark:border-white/15 bg-muted/35 dark:bg-white/5 hover:bg-muted/60 dark:hover:bg-white/10 sm:py-5"
                        onClick={scrollToModules}
                      >
                        <ListChecks className="h-4 w-4 shrink-0" />
                        Go to draft modules
                        <ChevronRight className="h-4 w-4 shrink-0 opacity-70" />
                      </Button>
                    </div>
                  </div>
                  <AddModulesDraftTips />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── DRAFT MODULES — Training Hub “practice scenarios” panel ─────── */}
      <section id="hub-modules" className="scroll-mt-8">
        <div className={cn(TRAINING_HUB_PANEL, 'relative overflow-hidden')}>
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
              <div className={trainingHubIconTileClass('amber')} aria-hidden>
                <LayoutGrid className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <SectionLabel accent="amber">
                  {course ? `Draft modules — ${course.title}` : 'Draft modules'}
                </SectionLabel>
                <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {course
                    ? course.status === 'draft'
                      ? 'Not live until you publish. Mark each module ready when satisfied.'
                      : 'This course is published.'
                    : courses.length > 1
                      ? 'Pick a course from the dropdown at the top.'
                      : 'Start a course above — modules will show here.'}
                </p>
                {draftModulesCoachLine ? (
                  <InlineCoachLine>{draftModulesCoachLine}</InlineCoachLine>
                ) : null}
              </div>
            </div>
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">
              {canPublish && (
                <Button
                  size="sm"
                  className="gap-1.5 border-0 text-white"
                  style={{ background: 'var(--sn-red)' }}
                  onClick={() => setPublishOpen(true)}
                >
                  <Send className="h-3.5 w-3.5" />
                  Publish
                </Button>
              )}
              {!canPublish && sortedModules.length > 0 && draftModuleCount > 0 && (
                <span className="text-right text-xs text-muted-foreground sm:max-w-[12rem]">
                  Fix {draftModuleCount} draft{draftModuleCount > 1 ? 's' : ''} to enable publish
                </span>
              )}
            </div>
          </div>

          <div className={HUB_TABLE_SHELL}>
            {!course ? (
              <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 px-6 py-12 text-center dark:border-white/10 dark:bg-muted/15 sm:px-10">
                <LayoutGrid className="mx-auto mb-3 h-10 w-10 text-amber-600/75 dark:text-amber-400/80" />
                <p className="text-sm font-bold text-foreground">No course selected</p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {courses.length > 1
                    ? 'Pick a course from the dropdown, or start one above.'
                    : 'Use Start a new course above.'}
                </p>
              </div>
            ) : sortedModules.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 px-6 py-12 text-center dark:border-white/10 dark:bg-muted/15 sm:px-10">
                <ListChecks className="mx-auto mb-3 h-10 w-10 text-cyan-600/75 dark:text-cyan-400/80" />
                <p className="text-sm font-bold text-foreground">No modules yet</p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                Add one with <span className="font-medium">Module from document</span> above.
                </p>
              </div>
            ) : (
            <>
              {/* Health banner */}
              <div
                className={cn(
                  'flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 text-sm dark:border-white/10',
                  allModulesReady &&
                    'bg-emerald-500/[0.06] text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-300',
                )}
                style={
                  allModulesReady
                    ? undefined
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
                    <ListChecks className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    <span className="text-emerald-700 dark:text-emerald-300">All modules ready — you can publish.</span>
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
              <ul className="divide-y divide-border bg-card">
                {sortedModules.map((m, idx) => {
                  const isGenerating = generatingModuleId === m.id;
                  const noContent = !moduleHasContent(m);
                  return (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-[var(--sn-bg-hover)]"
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
        </div>
      </section>

      {/* ── SAVED DRAFTS — same panel treatment as practice scenarios ───── */}
      <section aria-labelledby="hub-drafts-heading">
        <div className={cn(TRAINING_HUB_PANEL, 'relative overflow-hidden')}>
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
              <div className={trainingHubIconTileClass('sky')} aria-hidden>
                <BookOpen className="h-6 w-6" />
              </div>
              <div className="min-w-0 flex-1">
                <SectionLabel accent="sky">Saved drafts</SectionLabel>
                <p id="hub-drafts-heading" className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {courses.length > 1
                    ? 'Continue a different draft or clean up old ones.'
                    : 'Your current draft is shown in the modules section above.'}
                </p>
                {savedDraftsCoachLine ? (
                  <InlineCoachLine>{savedDraftsCoachLine}</InlineCoachLine>
                ) : null}
              </div>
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

          <div className={HUB_TABLE_SHELL}>
            {draftCourses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 px-6 py-12 text-center dark:border-white/10 dark:bg-muted/15 sm:px-10">
                <BookOpen className="mx-auto mb-3 h-8 w-8 text-sky-600/75 dark:text-sky-400/80" />
                <p className="text-sm font-bold text-foreground">No extra drafts</p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  One draft at a time is perfectly normal.
                </p>
              </div>
            ) : (
            <>
            <ul
              className="divide-y divide-border bg-card"
            >
              {paginatedDrafts.map((d) => {
                const isCurrent = course?.id === d.id;
                const dModules = (d as any).modules as Module[] | undefined;
                const total = dModules?.length ?? 0;
                const withContent = dModules?.filter(moduleHasContent).length ?? 0;
                const pct = total > 0 ? Math.round((withContent / total) * 100) : 0;

                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-4 transition-colors hover:bg-[var(--sn-bg-hover)]"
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
            <DataTablePagination
              currentPage={draftsPage}
              totalPages={draftsTotalPages}
              totalItems={draftCourses.length}
              itemsPerPage={DRAFTS_PER_PAGE}
              onPageChange={setDraftsPage}
            />
            </>
            )}
          </div>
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