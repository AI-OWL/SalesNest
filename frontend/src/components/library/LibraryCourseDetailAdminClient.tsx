'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Loader2,
  Play,
  RotateCcw,
  Rocket,
  UserPlus,
  Users,
  Video,
} from 'lucide-react'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import { getCachedLibraryCourse, setCachedLibraryCourse } from '@/lib/library/courseLessonNavCache'
import {
  countLessons,
  deriveCourseIncludes,
  resolveCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { dispatchHatchEnrollmentsChanged } from '@/features/home/repHomeEnrollmentInvalidation'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum, type CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { CoursePublishModal } from '@/features/hatch-course/components/CoursePublishModal'
import {
  getCourseVideoStatus,
  startCourseVideos,
  type CourseVideoStatus,
} from '@/features/hatch-course/api/courseVideoApi'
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
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'
import { libraryAudienceReviewLabel } from '@/lib/library/libraryAudienceLabels'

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
  if (s === 'published') return { label: 'Live', className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  if (s === 'archived') return { label: 'Archived', className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
  return { label: 'Draft', className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
}

const PAGE_SHELL = 'w-full min-w-0 bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

const BTN_SECONDARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]'
const BTN_PRIMARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-[color:var(--color-primary-text)] outline-none transition-opacity duration-150 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)] disabled:opacity-50'

function CourseDetailShell({ children }: { children: ReactNode }) {
  return <div className={PAGE_SHELL}>{children}</div>
}

function StatChip({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] tracking-[-0.01em] text-[color:var(--t2)]">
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

/** Admin/owner library course detail — About above curriculum on one scrollable page. */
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
  const [videoBusy, setVideoBusy] = useState(false)
  const [videoStatus, setVideoStatus] = useState<CourseVideoStatus | null>(null)
  const [videoStatusLabel, setVideoStatusLabel] = useState<string | null>(null)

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
        modules: res.data.modules ?? [],
      })
      try {
        const vs = await getCourseVideoStatus(courseId)
        setVideoStatus(vs)
      } catch {
        /* video status is optional if API not ready */
      }
    } finally {
      if (!silent) setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    void load({ silent: Boolean(getCachedLibraryCourse(courseId)) })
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

  const handleGenerateVideos = useCallback(async () => {
    if (videoBusy) return
    setVideoBusy(true)
    setVideoStatusLabel('Queuing…')
    try {
      const result = await startCourseVideos(courseId, { onlyMissing: true, force: false })
      if (result.enqueued === 0) {
        showToast(
          result.skipped > 0
            ? 'All modules already have lesson videos.'
            : 'No modules ready for video yet — generate lessons first.',
          result.skipped > 0 ? 'success' : 'error',
        )
        const vs = await getCourseVideoStatus(courseId)
        setVideoStatus(vs)
        return
      }
      showToast(
        `Generating videos for ${result.enqueued} module${result.enqueued === 1 ? '' : 's'}…`,
        'success',
      )
      // Poll until no in-progress / missing jobs settle
      let settled = false
      for (let i = 0; i < 120; i++) {
        await new Promise((r) => setTimeout(r, 3000))
        const vs = await getCourseVideoStatus(courseId)
        setVideoStatus(vs)
        setVideoStatusLabel(
          vs.modules_in_progress > 0
            ? `Rendering ${vs.modules_with_video}/${vs.modules_total}…`
            : null,
        )
        if (vs.modules_in_progress === 0) {
          settled = true
          if (vs.modules_missing_video === 0) {
            showToast('Course videos ready.', 'success')
          } else {
            showToast(
              `Finished with ${vs.modules_with_video} videos; ${vs.modules_missing_video} still missing. Open a lesson and click Generate, or try again.`,
              'error',
            )
          }
          await load({ silent: true })
          break
        }
      }
      if (!settled) {
        showToast(
          'Videos are still rendering in the background. Refresh this page in a few minutes.',
          'error',
        )
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Could not start video generation.', 'error')
    } finally {
      setVideoBusy(false)
      setVideoStatusLabel(null)
    }
  }, [courseId, load, showToast, videoBusy])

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
          <p className="text-[17px] font-semibold text-[color:var(--t1)]">We couldn’t open this course</p>
          <p className="max-w-md text-[14px] leading-relaxed text-[color:var(--t2)]">{errLine}</p>
          <Link
            href="/library?tab=courses"
            className="mt-2 text-[13px] font-semibold text-[color:var(--blue)] hover:underline"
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
  const staleCount =
    data.stale_module_count ?? sortedMods.filter((m) => m.status === 'draft' && m.dna_stale).length
  const emptyLessonModules = sortedMods.filter((m) => (m.content_blocks?.length ?? 0) === 0).length
  const modulesMissingVideo =
    videoStatus?.modules_missing_video ??
    sortedMods.filter(
      (m) =>
        (m.content_blocks?.length ?? 0) > 0 &&
        !(m.content_blocks ?? []).some((b) => (b.block_type || '').toLowerCase() === 'lesson_video'),
    ).length
  // Always show for draft/live so admins can find it (not only when count > 0).
  const showGenerateVideos = !isArchived
  const publishCoursePayload = toPublishCourse(data)

  return (
    <CourseDetailShell>
      <div className={PAGE_SCROLL}>
        <header className="shrink-0 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
          <div className={cn('mx-auto w-full px-7 pb-0 pt-7', WORKSPACE_CONTENT_MAX)}>
            <Link
              href="/library?tab=courses"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Library
            </Link>

            <div className="mt-5 flex items-start justify-between gap-6 pb-4">
              <div className="min-w-0 flex-1">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                  {isNewHire ? 'Sales ramp program' : 'Training program'}
                </p>
                <h1 className="mb-2 text-[30px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                  {data.title}
                </h1>
                {data.description?.trim() && (
                  <p className="mb-3 max-w-2xl text-[13px] font-normal leading-snug tracking-[-0.01em] text-[color:var(--t2)]">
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
                  <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide', pill.className)}>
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
                {showGenerateVideos ? (
                  <button
                    type="button"
                    className={modulesMissingVideo > 0 || videoBusy ? BTN_PRIMARY : BTN_SECONDARY}
                    disabled={videoBusy || (emptyLessonModules === sortedMods.length && sortedMods.length > 0)}
                    onClick={() => void handleGenerateVideos()}
                    title={
                      emptyLessonModules === sortedMods.length && sortedMods.length > 0
                        ? 'Generate lessons before videos'
                        : modulesMissingVideo > 0
                          ? `Generate animated videos for ${modulesMissingVideo} module${modulesMissingVideo === 1 ? '' : 's'} without one`
                          : 'All modules already have videos — click to re-check'
                    }
                  >
                    {videoBusy ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Video className="size-3.5" aria-hidden="true" />
                    )}
                    {videoBusy
                      ? videoStatusLabel || 'Generating videos…'
                      : modulesMissingVideo > 0
                        ? `Generate videos (${modulesMissingVideo})`
                        : 'Videos ready'}
                  </button>
                ) : null}
                {isDraft ? (
                  <button
                    type="button"
                    className={modulesMissingVideo > 0 ? BTN_SECONDARY : BTN_PRIMARY}
                    onClick={() => setGoLiveOpen(true)}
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
              <p className="mb-4 max-w-2xl text-[12px] leading-relaxed text-[color:var(--t3)]">
                This course is a draft. You can assign reps now, or publish first so it shows as live in the library.
              </p>
            ) : null}

            {showGenerateVideos && modulesMissingVideo > 0 ? (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">
                    {modulesMissingVideo} module{modulesMissingVideo === 1 ? '' : 's'} need lesson videos
                  </p>
                  <p className="text-[12px] text-[color:var(--t2)]">
                    Animated training videos are created from each module&apos;s theory content.
                  </p>
                </div>
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  disabled={videoBusy || emptyLessonModules === sortedMods.length}
                  onClick={() => void handleGenerateVideos()}
                >
                  {videoBusy ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Video className="size-3.5" aria-hidden="true" />
                  )}
                  {videoBusy ? videoStatusLabel || 'Generating…' : 'Generate videos'}
                </button>
              </div>
            ) : null}

            {(emptyLessonModules > 0 || staleCount > 0 || modulesMissingVideo > 0) && (
              <div className="mb-5 flex flex-wrap gap-2">
                {emptyLessonModules > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)]">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    {emptyLessonModules} {emptyLessonModules === 1 ? 'module' : 'modules'} without lessons
                  </span>
                )}
                {modulesMissingVideo > 0 && emptyLessonModules < sortedMods.length && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)]">
                    <Video className="size-3.5" aria-hidden="true" />
                    {modulesMissingVideo} {modulesMissingVideo === 1 ? 'module' : 'modules'} without video
                  </span>
                )}
                {staleCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--ab)] bg-[color:var(--at)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--a)]">
                    <AlertTriangle className="size-3.5" aria-hidden="true" />
                    {staleCount} stale {staleCount === 1 ? 'module' : 'modules'}
                  </span>
                )}
              </div>
            )}

          </div>
        </header>

        <div className={cn('mx-auto w-full space-y-10 px-7 pb-8 pt-3', WORKSPACE_CONTENT_MAX)}>
          <LibraryCourseAboutTab
            description={
              data.description?.trim() ||
              'Built from Company DNA with lessons, practice activities, and voice certification per module.'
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
          <LibraryCourseCurriculum
            courseId={courseId}
            modules={sortedMods}
            editable={!isArchived}
            onChanged={() => void load({ silent: true })}
          />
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
        <Toast toast={toast} />
      </div>
    </CourseDetailShell>
  )
}
