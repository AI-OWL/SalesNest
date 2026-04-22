'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Dna,
  Eye,
  FileStack,
  GraduationCap,
  Loader2,
  Pencil,
  PlusCircle,
  Send,
  Sparkles,
  Trash2,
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
import { DataTablePagination } from '@/components/ui/data-table-pagination';

const DRAFTS_PER_PAGE = 10;

// ── helpers ──────────────────────────────────────────────────────────────────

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

function moduleHasContent(m: Module): boolean {
  return (m.content_blocks?.length ?? 0) > 0;
}

// ── sub-components ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  if (status === 'ready') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        Ready
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
      Needs review
    </span>
  );
}

/** A collapsible module list used in both the live and draft sectionss */
function ModuleList({
  modules,
  onEdit,
  onDelete,
  onGenerate,
  generatingModuleId,
  generatingAll,
  saving,
}: {
  modules: Module[];
  onEdit: (id: string) => void;
  onDelete?: (m: { id: string; title: string }) => void;
  onGenerate?: (id: string) => void;
  generatingModuleId?: string | null;
  generatingAll?: boolean;
  saving?: boolean;
}) {
  return (
    <ul className="divide-y divide-border">
      {modules.map((m, idx) => {
        const isGen = generatingModuleId === m.id;
        const noContent = !moduleHasContent(m);
        return (
          <li
            key={m.id}
            className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{m.title}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <StatusBadge status={m.status} />
                <span className="text-xs text-muted-foreground">
                  {m.content_blocks?.length ?? 0} screens
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {onGenerate && noContent && !isGen && (
                <Button
                  size="sm"
                  className="gap-1 border-0 text-xs text-white"
                  style={{ background: 'var(--sn-warning)', padding: '4px 10px' }}
                  onClick={() => onGenerate(m.id)}
                  disabled={!!generatingModuleId || generatingAll}
                >
                  <Zap className="h-3 w-3" />
                  Generate
                </Button>
              )}
              {isGen && (
                <span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Generating…
                </span>
              )}
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => onEdit(m.id)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
              {onDelete && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onDelete({ id: m.id, title: m.title })}
                  disabled={saving}
                  aria-label={`Delete module ${m.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ── main component ────────────────────────────────────────────────────────────

export function CourseHub() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const {
    course,
    courses,
    saving,
    publishing,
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
  const [showDnaPanel, setShowDnaPanel] = useState(false);
  const [draftsPage, setDraftsPage] = useState(1);
  const [showSavedDrafts, setShowSavedDrafts] = useState(false);
  const [liveModulesExpanded, setLiveModulesExpanded] = useState(true);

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

  const sortedDraftModules = useMemo(
    () => [...(course?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [course?.modules]
  );

  const sortedLiveModules = useMemo(
    () => [...(publishedCourse?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [publishedCourse?.modules]
  );

  const readyCount = useMemo(() => sortedDraftModules.filter((m) => m.status === 'ready').length, [sortedDraftModules]);
  const draftModuleCount = sortedDraftModules.length - readyCount;
  const allModulesReady = sortedDraftModules.length > 0 && draftModuleCount === 0;
  const canPublish = !!course && course.status === 'draft' && allModulesReady && sortedDraftModules.length > 0;
  const hasDraft = course?.status === 'draft';
  const modulesWithNoContent = sortedDraftModules.filter((m) => !moduleHasContent(m));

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

  // ── render ────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">

      {/* ── SECTION 1: LIVE COURSE ──────────────────────────────────────── */}
      <section>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground px-0.5">
          Live course
        </p>

        {publishedLoading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : !publishedCourse ? (
          <div className="rounded-xl border border-dashed border-border bg-card px-5 py-6 text-center">
            <p className="text-sm font-medium text-foreground">No published course yet</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Build a draft below and publish it — your reps will be enrolled automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {/* Live course header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
                  <h2 className="truncate text-base font-semibold text-foreground">
                    {publishedCourse.title}
                  </h2>
                  <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Live
                  </span>
                  <span className="text-xs text-muted-foreground">v{publishedCourse.version}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {enrolledCount === null ? '…' : enrolledCount} enrolled
                  </span>
                  <span>{sortedLiveModules.length} modules</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => setPreviewOpen(true)}
                  disabled={!sortedLiveModules.length}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Preview
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleTryAsLearner}
                  disabled={enrollLoading}
                >
                  {enrollLoading
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <GraduationCap className="h-3.5 w-3.5" />}
                  Try as rep
                </Button>
              </div>
            </div>

            {/* Live modules toggle */}
            <button
              type="button"
              className="flex w-full items-center justify-between px-5 py-2.5 text-xs font-semibold text-muted-foreground hover:bg-muted/20 transition-colors"
              onClick={() => setLiveModulesExpanded((v) => !v)}
            >
              <span>
                {sortedLiveModules.filter(m => m.status === 'ready').length} of {sortedLiveModules.length} modules ready
              </span>
              {liveModulesExpanded
                ? <ChevronUp className="h-3.5 w-3.5" />
                : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {liveModulesExpanded && sortedLiveModules.length > 0 && (
              <ModuleList
                modules={sortedLiveModules}
                onEdit={(id) => router.push(`/hatch/admin/course/modules/${id}`)}
              />
            )}
          </div>
        )}

        {learnerError && (
          <p className="mt-2 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {learnerError}
          </p>
        )}
      </section>

      {/* ── SECTION 2: DRAFT / NEW COURSE ───────────────────────────────── */}
      <section>
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground px-0.5">
          {hasDraft ? 'Draft' : 'Start a new draft'}
        </p>

        {!hasDraft ? (
          /* ── No draft: show create options ────────────────────────────── */
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="grid gap-px bg-border sm:grid-cols-2">
              <button
                type="button"
                onClick={() => router.push(paths.courseCreate)}
                className="flex items-start gap-4 bg-card px-5 py-5 text-left transition-colors hover:bg-muted/30"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Sparkles className="h-5 w-5 text-primary" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">AI wizard</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Answer 3 quick questions — Hatch builds the full structure for you.
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                    Get started <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowDnaPanel((v) => !v)}
                className="flex items-start gap-4 bg-card px-5 py-5 text-left transition-colors hover:bg-muted/30"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/10">
                  <Dna className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">From Company DNA</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Skip the interview — auto-generate from your saved company profile.
                  </p>
                  <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                    {showDnaPanel ? 'Hide' : 'Generate'} <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </button>
            </div>

            {showDnaPanel && (
              <div className="border-t border-border bg-muted/20 p-5">
                <DnaCourseGeneratePanel />
              </div>
            )}
          </div>
        ) : (
          /* ── Has draft: show draft workspace ───────────────────────────── */
          <div className="overflow-hidden rounded-xl border border-amber-400/30 bg-card shadow-sm">
            {/* Draft header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="truncate text-base font-semibold text-foreground">{course!.title}</h2>
                  <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Draft
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-1.5 w-28 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        allModulesReady ? 'bg-emerald-500' : 'bg-primary'
                      )}
                      style={{
                        width: `${sortedDraftModules.length
                          ? Math.round((readyCount / sortedDraftModules.length) * 100)
                          : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-sm text-muted-foreground">
                    {readyCount} of {sortedDraftModules.length} modules ready
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {modulesWithNoContent.length > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs"
                    onClick={handleGenerateAll}
                    disabled={generatingAll}
                  >
                    {generatingAll
                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      : <Zap className="h-3.5 w-3.5" />}
                    {generatingAll ? 'Generating…' : `Generate ${modulesWithNoContent.length} empty`}
                  </Button>
                )}
                {canPublish ? (
                  <Button
                    size="sm"
                    className="gap-1.5 border-0 text-white"
                    style={{ background: 'var(--sn-red)' }}
                    onClick={() => setPublishOpen(true)}
                  >
                    <Send className="h-3.5 w-3.5" />
                    Publish
                  </Button>
                ) : sortedDraftModules.length > 0 ? (
                  <span className="text-xs text-muted-foreground">
                    {draftModuleCount} module{draftModuleCount !== 1 ? 's' : ''} still need review
                  </span>
                ) : null}
              </div>
            </div>

            {/* Module list header */}
            <div className="flex items-center justify-between border-b border-border px-5 py-2.5">
              <span className="text-xs font-semibold text-muted-foreground">Modules</span>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 text-xs"
                onClick={() => setQuickModuleOpen(true)}
                disabled={saving}
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Add module
              </Button>
            </div>

            {sortedDraftModules.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-muted/50">
                  <FileStack className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">No modules yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Click "Add module" to paste a document or PDF — Hatch generates the screens.
                  </p>
                </div>
              </div>
            ) : (
              <ModuleList
                modules={sortedDraftModules}
                onEdit={(id) => router.push(`/hatch/admin/course/modules/${id}`)}
                onDelete={setModuleToDelete}
                onGenerate={handleGenerateModule}
                generatingModuleId={generatingModuleId}
                generatingAll={generatingAll}
                saving={saving}
              />
            )}
          </div>
        )}
      </section>

      {/* ── SECTION 3: SAVED DRAFTS ─────────────────────────────────────── */}
      {draftCourses.length > 0 && (
        <section>
          <button
            type="button"
            className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground hover:text-foreground px-0.5"
            onClick={() => setShowSavedDrafts((v) => !v)}
          >
            Saved drafts ({draftCourses.length})
            {showSavedDrafts ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showSavedDrafts && (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <span className="text-sm font-semibold text-foreground">All drafts</span>
                {untitledDrafts.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs text-destructive"
                    style={{ borderColor: 'rgba(239,68,68,0.3)' }}
                    onClick={() => setBulkUntitledOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove {untitledDrafts.length} untitled
                  </Button>
                )}
              </div>
              <ul className="divide-y divide-border">
                {paginatedDrafts.map((d) => {
                  const isCurrent = course?.id === d.id;
                  const dModules = (d as any).modules as Module[] | undefined;
                  const total = dModules?.length ?? 0;
                  const withContent = dModules?.filter(moduleHasContent).length ?? 0;
                  return (
                    <li
                      key={d.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className={cn('text-sm font-medium', isUntitledDraftTitle(d.title) ? 'text-muted-foreground' : 'text-foreground')}>
                            {d.title || 'Untitled'}
                          </p>
                          {isCurrent && (
                            <span className="text-xs font-semibold text-primary">Current</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {total > 0 ? `${withContent}/${total} modules have content · ` : ''}{formatShortDate(d.created_at)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!isCurrent && (
                          <Button size="sm" variant="outline" className="text-xs" onClick={() => fetchCourse(d.id)}>
                            Continue
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
              {draftsTotalPages > 1 && (
                <DataTablePagination
                  currentPage={draftsPage}
                  totalPages={draftsTotalPages}
                  totalItems={draftCourses.length}
                  itemsPerPage={DRAFTS_PER_PAGE}
                  onPageChange={setDraftsPage}
                />
              )}
            </div>
          )}
        </section>
      )}

      {/* Start new draft link (when already has one) */}
      {hasDraft && (
        <div className="px-0.5">
          <button
            type="button"
            className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => router.push(paths.courseCreate)}
          >
            + Start a new course draft
          </button>
        </div>
      )}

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
            <p className="py-6 text-center text-sm text-muted-foreground">No modules in this course.</p>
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

      <Dialog open={bulkUntitledOpen} onOpenChange={(o) => !bulkDeleting && setBulkUntitledOpen(o)}>
        <DialogContent className="max-w-md border-border bg-card">
          <DialogHeader>
            <DialogTitle>Remove all untitled drafts?</DialogTitle>
            <DialogDescription>
              {untitledDrafts.length} draft{untitledDrafts.length === 1 ? '' : 's'} titled
              "Untitled" will be deleted. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" disabled={bulkDeleting} onClick={() => setBulkUntitledOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={bulkDeleting} onClick={() => void runBulkDeleteUntitled()}>
              {bulkDeleting ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Working…</>
              ) : 'Remove all'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
