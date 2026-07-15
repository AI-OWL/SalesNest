'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Sparkles,
  Type,
  X,
} from 'lucide-react'
import { buildLibraryLearnerPreviewHref } from '@/lib/hatch/libraryLearnerPreview'
import { fetchLibraryCourseById } from '@/lib/library/fetchLibraryCourseById'
import {
  generateHatchBlockContent,
  generateHatchModuleContent,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import {
  LibraryLessonBlockPreview,
  previewContentTitle,
} from '@/components/library/LibraryLessonBlockPreview'
import { LibraryLessonHatchSelection } from '@/components/library/LibraryLessonHatchSelection'
import {
  extractLessonSections,
  lessonDisplayTitle,
  lessonListPrimary,
} from '@/lib/library/libraryCurriculumContent'
import { libraryLessonDetailHref } from '@/lib/library/lessonDetailHref'
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref'
import { ContentBlockEditor } from '@/features/hatch-course/components/ContentBlockEditor'
import { EditorStyleNotepad } from '@/features/hatch-course/components/EditorStyleNotepad'
import { LiveLessonPreview } from '@/features/hatch-course/components/LiveLessonPreview'
import { ModuleAiChat } from '@/features/hatch-course/components/ModuleAiChat'
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore'
import {
  getCachedLibraryCourse,
  setCachedLibraryCourse,
  type CachedLibraryCoursePayload,
} from '@/lib/library/courseLessonNavCache'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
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
  const [autoGenerating, setAutoGenerating] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [styleOpen, setStyleOpen] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [draftContent, setDraftContent] = useState<Record<string, unknown> | null>(null)
  const [regenerating, setRegenerating] = useState(false)
  const lessonContentRef = useRef<HTMLElement>(null)
  const fetchCourse = useHatchCourseStore((s) => s.fetchCourse)
  const fetchModule = useHatchCourseStore((s) => s.fetchModule)
  const currentModule = useHatchCourseStore((s) => s.currentModule)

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

  const sortedModules = useMemo(
    () => [...(data?.modules ?? [])].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [data?.modules],
  )

  const nextModule = useMemo(() => {
    if (!nextBlock && lessonIndex === blocks.length - 1 && blocks.length > 0) {
      const idx = sortedModules.findIndex((m) => m.id === moduleId)
      if (idx >= 0 && idx < sortedModules.length - 1) return sortedModules[idx + 1] ?? null
    }
    return null
  }, [nextBlock, lessonIndex, blocks.length, sortedModules, moduleId])

  const nextModuleFirstLesson = useMemo(() => {
    if (!nextModule) return null
    const lessons = [...(nextModule.content_blocks ?? [])].sort(
      (a, b) => a.order_index - b.order_index,
    )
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

  useEffect(() => {
    if (prevBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, prevBlock.id))
    if (nextBlock) router.prefetch(libraryLessonDetailHref(courseId, moduleId, nextBlock.id))
    if (nextModule && nextModuleFirstLesson) {
      router.prefetch(
        libraryLessonDetailHref(courseId, nextModule.id, nextModuleFirstLesson.id),
      )
    }
  }, [
    router,
    courseId,
    moduleId,
    prevBlock,
    nextBlock,
    nextModule,
    nextModuleFirstLesson,
  ])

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
    if (isEditing) return
    lessonContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [lessonId, isEditing])

  useEffect(() => {
    setIsEditing(false)
    setStyleOpen(false)
    setAiOpen(false)
    setDraftContent(null)
  }, [lessonId])

  const startEditing = useCallback(async () => {
    setIsEditing(true)
    setStyleOpen(false)
    setAiOpen(false)
    setDraftContent(null)
    await fetchCourse(courseId)
    await fetchModule(moduleId, { force: true })
  }, [courseId, moduleId, fetchCourse, fetchModule])

  const stopEditing = useCallback(async () => {
    setIsEditing(false)
    setStyleOpen(false)
    setAiOpen(false)
    setDraftContent(null)
    await load({ silent: true })
  }, [load])

  const handleRegenerateLesson = useCallback(async () => {
    if (regenerating) return
    if (
      !window.confirm(
        'Regenerate this lesson from Company DNA? Your current edits for this lesson will be replaced.',
      )
    ) {
      return
    }
    setRegenerating(true)
    setDraftContent(null)
    try {
      const { ok, error } = await generateHatchBlockContent(courseId, moduleId, lessonId)
      if (!ok) {
        setToast(error ?? 'Could not regenerate. Try again.')
        window.setTimeout(() => setToast(null), 4000)
        return
      }
      await fetchModule(moduleId, { force: true })
      await load({ silent: true })
      setToast('Lesson regenerated.')
      window.setTimeout(() => setToast(null), 4000)
    } finally {
      setRegenerating(false)
    }
  }, [regenerating, courseId, moduleId, lessonId, fetchModule, load])

  useEffect(() => {
    if (!isEditing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        void stopEditing()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isEditing, stopEditing])

  const editorBlock = useMemo((): ContentBlock | null => {
    if (!lesson) return null
    const fromStore = currentModule?.content_blocks?.find((b) => b.id === lessonId)
    if (fromStore) return fromStore
    return {
      id: lesson.id,
      module_id: moduleId,
      block_type: lesson.block_type as ContentBlock['block_type'],
      order_index: lesson.order_index,
      content: (lesson.content ?? {}) as Record<string, unknown>,
      created_at: '',
      updated_at: '',
    }
  }, [lesson, currentModule?.content_blocks, lessonId, moduleId])

  const handleDraftChange = useCallback((content: Record<string, unknown>) => {
    setDraftContent(content)
  }, [])

  const handleSaved = useCallback((ok: boolean) => {
    setToast(ok ? 'Lesson saved successfully.' : 'Could not save. Try again.')
    window.setTimeout(() => setToast(null), 4000)
  }, [])

  const courseHref = libraryCourseDetailHref(courseId)

  if (loading || autoGenerating) {
    return (
      <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]" aria-busy="true">
        <RouteMorphLoading
          label={autoGenerating ? 'Generating lesson from Company DNA' : 'Loading lesson'}
          variant="embedded"
        />
      </div>
    )
  }

  if (err || !data || !mod || !lesson || lessonIndex < 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-7 py-16">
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

  /* ── Edit mode: simple full-height editor ── */
  if (isEditing && editorBlock && canManage) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-[color:var(--t3)]">Editing lesson</p>
            <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
              {title}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRegenerateLesson()}
              disabled={regenerating}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {regenerating ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden />
              )}
              <span className="hidden sm:inline">
                {regenerating ? 'Regenerating…' : 'Regenerate'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAiOpen((o) => !o)}
              aria-pressed={aiOpen}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
                aiOpen
                  ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                  : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
              )}
            >
              <Sparkles className="size-3.5" aria-hidden />
              Ask Hatch
            </button>

            <button
              type="button"
              onClick={() => void stopEditing()}
              className="inline-flex size-9 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Close editor"
              title="Close editor"
            >
              <X className="size-5" aria-hidden />
            </button>
          </div>
        </header>

        {toast ? (
          <p
            className={cn(
              'shrink-0 px-4 py-2.5 text-[13px] font-medium',
              toast.toLowerCase().includes('could not') || toast.toLowerCase().includes('try again')
                ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
                : 'bg-[color:var(--gt)] text-[color:var(--g)]',
            )}
            role="status"
          >
            {toast}
          </p>
        ) : null}

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <section
            className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--s1)]"
            aria-label="Lesson editor"
          >
            <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-6">
              <div>
                <p className="text-[13px] font-medium text-[color:var(--t1)]">Edit lesson</p>
                <p className="text-[11px] text-[color:var(--t3)]">Changes appear in preview</p>
              </div>
              <button
                type="button"
                onClick={() => setStyleOpen((o) => !o)}
                aria-pressed={styleOpen}
                title="Format text"
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-md transition-colors',
                  styleOpen
                    ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                    : 'text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                )}
              >
                <Type className="size-3.5" aria-hidden />
              </button>
            </div>
            <EditorStyleNotepad open={styleOpen} onClose={() => setStyleOpen(false)} />
            <div className="sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto touch-pan-y px-6 pb-8 pt-2 sm:px-8">
              <div className="mx-auto w-full max-w-[480px] p-1 sm:p-2">
                <ContentBlockEditor
                  key={`${editorBlock.id}:${editorBlock.updated_at}`}
                  block={editorBlock}
                  moduleId={moduleId}
                  courseId={courseId}
                  onDraftChange={handleDraftChange}
                  onEditorFocus={() => setStyleOpen(true)}
                  onSaved={handleSaved}
                />
              </div>
            </div>
          </section>

          <LiveLessonPreview
            block={editorBlock}
            draftContent={draftContent}
            moduleId={moduleId}
            className="flex-1"
          />

          {aiOpen ? (
            <aside
              className="flex h-full min-h-0 w-[280px] shrink-0 flex-col border-l border-[color:var(--line)] bg-[color:var(--s1)]"
              aria-label="Hatch assistant"
            >
              <div className="flex h-11 shrink-0 items-center justify-between border-b border-[color:var(--line)] px-4">
                <p className="text-[13px] font-medium text-[color:var(--t2)]">Ask Hatch</p>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="inline-flex size-8 items-center justify-center rounded-md text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                  aria-label="Close assistant"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <ModuleAiChat
                  courseId={courseId}
                  moduleTitle={mod.title}
                  embeddedInSidePanel
                />
              </div>
            </aside>
          ) : null}
        </div>
      </div>
    )
  }

  /* ── View mode: review lesson; Edit opens the editor ── */
  return (
    <div className="sn-v3-scrollbar flex min-h-0 flex-1 flex-col overflow-y-auto bg-[color:var(--bg)]">
      <div className={cn('mx-auto w-full px-7 pb-14 pt-7', WORKSPACE_CONTENT_MAX)}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <Link
              href={courseHref}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden="true" />
              Back to curriculum
            </Link>
            <h1 className="mt-4 text-[26px] font-bold leading-snug tracking-[-0.03em] text-[color:var(--t1)]">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-[color:var(--t2)]">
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
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
            >
              <Play className="size-3.5" aria-hidden="true" />
              {canManage ? 'Review as learner' : 'Start lesson'}
            </Link>
            {canManage ? (
              <button
                type="button"
                onClick={() => void startEditing()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3.5 text-[13px] font-semibold text-white hover:opacity-90"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit
              </button>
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
          className="relative mt-8 w-full rounded-xl bg-[color:var(--s1)] p-6 ring-1 ring-[color:var(--line)] sm:p-8 lg:p-10"
        >
          {lesson.block_type.toLowerCase() !== 'intro' ? (
            <p className="mb-4 text-[13px] font-medium text-[color:var(--t2)]">
              {previewContentTitle(lesson, lessonIndex)}
            </p>
          ) : null}

          {canManage ? (
            <p className="mb-6 text-[13px] leading-relaxed text-[color:var(--t3)]">
              Review this lesson, then click <span className="font-medium text-[color:var(--t1)]">Edit</span> to
              change it.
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
                This lesson has no generated body yet. Click{' '}
                <strong className="font-medium text-[color:var(--t1)]">Edit</strong> to write it here.
              </p>
            </div>
          ) : null}
        </section>

        {(prev || next || nextModule) && (
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            {prev ? (
              <button
                type="button"
                onClick={() => goToLesson(prev.id)}
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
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
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              >
                Next lesson →
              </button>
            ) : nextModule && nextModuleFirstLesson ? (
              <button
                type="button"
                onClick={() => goToLesson(nextModuleFirstLesson.id, nextModule.id)}
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
                title={nextModule.title}
              >
                Next module →
              </button>
            ) : nextModule ? (
              <Link
                href={libraryCourseDetailHref(courseId, { moduleId: nextModule.id })}
                className="rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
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
