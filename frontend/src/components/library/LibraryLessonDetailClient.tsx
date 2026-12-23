'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Pencil,
  Play,
} from 'lucide-react'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import {
  generateHatchModuleContent,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { curriculumBlockNeedsLessonGeneration } from '@/features/hatch-course/lib/moduleContentComplete'
import { hatchGenerateLog, summarizeLessonContent } from '@/lib/hatch/hatchGenerateDebug'
import {
  isLessonVideoBlockType,
  resolveVisibleLessonBlockId,
} from '@/features/hatch-course/lib/filterLessonVideoBlocks'
import { PendingLessonGenerateCard } from '@/features/hatch-course-rooms/screenFlow/PendingLessonGenerateCard'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import {
  LibraryLessonBlockPreview,
  previewContentTitle,
} from '@/components/library/LibraryLessonBlockPreview'
import { lessonDisplayTitle, lessonListPrimary } from '@/lib/library/libraryCurriculumContent'
import { libraryLessonDetailHref } from '@/lib/library/lessonDetailHref'
import {
  libraryCourseDetailHref,
  libraryModuleEditorHref,
} from '@/lib/library/moduleEditorHref'
import {
  getCachedLibraryCourse,
  setCachedLibraryCourse,
  type CachedLibraryCoursePayload,
} from '@/lib/library/courseLessonNavCache'
import {
  buildExpandedVisibleLessons,
  resolveExpandedLessonId,
  parentBlockIdFromLessonId,
} from '@/lib/curriculum/expandedVisibleLessons'
import { lessonOutlineKindShort } from '@/lib/curriculum/visibleLessons'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { CoursePlayer } from '@/components/course/CoursePlayer'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

function kindShort(blockType: string): string {
  return lessonOutlineKindShort(blockType)
}

function kindPill(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  if (t.includes('example')) return 'bg-[color:var(--put)] text-[color:var(--pu)]'
  if (t.includes('quiz')) return 'bg-[color:var(--at)] text-[color:var(--a)]'
  if (t.startsWith('activity_')) return 'bg-[color:var(--put)] text-[color:var(--pu)]'
  if (t.includes('assessment')) return 'bg-[color:var(--gt)] text-[color:var(--g)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
}

type LibraryLessonDetailClientProps = {
  courseId: string
  moduleId: string
  lessonId: string
}

export function LibraryLessonDetailClient({
  courseId,
  moduleId,
  lessonId,
}: LibraryLessonDetailClientProps) {
  const router = useRouter()
  const canManage = useAuthStore((s) => s.role !== 'salesrep')
  const initialCached = getCachedLibraryCourse(courseId)
  const [data, setData] = useState<CachedLibraryCoursePayload | null>(initialCached)
  const [loading, setLoading] = useState(() => {
    const cached = getCachedLibraryCourse(courseId)
    if (!cached) return true
    const m = cached.modules?.find((x) => x.id === moduleId)
    return !m?.content_blocks?.some((b) => b.id === lessonId)
  })
  const [err, setErr] = useState<string | null>(null)
  const [autoGenerating, setAutoGenerating] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const lessonContentRef = useRef<HTMLElement>(null)

  const lessonInPayload = useCallback(
    (payload: CachedLibraryCoursePayload | null, mid: string, lid: string) => {
      const m = payload?.modules?.find((x) => x.id === mid)
      if (!m?.content_blocks?.length) return false
      if (m.content_blocks.some((b) => b.id === lid)) return true
      const parentId = parentBlockIdFromLessonId(lid)
      return m.content_blocks.some((b) => b.id === parentId)
    },
    [],
  )

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true
    if (!silent) setLoading(true)
    setErr(null)
    try {
      const res = await fetchLibraryCourseById<CachedLibraryCoursePayload>(courseId)
      if (res.error || !res.data) {
        console.error('[hatch-generate] library load failed', { silent, error: res.error, status: res.status })
        if (!silent) {
          setErr(res.error ?? 'Could not load course')
          setData(null)
        }
        return
      }
      const mod = res.data.modules?.find((m) => m.id === moduleId)
      const lesson = mod?.content_blocks?.find((b) => b.id === lessonId)
      hatchGenerateLog('library load ok', {
        silent,
        lessonId,
        moduleId,
        blockCount: mod?.content_blocks?.length ?? 0,
        lesson: lesson ? summarizeLessonContent(lesson.content) : 'lesson-not-in-payload',
      })
      setCachedLibraryCourse(courseId, res.data)
      setData(res.data)
    } finally {
      setLoading(false)
    }
  }, [courseId, lessonId, moduleId])

  useEffect(() => {
    const cached = getCachedLibraryCourse(courseId)
    if (cached && lessonInPayload(cached, moduleId, lessonId)) {
      setData(cached)
      setErr(null)
      setLoading(false)
      void load({ silent: true })
      return
    }
    // Keep current lesson painted while fetching — never blank the shell for adjacent nav.
    if (cached) setData(cached)
    void load({ silent: Boolean(cached) })
  }, [courseId, moduleId, lessonId, load, lessonInPayload])

  const mod = useMemo(
    () => data?.modules?.find((m) => m.id === moduleId) ?? null,
    [data?.modules, moduleId],
  )

  const allBlocksSorted = useMemo(
    () => [...(mod?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [mod?.content_blocks],
  )

  const visibleBlocks = useMemo(
    () => buildExpandedVisibleLessons(allBlocksSorted),
    [allBlocksSorted],
  )

  const skipVideoRedirectId = useMemo(() => {
    const target = allBlocksSorted.find((b) => b.id === lessonId)
    if (!target || !isLessonVideoBlockType(target.block_type)) return null
    return resolveVisibleLessonBlockId(allBlocksSorted, lessonId)
  }, [allBlocksSorted, lessonId])

  const displayLessonId = useMemo(() => {
    const raw = skipVideoRedirectId ?? lessonId
    return resolveExpandedLessonId(visibleBlocks, raw) ?? raw
  }, [skipVideoRedirectId, lessonId, visibleBlocks])

  useEffect(() => {
    if (!skipVideoRedirectId || skipVideoRedirectId === lessonId) return
    const resolved = resolveExpandedLessonId(visibleBlocks, skipVideoRedirectId)
    if (!resolved) return
    router.replace(libraryLessonDetailHref(courseId, moduleId, resolved), {
      scroll: false,
    })
  }, [skipVideoRedirectId, lessonId, courseId, moduleId, router, visibleBlocks])

  // Parent DB id → first expanded part when Learn was split for the learner.
  useEffect(() => {
    if (skipVideoRedirectId) return
    if (!visibleBlocks.length) return
    if (visibleBlocks.some((b) => b.id === lessonId)) return
    const resolved = resolveExpandedLessonId(visibleBlocks, lessonId)
    if (!resolved || resolved === lessonId) return
    router.replace(libraryLessonDetailHref(courseId, moduleId, resolved), {
      scroll: false,
    })
  }, [skipVideoRedirectId, visibleBlocks, lessonId, courseId, moduleId, router])

  const lesson = useMemo(
    () => visibleBlocks.find((b) => b.id === displayLessonId) ?? null,
    [visibleBlocks, displayLessonId],
  )

  const sourceBlock = useMemo(() => {
    if (!lesson) return null
    return (
      allBlocksSorted.find((b) => b.id === lesson.parentBlockId) ??
      allBlocksSorted.find((b) => b.id === parentBlockIdFromLessonId(lesson.id)) ??
      null
    )
  }, [allBlocksSorted, lesson])

  const lessonBodyEmpty = useMemo(() => {
    if (!sourceBlock || !lesson) return true
    return curriculumBlockNeedsLessonGeneration({
      id: lesson.id,
      block_type: lesson.block_type,
      content: lesson.content ?? sourceBlock.content,
      title: lesson.title ?? sourceBlock.title,
    })
  }, [sourceBlock, lesson])

  const lessonIndex = useMemo(
    () => visibleBlocks.findIndex((b) => b.id === displayLessonId),
    [visibleBlocks, displayLessonId],
  )

  const prevBlock = lessonIndex > 0 ? visibleBlocks[lessonIndex - 1] : null
  const nextBlock =
    lessonIndex >= 0 && lessonIndex < visibleBlocks.length - 1
      ? visibleBlocks[lessonIndex + 1]
      : null

  const sortedModules = useMemo(
    () => [...(data?.modules ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [data?.modules],
  )

  const nextModule = useMemo(() => {
    if (!nextBlock && lessonIndex === visibleBlocks.length - 1 && visibleBlocks.length > 0) {
      const idx = sortedModules.findIndex((m) => m.id === moduleId)
      if (idx >= 0 && idx < sortedModules.length - 1) return sortedModules[idx + 1] ?? null
    }
    return null
  }, [nextBlock, lessonIndex, visibleBlocks.length, sortedModules, moduleId])

  const nextModuleFirstLesson = useMemo(() => {
    if (!nextModule) return null
    const lessons = buildExpandedVisibleLessons(nextModule.content_blocks ?? [])
    return lessons[0] ?? null
  }, [nextModule])

  const goToLesson = useCallback(
    (targetLessonId: string, targetModuleId: string = moduleId) => {
      router.push(libraryLessonDetailHref(courseId, targetModuleId, targetLessonId), {
        scroll: false,
      })
    },
    [router, courseId, moduleId],
  )

  // Prefetch adjacent lesson routes so next/prev feels instant.
  useEffect(() => {
    if (prevBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, prevBlock.id))
    if (nextBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, nextBlock.id))
    if (nextModule && nextModuleFirstLesson) {
      router.prefetch(
        libraryLessonDetailHref(courseId, nextModule.id, nextModuleFirstLesson.id),
      )
    }
  }, [router, courseId, moduleId, prevBlock, nextBlock, nextModule, nextModuleFirstLesson])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 4000)
  }

  const moduleNeedsContent = useMemo(() => {
    if (!mod) return false
    if ((mod.content_blocks?.length ?? 0) === 0) return true
    return lessonBodyEmpty
  }, [mod, lessonBodyEmpty])

  const contentEnsureRef = useRef<string | null>(null)
  useEffect(() => {
    if (!mod || !moduleNeedsContent || contentEnsureRef.current === moduleId) return
    contentEnsureRef.current = moduleId
    setAutoGenerating(true)
    void (async () => {
      const { error } = await generateHatchModuleContent(courseId, moduleId)
      if (error) {
        setAutoGenerating(false)
        showToast(error)
        contentEnsureRef.current = null
        return
      }
      await waitForModuleLessons(courseId, moduleId)
      await load({ silent: true })
      setAutoGenerating(false)
    })()
  }, [mod, moduleNeedsContent, courseId, moduleId, load])

  useEffect(() => {
    lessonContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [displayLessonId])

  const courseHref = libraryCourseDetailHref(courseId)

  // Only blank the shell on first load / generation — never on next/prev with cache.
  if (autoGenerating || (loading && !data)) {
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]" aria-busy="true">
        <RouteMorphLoading
          label={autoGenerating ? 'Generating lesson from Company Information' : 'Loading lesson'}
          variant="embedded"
        />
      </div>
    )
  }

  if (err || !data || !mod || !lesson || lessonIndex < 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-7 py-16">
        <p className="text-sn-base font-medium text-[color:var(--t1)]">
          {err ?? 'Lesson not found'}
        </p>
        <Link href={courseHref} className="mt-3 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline">
          Back to course
        </Link>
      </div>
    )
  }

  if (data.blueprint) {
    const lessonKey =
      (lesson as { lesson_key?: string | null }).lesson_key ||
      (typeof lesson.content === 'object' && lesson.content && 'id' in (lesson.content as object)
        ? String((lesson.content as { id?: string }).id || '')
        : '')
    const lessonHrefs: Record<string, string> = {}
    for (const courseModule of data.modules ?? []) {
      for (const block of courseModule.content_blocks ?? []) {
        const key =
          block.lesson_key ||
          (typeof block.content === 'object' && block.content && 'id' in (block.content as object)
            ? String((block.content as { id?: string }).id || '')
            : '')
        if (key) lessonHrefs[key] = libraryLessonDetailHref(courseId, courseModule.id, block.id)
      }
    }
    return (
      <CoursePlayer
        courseId={courseId}
        moduleId={moduleId}
        lessonId={lessonId}
        lessonKey={lessonKey}
        lessonHrefs={lessonHrefs}
        blueprint={data.blueprint}
      />
    )
  }

  const title = lessonListPrimary(lesson, lessonIndex)
  const subtitle =
    lesson.block_type.toLowerCase() === 'intro'
      ? lessonDisplayTitle(lesson)
      : lessonDisplayTitle(lesson) !== title
        ? lessonDisplayTitle(lesson)
        : null
  const prev = prevBlock
  const next = nextBlock

  return (
    <div
      className={cn(
        // Natural height — AppShell mainInner is the scrollport. Nested overflow-y-auto
        // here trapped wheel events and made lesson pages feel unscrollable.
        'w-full bg-[color:var(--bg)]',
      )}
    >
      <div className={cn('mx-auto w-full px-7 pb-14 pt-7', WORKSPACE_CONTENT_MAX)}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Link
              href={courseHref}
              className="inline-flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to curriculum
            </Link>
            <h1 className="mt-4 text-sn-xl font-bold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
              {title}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                  kindPill(lesson.block_type),
                )}
              >
                {kindShort(lesson.block_type)}
              </span>
              <span className="text-sn-sm text-[color:var(--t2)]">
                Lesson {lessonIndex + 1} of {visibleBlocks.length} · ~{blockMinutes(lesson.block_type)} min
              </span>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2 pt-1">
            <Link
              href={
                canManage
                  ? buildLibraryLearnerPreviewHref({
                      courseId,
                      moduleId,
                      blockId: lesson.id,
                    })
                  : `/hatch/learn/modules/${encodeURIComponent(moduleId)}?blockId=${encodeURIComponent(lesson.id)}`
              }
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              <Play className="size-3.5" aria-hidden="true" />
              {canManage ? 'Review as learner' : 'Start lesson'}
            </Link>
            {canManage ? (
              <Link
                href={libraryModuleEditorHref(moduleId, courseId, lesson.parentBlockId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white hover:opacity-90"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit
              </Link>
            ) : null}
          </div>
        </div>

        {toast ? (
          <p className="mt-4 text-sn-sm font-medium text-[color:var(--blue)]" role="status">
            {toast}
          </p>
        ) : null}

        <section
          ref={lessonContentRef}
          className={cn(
            'relative mt-8 w-full rounded-xl bg-[color:var(--s1)] ring-1 ring-[color:var(--line)]',
            lesson.block_type.toLowerCase() === 'intro'
              ? 'overflow-hidden p-0'
              : 'p-6 sm:p-8 lg:p-10',
          )}
        >
          {lesson.block_type.toLowerCase() !== 'intro' ? (
            <p className="mb-4 text-sn-sm font-medium text-[color:var(--t2)]">
              {previewContentTitle(lesson, lessonIndex)}
            </p>
          ) : null}

          {canManage && lesson.block_type.toLowerCase() !== 'intro' ? (
            <p className="mb-6 text-sn-sm leading-relaxed text-[color:var(--t3)]">
              Review this lesson, then click <span className="font-medium text-[color:var(--t1)]">Edit</span> to
              change it.
            </p>
          ) : null}

          <div className={cn('w-full', canManage && 'select-text')}>
            <LibraryLessonBlockPreview
              lesson={lesson}
              lessonIndex={lessonIndex}
              moduleId={moduleId}
              courseId={courseId}
              onLessonContentGenerated={async () => {
                console.log('[hatch-generate] LibraryLessonDetail onGenerated → load()')
                await load({ silent: false })
                console.log('[hatch-generate] LibraryLessonDetail load() done')
                setToast('Lesson generated')
              }}
            />
          </div>

          {lessonBodyEmpty && canManage ? (
            <PendingLessonGenerateCard
              courseId={courseId}
              moduleId={moduleId}
              blockId={lesson.id}
              title={title}
              onGenerated={async () => {
                console.log('[hatch-generate] LibraryLessonDetail outer card onGenerated → load()')
                await load({ silent: false })
                console.log('[hatch-generate] LibraryLessonDetail outer card load() done')
                setToast('Lesson generated')
              }}
            />
          ) : null}
        </section>

        {(prev || next || nextModule) && (
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            {prev ? (
              <button
                type="button"
                onClick={() => goToLesson(prev.id)}
                className="rounded-lg px-3 py-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              >
                ← Previous lesson
              </button>
            ) : (
              <span />
            )}
            {next ? (
              <button
                type="button"
                onClick={() => goToLesson(next.id)}
                className="rounded-lg px-3 py-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              >
                Next lesson →
              </button>
            ) : nextModule && nextModuleFirstLesson ? (
              <button
                type="button"
                onClick={() => goToLesson(nextModuleFirstLesson.id, nextModule.id)}
                className="rounded-lg px-3 py-2 text-sn-sm font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
                title={nextModule.title}
              >
                Next module →
              </button>
            ) : nextModule ? (
              <Link
                href={libraryCourseDetailHref(courseId, { moduleId: nextModule.id })}
                className="rounded-lg px-3 py-2 text-sn-sm font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
                title={nextModule.title}
              >
                Next module →
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
