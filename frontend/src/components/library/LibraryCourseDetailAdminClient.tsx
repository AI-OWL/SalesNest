'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Clock,
  FileText,
  Pencil,
  Play,
  Rocket,
  UserPlus,
  Users,
} from 'lucide-react'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import { getCachedLibraryCourse, setCachedLibraryCourse } from '@/lib/library/courseLessonNavCache'
import {
  countLessons,
  deriveCourseIncludes,
  resolveCourseDuration,
} from '@/lib/library/courseDetailDerivations'
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal'
import { LibraryCourseAboutTab } from '@/components/library/LibraryCourseAboutTab'
import { LibraryCourseCurriculum, type CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { CoursePublishModal } from '@/features/hatch-course/components/CoursePublishModal'
import { useHatchCourseStore, type Course, type Module } from '@/store/hatchCourseStore'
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
  waitForHatchGeneration,
} from '@/lib/library/courseAdminApi'
import { cn } from '@/lib/utils'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { libraryCourseDetailHref, libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'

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

function audienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

function statusPill(status: string) {
  const s = status.toLowerCase()
  if (s === 'published') return { label: 'Live', className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  if (s === 'archived') return { label: 'Archived', className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
  return { label: 'Draft', className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
}

const PAGE_SHELL = 'flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip bg-[color:var(--bg)]'
const PAGE_SCROLL = cn(
  ENTERPRISE_MAIN_SCROLL_CLASS,
  'sn-v3-scrollbar gap-0 px-0 pb-12 pt-0 sm:pt-0 sm:pb-14',
)

const BTN_SECONDARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] px-3.5 text-[13px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)]'
const BTN_PRIMARY =
  'inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white transition-opacity duration-150 hover:opacity-90 disabled:opacity-50'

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
      status: m.status || 'draft',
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
  const updateModule = useHatchCourseStore((s) => s.updateModule)
  const publishing = useHatchCourseStore((s) => s.publishing)
  const initialCached = payloadFromCache(courseId)
  const [data, setData] = useState<HatchCourseDetailPayload | null>(initialCached)
  const [loading, setLoading] = useState(!initialCached)
  const [err, setErr] = useState<string | null>(null)
  const [enrollOpen, setEnrollOpen] = useState(false)
  const [goLiveOpen, setGoLiveOpen] = useState(false)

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
    const firstBlock = [...(firstWithLessons.content_blocks ?? [])].sort(
      (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
    )[0]
    return buildLibraryLearnerPreviewHref({
      courseId,
      moduleId: firstWithLessons.id,
      blockId: firstBlock?.id,
      returnTo: libraryCourseDetailHref(courseId),
    })
  }, [sortedMods, courseId])

  // Overleaf-style module editor (side-by-side edit + preview), not the structure/AI edit page.
  const editHref = useMemo(() => {
    const first = sortedMods[0]
    if (first) return libraryModuleEditorHref(first.id, courseId)
    return null
  }, [sortedMods, courseId])

  const handleGoLive = useCallback(async () => {
    if (!data) return
    const draftWithContent = sortedMods.filter(
      (m) =>
        (m.status || '').toLowerCase() === 'draft' && (m.content_blocks?.length ?? 0) > 0,
    )
    for (const mod of draftWithContent) {
      const ok = await updateModule(courseId, mod.id, { status: 'ready' })
      if (!ok) {
        showToast(`Could not prepare module “${mod.title}” for publish.`, 'error')
        return
      }
    }
    const ok = await publishCourse(courseId)
    if (!ok) {
      const storeError = useHatchCourseStore.getState().error
      showToast(storeError || 'Could not publish. Try again.', 'error')
      return
    }
    setGoLiveOpen(false)
    showToast('Course published. You can assign it to reps.', 'success')
    await load({ silent: true })
  }, [data, sortedMods, courseId, updateModule, publishCourse, showToast, load])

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

  const aud = audienceLabel(data.library_audience)
  const isNewHire = data.library_audience === 'new_hire'
  const pill = statusPill(data.status)
  const statusKey = data.status.toLowerCase()
  const isDraft = statusKey === 'draft'
  const isLive = statusKey === 'published'
  const isArchived = statusKey === 'archived'
  const staleCount =
    data.stale_module_count ?? sortedMods.filter((m) => m.status === 'draft' && m.dna_stale).length
  const emptyLessonModules = sortedMods.filter((m) => (m.content_blocks?.length ?? 0) === 0).length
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
                {!isArchived && editHref ? (
                  <Link href={editHref} className={BTN_SECONDARY}>
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Edit
                  </Link>
                ) : null}
                {isDraft ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    onClick={() => setGoLiveOpen(true)}
                  >
                    <Rocket className="size-3.5" aria-hidden="true" />
                    Publish
                  </button>
                ) : null}
                {isLive ? (
                  <button
                    type="button"
                    className={BTN_PRIMARY}
                    onClick={() => setEnrollOpen(true)}
                  >
                    <UserPlus className="size-4" aria-hidden="true" />
                    Assign
                  </button>
                ) : null}
              </div>
            </div>

            {isDraft ? (
              <p className="mb-4 max-w-2xl text-[12px] leading-relaxed text-[color:var(--t3)]">
                This course is a draft. Edit content, review it as a learner, then publish when you are
                ready to assign reps.
              </p>
            ) : null}

            {(emptyLessonModules > 0 || staleCount > 0) && (
              <div className="mb-5 flex flex-wrap gap-2">
                {emptyLessonModules > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)]">
                    <BookOpen className="size-3.5" aria-hidden="true" />
                    {emptyLessonModules} {emptyLessonModules === 1 ? 'module' : 'modules'} without lessons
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
            onChanged={() => void load()}
          />
        </div>

        {enrollOpen && (
          <HatchCourseEnrollModal
            courseId={courseId}
            courseTitle={data.title}
            onClose={() => setEnrollOpen(false)}
            onEnrolled={() => {
              showToast('Course assigned successfully.', 'success')
              window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))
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
