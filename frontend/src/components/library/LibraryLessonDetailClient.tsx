'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  Play,
} from 'lucide-react'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import {
  generateHatchBlockContent,
  generateHatchModuleContent,
  saveLessonAdminContext,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import {
  LibraryLessonBlockPreview,
  previewContentTitle,
} from '@/components/library/LibraryLessonBlockPreview'
import { LibraryLessonHatchPanel } from '@/components/library/LibraryLessonHatchPanel'
import { LibraryLessonHatchSelection } from '@/components/library/LibraryLessonHatchSelection'
import {
  extractLessonSections,
  lessonDisplayTitle,
  lessonHatchNotes,
  lessonListPrimary,
} from '@/lib/library/libraryCurriculumContent'
import { libraryLessonDetailHref } from '@/lib/library/lessonDetailHref'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import {
  LIBRARY_COURSE_EDITOR_LABEL,
  LIBRARY_LESSON_EDITOR_OPEN_TITLE,
  libraryLessonEditorOpenAriaLabel,
} from '@/lib/library/libraryCourseDisplay'
import {
  getCachedLibraryCourse,
  setCachedLibraryCourse,
  type CachedLibraryCoursePayload,
} from '@/lib/library/courseLessonNavCache'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { ENTERPRISE_MAIN_SCROLL_CLASS } from '@/components/layout/enterprisePageChrome'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

function kindShort(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'Intro'
  if (t.startsWith('read')) return 'Learn'
  if (t.includes('quiz')) return 'Quiz'
  if (t.startsWith('activity_')) return 'Practice'
  if (t.includes('assessment')) return 'Cert'
  return 'Step'
}

function kindPill(blockType: string): string {
  const t = blockType.toLowerCase()
  if (t === 'intro') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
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
  const [loading, setLoading] = useState(!initialCached)
  const [err, setErr] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [autoGenerating, setAutoGenerating] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [hatchOpen, setHatchOpen] = useState(false)
  const lessonContentRef = useRef<HTMLElement>(null)

  const lessonInPayload = useCallback(
    (payload: CachedLibraryCoursePayload | null, mid: string, lid: string) => {
      const m = payload?.modules?.find((x) => x.id === mid)
      return Boolean(m?.content_blocks?.some((b) => b.id === lid))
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
        if (!silent) {
          setErr(res.error ?? 'Could not load course')
          setData(null)
        }
        return
      }
      setCachedLibraryCourse(courseId, res.data)
      setData(res.data)
    } finally {
      setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    const cached = getCachedLibraryCourse(courseId)
    if (cached && lessonInPayload(cached, moduleId, lessonId)) {
      setData(cached)
      setErr(null)
      setLoading(false)
      void load({ silent: true })
      return
    }
    if (cached) {
      setData(cached)
      setLoading(true)
    }
    void load()
  }, [courseId, moduleId, lessonId, load, lessonInPayload])

  const mod = useMemo(
    () => data?.modules?.find((m) => m.id === moduleId) ?? null,
    [data?.modules, moduleId],
  )

  const blocks = useMemo(
    () => [...(mod?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [mod?.content_blocks],
  )

  const lesson = useMemo(() => blocks.find((b) => b.id === lessonId) ?? null, [blocks, lessonId])

  const lessonSections = useMemo(
    () => (lesson ? extractLessonSections(lesson.content, lesson.block_type) : []),
    [lesson],
  )

  const lessonBodyEmpty = useMemo(
    () =>
      lessonSections.length === 1 &&
      lessonSections[0]?.type === 'callout' &&
      (lessonSections[0].text?.includes('empty') ||
        lessonSections[0].text?.includes('No lesson body')),
    [lessonSections],
  )

  const lessonIndex = useMemo(
    () => blocks.findIndex((b) => b.id === lessonId),
    [blocks, lessonId],
  )

  const prevBlock = lessonIndex > 0 ? blocks[lessonIndex - 1] : null
  const nextBlock = lessonIndex >= 0 && lessonIndex < blocks.length - 1 ? blocks[lessonIndex + 1] : null

  const goToLesson = useCallback(
    (targetLessonId: string) => {
      router.push(libraryLessonDetailHref(courseId, moduleId, targetLessonId), { scroll: false })
    },
    [router, courseId, moduleId],
  )

  useEffect(() => {
    if (prevBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, prevBlock.id))
    if (nextBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, nextBlock.id))
  }, [router, courseId, moduleId, prevBlock, nextBlock])

  useEffect(() => {
    if (!lesson) return
    setNotes(lessonHatchNotes(lesson.content))
  }, [lesson])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 4000)
  }

  const moduleNeedsContent = useMemo(() => {
    if (!mod) return false
    if ((mod.content_blocks?.length ?? 0) === 0) return true
    return lessonBodyEmpty
  }, [mod, lessonBodyEmpty])

  const contentEnsureRef = useRef(false)
  useEffect(() => {
    if (!mod || !moduleNeedsContent || contentEnsureRef.current) return
    contentEnsureRef.current = true
    setAutoGenerating(true)
    void (async () => {
      const { error } = await generateHatchModuleContent(courseId, moduleId)
      if (error) {
        setAutoGenerating(false)
        showToast(error)
        contentEnsureRef.current = false
        return
      }
      await waitForModuleLessons(courseId, moduleId)
      await load({ silent: true })
      setAutoGenerating(false)
    })()
  }, [mod, moduleNeedsContent, courseId, moduleId, load])

  useEffect(() => {
    lessonContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [lessonId])

  const handleSaveNotes = async () => {
    if (!lesson) return
    setSaving(true)
    const { error } = await saveLessonAdminContext(moduleId, lesson.id, lesson.content, notes)
    setSaving(false)
    if (error) {
      showToast(error)
      return
    }
    showToast('Notes saved')
    await load({ silent: true })
  }

  const handleRegenerate = async () => {
    if (!lesson) return
    setRegenerating(true)
    showToast('Regenerating from Company DNA…')
    if (notes.trim() && notes !== lessonHatchNotes(lesson.content)) {
      await saveLessonAdminContext(moduleId, lesson.id, lesson.content, notes)
    }
    const { error } = await generateHatchBlockContent(courseId, moduleId, lesson.id)
    setRegenerating(false)
    if (error) {
      showToast(error)
      return
    }
    showToast('Lesson updated')
    await load({ silent: true })
  }

  const shell = cn('mx-auto w-full max-w-[1400px] px-6 sm:px-8 lg:px-10')
  const courseHref = `/library/courses/${encodeURIComponent(courseId)}`

  if (loading || autoGenerating) {
    return (
      <div
        className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]')}
        aria-busy="true"
      >
        <RouteMorphLoading
          label={autoGenerating ? 'Generating lesson from Company DNA' : 'Loading lesson'}
          variant="embedded"
        />
      </div>
    )
  }

  if (err || !data || !mod || !lesson || lessonIndex < 0) {
    return (
      <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'flex flex-col items-center justify-center px-7 py-16')}>
        <p className="text-[15px] font-medium text-[color:var(--t1)]">
          {err ?? 'Lesson not found'}
        </p>
        <Link href={courseHref} className="mt-3 text-[13px] font-semibold text-[color:var(--blue)] hover:underline">
          Back to course
        </Link>
      </div>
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
    <div className={cn(ENTERPRISE_MAIN_SCROLL_CLASS, 'sn-v3-scrollbar flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]')}>
      <div className={cn(shell, 'py-6 pb-12')}>
        <nav className="flex flex-wrap items-center gap-1.5 text-[13px] text-[color:var(--t2)]">
          <Link href="/library?tab=courses" className="hover:text-[color:var(--t2)]">
            Library
          </Link>
          <ChevronRight className="size-3" aria-hidden="true" />
          <Link href={courseHref} className="hover:text-[color:var(--t2)]">
            {data.title}
          </Link>
          <ChevronRight className="size-3" aria-hidden="true" />
          <span className="text-[color:var(--t2)]">{mod.title}</span>
        </nav>

        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <Link
              href={courseHref}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to curriculum
            </Link>
            <h1 className="mt-3 text-[22px] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[color:var(--t2)]">
                {subtitle}
              </p>
            ) : null}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  'rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
                  kindPill(lesson.block_type),
                )}
              >
                {kindShort(lesson.block_type)}
              </span>
              <span className="text-[13px] text-[color:var(--t2)]">
                Lesson {lessonIndex + 1} of {blocks.length} · ~{blockMinutes(lesson.block_type)} min
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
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
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              <Play className="size-3.5" aria-hidden="true" />
              {canManage ? 'Preview as learner' : 'Start lesson'}
            </Link>
            {canManage ? (
              <Link
                href={libraryModuleEditorHref(moduleId, courseId, lesson.id)}
                title={LIBRARY_LESSON_EDITOR_OPEN_TITLE}
                aria-label={libraryLessonEditorOpenAriaLabel()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--s2)] px-3 text-[13px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
              >
                {LIBRARY_COURSE_EDITOR_LABEL}
                <ExternalLink className="size-3.5 opacity-60" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>

        {toast ? (
          <p className="mt-4 text-[13px] font-medium text-[color:var(--blue)]" role="status">
            {toast}
          </p>
        ) : null}

        <section
          ref={lessonContentRef}
          className="relative mt-6 w-full rounded-2xl bg-[color:var(--s2)] p-5 sm:p-6 lg:p-8"
        >
          {lesson.block_type.toLowerCase() !== 'intro' ? (
            <p className="mb-4 text-[13px] font-medium text-[color:var(--t2)]">
              {previewContentTitle(lesson, lessonIndex)}
            </p>
          ) : null}

          {canManage ? (
            <p className="mb-5 text-[13px] leading-relaxed text-[color:var(--t2)]">
              Select text, then{' '}
              <span className="font-semibold text-[color:var(--t1)]">Ask Hatch</span>,{' '}
              <span className="font-semibold text-[color:var(--t1)]">Improve</span>, or{' '}
              <span className="font-semibold text-[color:var(--t1)]">Edit</span>. Double-click a
              selection to open Ask Hatch.
            </p>
          ) : null}

          <div className={cn('w-full', canManage && 'select-text')}>
            <LibraryLessonBlockPreview lesson={lesson} lessonIndex={lessonIndex} moduleId={moduleId} />
          </div>

          {canManage ? (
            <LibraryLessonHatchSelection
              courseId={courseId}
              moduleId={moduleId}
              blockId={lesson.id}
              containerRef={lessonContentRef}
              onLessonUpdated={() => void load()}
            />
          ) : null}

          {lessonBodyEmpty && canManage ? (
            <div className="mt-5 rounded-lg bg-[color:var(--at)]/20 px-4 py-3">
              <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                This lesson has no generated body yet. Wait for Sales Ramp content generation on the course
                page, or open <strong className="font-medium text-[color:var(--t1)]">{LIBRARY_COURSE_EDITOR_LABEL}</strong>{' '}
                to regenerate.
              </p>
            </div>
          ) : null}

          {canManage ? (
            <LibraryLessonHatchPanel
              open={hatchOpen}
              onOpenChange={setHatchOpen}
              notes={notes}
              onNotesChange={setNotes}
              onSave={() => void handleSaveNotes()}
              onRegenerate={() => void handleRegenerate()}
              saving={saving}
              regenerating={regenerating}
              hasStoredNotes={Boolean(lessonHatchNotes(lesson.content))}
            />
          ) : null}
        </section>

        {(prev || next) && (
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            {prev ? (
              <button
                type="button"
                onClick={() => goToLesson(prev.id)}
                className="rounded-lg bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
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
                className="rounded-lg bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                Next lesson →
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
