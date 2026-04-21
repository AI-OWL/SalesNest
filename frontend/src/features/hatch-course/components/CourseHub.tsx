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
  ChevronRight,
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

  const readyCount = useMemo(() => sortedModules.filter((m) => m.status === 'ready').length, [sortedModules]);
  const draftModuleCount = sortedModules.length - readyCount;
  const allModulesReady = sortedModules.length > 0 && draftModuleCount === 0;
  const canPublish = !!course && course.status === 'draft' && allModulesReady && sortedModules.length > 0;
  const hasDraft = course?.status === 'draft';
  const modulesWithNoContent = sortedModules.filter((m) => !moduleHasContent(m));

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
    <div className="space-y-6">

      {/* ── LIVE COURSE BANNER ─────────────────────────────────────────── */}
      {!publishedLoading && publishedCourse && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 dark:border-emerald-500/20 dark:bg-emerald-500/[0.08]">
          <div className="flex items-center gap-2.5 text-sm text-foreground">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <span className="font-semibold">{publishedCourse.title}</span>
            <span className="text-muted-foreground">is live</span>
            {enrolledCount !== null && (
              <span className="flex items-center gap-1 text-muted-foreground">
                <Users className="h-3.5 w-3.5" />
                {enrolledCount} enrolled
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={() => setPreviewOpen(true)}
              disabled={!publishedCourse.modules?.length}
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
              {enrollLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <GraduationCap className="h-3.5 w-3.5" />}
              Try as rep
            </Button>
          </div>
        </div>
      )}
      {learnerError && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {learnerError}
        </p>
      )}

      {/* ── MAIN CONTENT ────────────────────────────────────────────────── */}
      {!course ? (
        /* ── NO DRAFT: Create your course ──────────────────────────────── */
        <div className="rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
          <div className="mx-auto max-w-sm space-y-2">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-muted/50 shadow-sm">
              <BookOpen className="h-6 w-6 text-muted-foreground" />
            </div>
            <h2 className="text-lg font-semibold text-foreground">
              {publishedCourse ? 'Start a new course draft' : 'Create your course'}
            </h2>
            <p className="text-sm text-muted-foreground">
              Choose how you want to build — AI wizard walks you through it step by step, or generate instantly from your company profile.
            </p>
          </div>

          <div className="mx-auto mt-8 grid max-w-lg gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => router.push(paths.courseCreate)}
              className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                <Sparkles className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="font-semibold text-foreground">AI wizard</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Answer 3 quick questions — Hatch builds the full structure for you.
                </p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-primary">
                Get started <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowDnaPanel((v) => !v)}
              className="flex flex-col items-start gap-3 rounded-xl border border-border bg-card p-5 text-left shadow-sm transition hover:border-teal-400/40 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500/10">
                <Dna className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              </div>
              <div>
                <p className="font-semibold text-foreground">From Company DNA</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Skip the interview — auto-generate from your saved company profile.
                </p>
              </div>
              <span className="mt-auto inline-flex items-center gap-1 text-xs font-semibold text-teal-600 dark:text-teal-400">
                {showDnaPanel ? 'Hide' : 'Generate'} <ChevronRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>

          {showDnaPanel && (
            <div className="mx-auto mt-4 max-w-lg rounded-xl border border-border bg-muted/30 p-4 text-left">
              <DnaCourseGeneratePanel />
            </div>
          )}

          {/* Other drafts to continue */}
          {draftCourses.length > 0 && (
            <div className="mx-auto mt-6 max-w-lg">
              <button
                type="button"
                className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                onClick={() => setShowSavedDrafts((v) => !v)}
              >
                {showSavedDrafts ? 'Hide' : 'View'} {draftCourses.length} saved draft{draftCourses.length > 1 ? 's' : ''}
              </button>
            </div>
          )}
        </div>
      ) : (
        /* ── DRAFT IN PROGRESS ──────────────────────────────────────────── */
        <div className="space-y-4">

          {/* Draft header */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4 shadow-sm">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold text-foreground">{course.title}</h2>
                <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  Draft
                </span>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      allModulesReady ? 'bg-emerald-500' : 'bg-primary'
                    )}
                    style={{ width: `${sortedModules.length ? Math.round((readyCount / sortedModules.length) * 100) : 0}%` }}
                  />
                </div>
                <span className="text-sm text-muted-foreground">
                  {readyCount} of {sortedModules.length} modules ready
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
                  {generatingAll ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5" />}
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
                  Publish course
                </Button>
              ) : sortedModules.length > 0 ? (
                <span className="text-xs text-muted-foreground">
                  {draftModuleCount} module{draftModuleCount !== 1 ? 's' : ''} still need review
                </span>
              ) : null}
            </div>
          </div>

          {/* Module list */}
          <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {/* List header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h3 className="text-sm font-semibold text-foreground">Modules</h3>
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

            {sortedModules.length === 0 ? (
              <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-muted/50">
                  <FileStack className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">No modules yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Click "Add module" to paste a document or PDF — Hatch generates the screens for you.
                  </p>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {sortedModules.map((m, idx) => {
                  const isGenerating = generatingModuleId === m.id;
                  const noContent = !moduleHasContent(m);
                  return (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/30"
                    >
                      {/* Number */}
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold text-muted-foreground">
                        {idx + 1}
                      </span>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{m.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <StatusBadge status={m.status} />
                          <span className="text-xs text-muted-foreground">
                            {m.content_blocks?.length ?? 0} screens
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        {noContent && !isGenerating && (
                          <Button
                            size="sm"
                            className="gap-1 border-0 text-xs text-white"
                            style={{ background: 'var(--sn-warning)', padding: '4px 10px' }}
                            onClick={() => handleGenerateModule(m.id)}
                            disabled={!!generatingModuleId || generatingAll}
                          >
                            <Zap className="h-3 w-3" />
                            Generate
                          </Button>
                        )}
                        {isGenerating && (
                          <span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Generating…
                          </span>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 text-xs"
                          onClick={() => router.push(`/hatch/admin/course/modules/${m.id}`)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
            )}
          </div>

          {/* Start new course link */}
          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <button
              type="button"
              className="hover:text-foreground hover:underline underline-offset-2"
              onClick={() => router.push(paths.courseCreate)}
            >
              + Start a new course draft
            </button>
            {draftCourses.length > 1 && (
              <button
                type="button"
                className="hover:text-foreground hover:underline underline-offset-2"
                onClick={() => setShowSavedDrafts((v) => !v)}
              >
                {showSavedDrafts ? 'Hide' : 'View'} {draftCourses.length} saved drafts
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── SAVED DRAFTS ────────────────────────────────────────────────── */}
      {showSavedDrafts && draftCourses.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">Saved drafts</h3>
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
                      <p
                        className={cn(
                          'text-sm font-medium',
                          isUntitledDraftTitle(d.title) ? 'text-muted-foreground' : 'text-foreground'
                        )}
                      >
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
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs"
                        onClick={() => fetchCourse(d.id)}
                      >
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
