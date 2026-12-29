'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Rocket,
  UserPlus,
  Users,
} from 'lucide-react'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import {
  clearCachedLibraryCourse,
  getCachedLibraryCourse,
  setCachedLibraryCourse,
} from '@/lib/library/courseLessonNavCache'
import {
  countLessons,
  deriveCourseIncludes,
  resolveCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum, type CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { BlueprintCourseEditor } from '@/components/library/BlueprintCourseEditor'
import { CoursePublishModal } from '@/features/hatch-course/components/CoursePublishModal'
import {
  countModulesNeedingLessons,
} from '@/features/hatch-course/lib/moduleContentComplete'
import {
  normalizeHatchModuleStatus,
  useHatchCourseStore,
  type Course,
  type Module,
} from '@/store/hatchCourseStore'
import { useToast, Toast } from '@/app/(shell)/settings/settings-sections'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import {
  ensureNewHireProgram,
  pollNewHireContentStatus,
} from '@/lib/library/ensureNewHireProgram'
import {
  generateHatchModuleContent,
  restoreHatchCourseToDraft,
  waitForHatchGeneration,
} from '@/lib/library/courseAdminApi'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'
import { libraryAudienceReviewLabel } from '@/lib/library/libraryAudienceLabels'
import { motion } from 'framer-motion'

type RegenMode = 'content'
type RegenStepStatus = 'pending' | 'in_progress' | 'completed'
type RegenStep = { id: string; label: string; status: RegenStepStatus }
type RegenRun = {
  mode: RegenMode
  percent: number
  statusMessage: string
  steps: RegenStep[]
  error: string | null
  done: boolean
  phase: 'content'
}

type HatchCourseDetailPayload = {
  id: string
  title: string
  description?: string | null
  status: string
  library_audience?: string | null
  modules: CurriculumModule[]
  updated_at?: string
  stale_module_count?: number
}

function statusPill(status: string) {
  const s = status.toLowerCase()
  if (s === 'published') {
    return { label: 'Live', className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  }
  if (s === 'archived') {
    return { label: 'Archived', className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
  }
  return { label: 'Draft', className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
}

const PAGE_SHELL = 'w-full min-w-0 bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

const BTN_SECONDARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-sn-sm font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]'
const BTN_PRIMARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-[color:var(--color-primary-text)] outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)] disabled:opacity-50'

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sn-sm tracking-[-0.01em] text-[color:var(--t2)]">
      <span className="text-[color:var(--t3)]" aria-hidden="true">{icon}</span>
      {label}
    </span>
  )
}

function payloadFromCache(courseId: string): HatchCourseDetailPayload | null {
  const cached = getCachedLibraryCourse(courseId)
  if (!cached) return null
  return {
    id: cached.id,
    title: formatLibraryCourseTitle(cached.title),
    status: cached.status || 'draft',
    library_audience: cached.library_audience ?? null,
    modules: cached.modules ?? [],
  }
}

function toPublishCourse(data: HatchCourseDetailPayload): Course {
  const modules = (data.modules ?? []).map(
    (m): Module => ({
      id: m.id,
      course_id: data.id,
      title: m.title,
      description: m.description ?? null,
      order_index: m.order_index ?? 0,
      is_required: true,
      has_milestone_call: false,
      has_assessment_quiz: false,
      milestone_call_config: null,
      assessment_quiz_config: null,
      status: normalizeHatchModuleStatus(m.status),
      block_flow: m.block_flow ?? null,
      content_blocks: (m.content_blocks ?? []).map((b) => ({
        id: b.id,
        module_id: m.id,
        block_type: b.block_type as Module['content_blocks'][number]['block_type'],
        order_index: b.order_index ?? 0,
        content: (b.content && typeof b.content === 'object'
          ? (b.content as Record<string, unknown>)
          : {}) as Record<string, any>,
        created_at: '',
        updated_at: '',
      })),
      created_at: '',
      updated_at: '',
    }),
  )
  return {
    id: data.id,
    organization_id: '',
    title: data.title,
    description: data.description ?? null,
    status: data.status,
    version: 1,
    created_by: '',
    published_at: null,
    modules,
    created_at: '',
    updated_at: data.updated_at ?? '',
    library_audience: data.library_audience,
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function moduleBlockIdMap(
  modules: { id: string; content_blocks?: { id: string }[] }[],
): Record<string, string> {
  return Object.fromEntries(
    modules.map((m) => [m.id, (m.content_blocks ?? []).map((b) => b.id).join(',')]),
  )
}

function allModulesRewritten(
  modules: { id: string; content_blocks?: { id: string }[] }[],
  baseline: Record<string, string>,
): boolean {
  const ids = Object.keys(baseline)
  if (ids.length === 0) return modulesHaveLessons(modules)
  return ids.every((id) => {
    const mod = modules.find((m) => m.id === id)
    if (!mod) return false
    const next = (mod.content_blocks ?? []).map((b) => b.id).join(',')
    return next.length > 0 && next !== baseline[id]
  })
}

function modulesHaveLessons(modules: { content_blocks?: unknown[] }[]): boolean {
  return modules.length > 0 && modules.every((m) => (m.content_blocks?.length ?? 0) > 0)
}

function stepsForRegenMode(): RegenStep[] {
  return [
    { id: 'start', label: 'Queue lesson rewrite', status: 'pending' },
    { id: 'lessons', label: 'Rewrite reads, quizzes, and practice', status: 'pending' },
  ]
}

function withActiveStep(steps: RegenStep[], activeId: string): RegenStep[] {
  const idx = steps.findIndex((s) => s.id === activeId)
  return steps.map((s, i) => ({
    ...s,
    status: i < idx ? 'completed' : i === idx ? 'in_progress' : 'pending',
  }))
}

function completeAllSteps(steps: RegenStep[]): RegenStep[] {
  return steps.map((s) => ({ ...s, status: 'completed' }))
}

const REGEN_TITLE = 'Regenerating content'

/** Admin/owner library course detail , About above curriculum on one scrollable page. */
export function LibraryCourseDetailAdminClient({ courseId }: { courseId: string }) {
  const { toast, show: showToast } = useToast()
  const publishCourse = useHatchCourseStore((s) => s.publishCourse)
  const publishing = useHatchCourseStore((s) => s.publishing)
  const initialCached = payloadFromCache(courseId)
  const [data, setData] = useState<HatchCourseDetailPayload | null>(initialCached)
  const [loading, setLoading] = useState(!initialCached)
  const [err, setErr] = useState<string | null>(null)
  const [enrollOpen, setEnrollOpen] = useState(false)
  const [goLiveOpen, setGoLiveOpen] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [contentBusy, setContentBusy] = useState(false)
  const [regenOpen, setRegenOpen] = useState(false)
  const [blueprintCourse, setBlueprintCourse] = useState<boolean | null>(null)
  const [regenRun, setRegenRun] = useState<RegenRun | null>(null)

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true
    if (!silent) setLoading(true)
    setErr(null)
    try {
      const res = await fetchLibraryCourseById<HatchCourseDetailPayload>(courseId)
      if (res.error || !res.data) {
        if (!silent) {
          setErr(res.error || 'Could not load course')
          setData(null)
        }
        return
      }
      setData({ ...res.data, title: formatLibraryCourseTitle(res.data.title) })
      setCachedLibraryCourse(courseId, {
        id: res.data.id,
        title: formatLibraryCourseTitle(res.data.title),
        status: res.data.status,
        library_audience: res.data.library_audience ?? null,
        modules: res.data.modules ?? [],
      })
    } finally {
      if (!silent) setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    clearCachedLibraryCourse(courseId)
    void load()
  }, [load, courseId])

  const contentEnsureRef = useRef(false)
  useEffect(() => {
    if (!data || contentEnsureRef.current) return

    const isNewHire = data.library_audience === 'new_hire'
    const emptyModules = [...(data.modules ?? [])].filter(
      (m) => (m.content_blocks?.length ?? 0) === 0,
    )

    if (isNewHire) {
      const dnaBackedEmpty = emptyModules.some((m) => {
        const idx = m.order_index ?? 0
        return idx >= 1 && idx <= 13
      })
      if (!dnaBackedEmpty) return
      contentEnsureRef.current = true
      void (async () => {
        const ensured = await ensureNewHireProgram()
        if (ensured.contentQueued) {
          const { waitForNewHireContent } = await import('@/lib/library/ensureNewHireProgram')
          await waitForNewHireContent()
        } else if (dnaBackedEmpty) {
          const st = await pollNewHireContentStatus()
          if (st.status === 'queued' || st.status === 'running') {
            const { waitForNewHireContent } = await import('@/lib/library/ensureNewHireProgram')
            await waitForNewHireContent()
          } else {
            const { error } = await generateHatchModuleContent(courseId)
            if (!error) await waitForHatchGeneration(courseId)
          }
        }
        await load()
      })()
      return
    }

    if (emptyModules.length === 0) return
    contentEnsureRef.current = true
    void (async () => {
      const { error } = await generateHatchModuleContent(courseId)
      if (!error) await waitForHatchGeneration(courseId)
      await load()
    })()
  }, [data, courseId, load])

  const sortedMods = useMemo(
    () => [...(data?.modules ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [data?.modules],
  )
  const totalLessons = useMemo(() => countLessons(sortedMods), [sortedMods])
  const duration = useMemo(() => resolveCourseDuration(sortedMods), [sortedMods])
  const includes = useMemo(() => deriveCourseIncludes(sortedMods), [sortedMods])
  const learnerReviewHref = useMemo(() => {
    const firstWithLessons = sortedMods.find((m) => (m.content_blocks?.length ?? 0) > 0)
    if (!firstWithLessons) return null
    return buildLibraryLearnerPreviewHref({
      courseId,
      moduleId: firstWithLessons.id,
      returnTo: libraryCourseDetailHref(courseId),
    })
  }, [sortedMods, courseId])

  const handleGoLive = useCallback(async () => {
    if (!data) return
    const ok = await publishCourse(courseId)
    if (!ok) {
      const storeError = useHatchCourseStore.getState().error
      showToast(storeError || 'Could not publish. Try again.', 'error')
      return
    }
    setGoLiveOpen(false)
    showToast('Course published. You can assign it to reps.', 'success')
    await load({ silent: true })
  }, [data, courseId, publishCourse, showToast, load])

  const handleRestore = useCallback(async () => {
    setRestoring(true)
    const result = await restoreHatchCourseToDraft(courseId)
    setRestoring(false)
    if (!result.ok) {
      showToast(result.error || 'Could not restore this course.', 'error')
      return
    }
    showToast('Course restored as a draft.', 'success')
    await useHatchCourseStore.getState().fetchAllCourses()
    await load({ silent: true })
  }, [courseId, load, showToast])

  const regenBusy = contentBusy
  const regenLocked = Boolean(regenRun && !regenRun.done && !regenRun.error)

  useEffect(() => {
    if (!regenLocked) return
    const cap = 88
    const id = window.setInterval(() => {
      setRegenRun((prev) => {
        if (!prev || prev.done || prev.error) return prev
        if (prev.percent >= cap) return prev
        const delta = prev.percent < 12 ? 3 : 1
        return { ...prev, percent: Math.min(cap, prev.percent + delta) }
      })
    }, 480)
    return () => window.clearInterval(id)
  }, [regenLocked])

  const patchRegen = useCallback((patch: Partial<RegenRun> & { replacePercent?: boolean }) => {
    setRegenRun((prev) => {
      if (!prev) return prev
      const { replacePercent, ...rest } = patch
      const next = { ...prev, ...rest }
      if (typeof rest.percent === 'number' && !rest.done && !rest.error && !replacePercent) {
        next.percent = Math.max(prev.percent, rest.percent)
      }
      return next
    })
  }, [])

  const waitForContentRebuild = useCallback(
    async (baseline: Record<string, string>) => {
      const deadline = Date.now() + 5 * 60_000
      while (Date.now() < deadline) {
        await sleep(2000)
        const res = await fetchLibraryCourseById<HatchCourseDetailPayload>(courseId)
        const modules = res.data?.modules ?? []
        const rewritten = allModulesRewritten(modules, baseline)
        patchRegen({
          statusMessage: rewritten
            ? 'Saving rewritten lessons…'
            : 'Rewriting lessons from Company Information…',
        })
        if (res.data) {
          setData({ ...res.data, title: formatLibraryCourseTitle(res.data.title) })
        }
        if (rewritten) return true
      }
      return false
    },
    [courseId, patchRegen],
  )

  const handleRegenerateCourse = useCallback(async () => {
    if (contentBusy || regenLocked) return
    const baseline = moduleBlockIdMap(data?.modules ?? [])
    setRegenRun({
      mode: 'content',
      percent: 6,
      statusMessage: 'Starting…',
      steps: withActiveStep(stepsForRegenMode(), 'start'),
      error: null,
      done: false,
      phase: 'content',
    })
    setContentBusy(true)

    try {
      patchRegen({
        statusMessage: 'Queuing lesson rewrite…',
        steps: withActiveStep(stepsForRegenMode(), 'start'),
      })
      const started = await generateHatchModuleContent(courseId)
      if (!started.ok) {
        patchRegen({
          error: started.error || 'Could not start regeneration.',
          statusMessage: 'Could not start',
        })
        showToast(started.error || 'Could not start regeneration.', 'error')
        return
      }
      patchRegen({
        percent: 12,
        statusMessage: 'Rewriting lessons from Company Information…',
        steps: withActiveStep(stepsForRegenMode(), 'lessons'),
      })
      const contentDone = await waitForContentRebuild(baseline)
      await load({ silent: true })
      if (!contentDone) {
        patchRegen({
          error: 'Content is still generating. Refresh this page in a few minutes.',
          statusMessage: 'Still generating',
        })
        showToast('Content is still generating. Refresh this page in a few minutes.', 'error')
        return
      }
      patchRegen({
        percent: 100,
        done: true,
        statusMessage: 'Course content updated.',
        steps: completeAllSteps(stepsForRegenMode()),
      })
      showToast('Course content updated.', 'success')
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not regenerate this course.'
      patchRegen({ error: message, statusMessage: 'Regeneration paused' })
      showToast(message, 'error')
    } finally {
      setContentBusy(false)
    }
  }, [
    contentBusy,
    courseId,
    data?.modules,
    load,
    patchRegen,
    regenLocked,
    showToast,
    waitForContentRebuild,
  ])

  if (loading) {
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex min-h-0 flex-1')} aria-busy="true">
          <RouteMorphLoading label="Loading course" variant="embedded" />
        </div>
      </CourseDetailShell>
    )
  }

  if (err || !data) {
    const errLine =
      err && err !== 'Not Found' && err !== 'Not found'
        ? err
        : 'This course is missing or you may not have access. Open another course from the Library tab.'
    return (
      <CourseDetailShell>
        <div className={cn(PAGE_SCROLL, 'flex flex-col items-center justify-center gap-3 text-center')}>
          <p className="text-sn-md font-semibold text-[color:var(--t1)]">We couldn’t open this course</p>
          <p className="max-w-md text-sn-base leading-relaxed text-[color:var(--t2)]">{errLine}</p>
          <Link
            href="/library?tab=courses"
            className="mt-2 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
          >
            ← Back to library
          </Link>
        </div>
      </CourseDetailShell>
    )
  }

  const aud = libraryAudienceReviewLabel(data.library_audience)
  const isNewHire = data.library_audience === 'new_hire'
  const pill = statusPill(data.status)
  const statusKey = data.status.toLowerCase()
  const isDraft = statusKey === 'draft'
  const isLive = statusKey === 'published'
  const isArchived = statusKey === 'archived'
  const modulesNeedingLessons = countModulesNeedingLessons(sortedMods, {
    libraryAudience: data?.library_audience,
  })
  const canPublish = isDraft && modulesNeedingLessons === 0 && sortedMods.length > 0
  const noLessonsYet = modulesNeedingLessons === sortedMods.length && sortedMods.length > 0
  const showRegenCourse = !isArchived
  const publishCoursePayload = toPublishCourse(data)

  return (
    <CourseDetailShell>
      <div className={PAGE_SCROLL}>
        <header className="shrink-0 antialiased">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href="/library?tab=courses"
              className="inline-flex items-center gap-1.5 text-sn-xs font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Library
            </Link>

            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>
                <h1 className="mb-2 text-sn-xl font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>
                {data.description?.trim() && (
                  <p className="mb-3 max-w-2xl text-sn-sm font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
                    {data.description.trim()}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <StatChip icon={<BookOpen className="size-3.5" />} label={`${sortedMods.length} modules`} />
                  <StatChip icon={<FileText className="size-3.5" />} label={`${totalLessons} lessons`} />
                  {duration.chipLabel ? (
                    <StatChip icon={<Clock className="size-3.5" />} label={duration.chipLabel} />
                  ) : null}
                  {aud && <StatChip icon={<Users className="size-3.5" />} label={aud} />}
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sn-xs font-bold uppercase tracking-wide', pill.className)}>
                    <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
                    {pill.label}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1">
                {learnerReviewHref ? (
                  <Link href={learnerReviewHref} className={BTN_SECONDARY}>
                    <Play className="size-3.5" aria-hidden="true" />
                    Review as learner
                  </Link>
                ) : null}
                {showRegenCourse ? (
                  <button
                    type="button"
                    className={BTN_SECONDARY}
                    disabled={regenBusy || noLessonsYet}
                    onClick={() => {
                      setRegenRun(null)
                      setRegenOpen(true)
                    }}
                    title={
                      noLessonsYet
                        ? 'Generate lessons before regenerating'
                        : 'Rewrite all lessons from Company Information'
                    }
                  >
                    {regenBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="size-3.5" aria-hidden="true" />
                    )}
                    {regenBusy ? 'Regenerating…' : 'Regenerate course'}
                  </button>
                ) : null}
                {isDraft ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    disabled={!canPublish}
                    onClick={() => setGoLiveOpen(true)}
                    title={
                      !canPublish
                        ? modulesNeedingLessons > 0
                          ? `Generate content for ${modulesNeedingLessons} module${modulesNeedingLessons === 1 ? '' : 's'} before publishing`
                          : 'Add modules before publishing'
                        : 'Publish this course'
                    }
                  >
                    <Rocket className="size-3.5" aria-hidden="true" />
                    Publish
                  </button>
                ) : null}
                {isDraft || isLive ? (
                  <button
                    type="button"
                    className={isDraft ? BTN_SECONDARY : BTN_PRIMARY}
                    onClick={() => setEnrollOpen(true)}
                  >
                    <UserPlus className="size-4" aria-hidden="true" />
                    Assign
                  </button>
                ) : null}
                {isArchived ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    disabled={restoring}
                    onClick={() => void handleRestore()}
                  >
                    {restoring ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="size-4" aria-hidden="true" />
                    )}
                    {restoring ? 'Restoring…' : 'Restore to draft'}
                  </button>
                ) : null}
              </div>
            </div>

            {isDraft ? (
              <p className="mb-4 max-w-2xl text-sn-xs leading-relaxed text-[color:var(--t3)]">
                {modulesNeedingLessons > 0
                  ? 'This course still has lessons without content. Fill every lesson before you can publish.'
                  : 'This course is a draft. You can assign reps now, or publish first so it shows as live in the library.'}
              </p>
            ) : null}

            {modulesNeedingLessons > 0 && (
              <div className="mb-5 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--ab)] bg-[color:var(--at)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--a)]">
                  <BookOpen className="size-3.5" aria-hidden="true" />
                  {modulesNeedingLessons}{' '}
                  {modulesNeedingLessons === 1 ? 'module needs lessons' : 'modules need lessons'}
                </span>
              </div>
            )}

          </div>
        </header>

        <div className={cn('mx-auto w-full space-y-10 px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          <LibraryCourseAboutTab
            description={
              data.description?.trim() ||
              'Built from Company Information with lessons, practice activities, and voice certification per module.'
            }
            updatedAt={data.updated_at}
            audienceLabel={aud}
            isNewHire={isNewHire}
            statusLabel={pill.label}
            statusClassName={pill.className}
            modules={sortedMods}
            totalLessons={totalLessons}
            includes={includes}
            inPanel
          />
          {!isArchived ? (
            <BlueprintCourseEditor
              courseId={courseId}
              onAvailability={setBlueprintCourse}
              onChanged={() => void load({ silent: true })}
            />
          ) : null}
          {isArchived || blueprintCourse === false ? (
            <LibraryCourseCurriculum
              courseId={courseId}
              modules={sortedMods}
              libraryAudience={data.library_audience}
              editable={!isArchived}
              onChanged={() => void load({ silent: true })}
            />
          ) : null}
        </div>

        {enrollOpen && (
          <HatchCourseEnrollModal
            courseId={courseId}
            courseTitle={data.title}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => {
              showToast('Course assigned successfully.', 'success')
              dispatchHatchEnrollmentsChanged()
            }}
          />
        )}
        <CoursePublishModal
          course={publishCoursePayload}
          isOpen={goLiveOpen}
          onClose={() => setGoLiveOpen(false)}
          onPublish={() => void handleGoLive()}
          publishing={publishing}
        />
        <Dialog
          open={regenOpen}
          onOpenChange={(open) => {
            if (regenLocked) return
            setRegenOpen(open)
            if (!open) setRegenRun(null)
          }}
        >
          <DialogContent
            overlayClassName="bg-black/55 backdrop-blur-md"
            className="gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[440px]"
            showCloseButton={!regenLocked}
            onPointerDownOutside={(event) => {
              if (regenLocked) event.preventDefault()
            }}
            onEscapeKeyDown={(event) => {
              if (regenLocked) event.preventDefault()
            }}
          >
            {regenRun ? (
              <RegenProgressPanel
                run={regenRun}
                onClose={() => {
                  setRegenOpen(false)
                  setRegenRun(null)
                }}
                onRetry={() => {
                  setRegenRun(null)
                }}
              />
            ) : (
              <>
            <div className="border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-5 pt-6">
              <DialogHeader className="gap-1.5 space-y-0 pr-8 text-left">
                <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                  Regenerate course
                </DialogTitle>
                <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  Rewrite every lesson from Company Information. Existing learner progress stays; lesson
                  content is replaced.
                </DialogDescription>
              </DialogHeader>
            </div>
            <DialogFooter className="!m-0 !gap-2 !rounded-none !border-t !border-[color:var(--line)] !bg-[color:var(--s2)]/40 !p-4 sm:!flex-row sm:!justify-end">
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
                disabled={regenBusy}
                onClick={() => setRegenOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="h-10 rounded-xl bg-[color:var(--blue)] px-5 font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
                disabled={regenBusy}
                onClick={() => void handleRegenerateCourse()}
              >
                {regenBusy ? 'Starting…' : 'Regenerate'}
              </Button>
            </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
        <Toast toast={toast} />
      </div>
    </CourseDetailShell>
  )
}

function RegenProgressPanel({
  run,
  onClose,
  onRetry,
}: {
  run: RegenRun
  onClose: () => void
  onRetry: () => void
}) {
  const percent = Math.max(0, Math.min(100, run.percent))
  const hasError = Boolean(run.error)

  return (
    <div className="relative" role="status" aria-live="polite" aria-busy={!hasError && !run.done}>
      <div className="relative space-y-5 px-6 pb-5 pt-6">
        <div className="pr-6">
          <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
            {hasError ? 'Regeneration paused' : run.done ? 'Regeneration complete' : REGEN_TITLE}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {hasError
              ? 'You can retry or close this and check the course in a few minutes.'
              : run.done
                ? 'Lesson content was rebuilt from Company Information.'
                : 'Keep this tab open. Progress updates as lessons finish.'}
          </DialogDescription>
        </div>

        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 p-4">
          <div className="mb-3 flex items-end justify-between gap-3">
            <p className="text-sn-xs font-medium text-[color:var(--t2)]">{run.statusMessage}</p>
            <p className="text-sn-xl font-semibold tabular-nums tracking-tight text-[color:var(--t1)]">
              {percent}
              <span className="ml-0.5 text-sn-sm font-medium text-[color:var(--t3)]">%</span>
            </p>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <motion.div
              className={cn(
                'h-full rounded-full',
                hasError ? 'bg-[color:var(--a)]' : 'bg-[color:var(--blue)]',
              )}
              initial={false}
              animate={{ width: `${percent}%` }}
              transition={{ type: 'spring', stiffness: 90, damping: 24, mass: 0.9 }}
            />
          </div>
        </div>

        <ul className="space-y-2">
          {run.steps.map((step) => {
            const isActive = step.status === 'in_progress'
            const isDone = step.status === 'completed'
            return (
              <li
                key={step.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors',
                  isDone && 'border-[color:var(--line2)] bg-[color:var(--s2)]',
                  isActive && 'border-[color:var(--bb)] bg-[color:var(--bt)]/50 ring-1 ring-[color:var(--blue)]/15',
                  step.status === 'pending' && 'border-[color:var(--line2)] bg-[color:var(--s2)]/40',
                )}
              >
                <span className="shrink-0" aria-hidden>
                  {isDone ? (
                    <CheckCircle2 className="size-4 text-[color:var(--blue)]" />
                  ) : isActive ? (
                    <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" />
                  ) : (
                    <Circle className="size-4 text-[color:var(--t3)]" strokeWidth={1.5} />
                  )}
                </span>
                <span
                  className={cn(
                    'text-sn-sm font-medium leading-snug',
                    step.status === 'pending' ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
                  )}
                >
                  {step.label}
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      {hasError || run.done ? (
        <div className="space-y-3 border-t border-[color:var(--line)] bg-[color:var(--s2)]/35 px-6 py-4">
          {hasError ? (
            <p className="text-sn-sm leading-relaxed text-[color:var(--a)]">{run.error}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            {hasError ? (
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
                onClick={onRetry}
              >
                Choose again
              </Button>
            ) : null}
            <Button
              type="button"
              className="h-10 rounded-xl bg-[color:var(--blue)] px-5 font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
              onClick={onClose}
            >
              {hasError ? 'Close' : 'Done'}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
