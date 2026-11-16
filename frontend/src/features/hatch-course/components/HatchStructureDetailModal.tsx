'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ChevronRight,
  Loader2,
  X,
} from 'lucide-react'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { LibraryLessonBlockPreview } from '@/components/library/LibraryLessonBlockPreview'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import { lessonDisplayTitle, lessonHatchNotes } from '@/lib/library/libraryCurriculumContent'
import { useHatchCourseStore, type ContentBlock, type Module } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'

const MODAL_SHELL =
  'flex h-[min(90vh,880px)] w-full max-w-[min(96vw,720px)] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--bg)] p-0 shadow-[0_24px_80px_rgba(0,0,0,0.5)] ring-0 outline-none sm:max-w-[min(96vw,800px)]'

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
  return 'bg-[color:var(--s2)] text-[color:var(--t3)]'
}

function lessonListLabel(block: ContentBlock, index: number): string {
  return `Lesson ${index + 1} · ${kindShort(block.block_type)}`
}

type HatchStructureDetailModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  courseId: string
  moduleId: string | null
  onUpdated: () => void
}

export function HatchStructureDetailModal({
  open,
  onOpenChange,
  courseId,
  moduleId,
  onUpdated,
}: HatchStructureDetailModalProps) {
  const { course, generateContent, updateContentBlock, generatingContent } = useHatchCourseStore()
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const mod: Module | null = useMemo(
    () => (moduleId && course ? course.modules.find((m) => m.id === moduleId) ?? null : null),
    [course, moduleId],
  )

  const blocks = useMemo(
    () => [...(mod?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [mod?.content_blocks],
  )

  const lesson: ContentBlock | null = useMemo(
    () => blocks.find((b) => b.id === selectedLessonId) ?? null,
    [blocks, selectedLessonId],
  )

  const lessonIndex = useMemo(
    () => blocks.findIndex((b) => b.id === selectedLessonId),
    [blocks, selectedLessonId],
  )

  useEffect(() => {
    if (!open) {
      setSelectedLessonId(null)
      setToast(null)
    }
  }, [open])

  useEffect(() => {
    setSelectedLessonId(null)
    setToast(null)
  }, [moduleId])

  useEffect(() => {
    if (!lesson) return
    setNotes(lessonHatchNotes(lesson.content))
  }, [lesson])

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 3500)
  }

  const handleSaveNotes = async () => {
    if (!lesson || !mod) return
    setSaving(true)
    const content = {
      ...(lesson.content ?? {}),
      library_admin_context: notes.trim() || null,
    }
    const ok = await updateContentBlock(mod.id, lesson.id, { content })
    setSaving(false)
    if (!ok) {
      showToast('Could not save notes')
      return
    }
    showToast('Notes saved')
    onUpdated()
  }

  const handleRegenerateLesson = async () => {
    if (!lesson || !mod) return
    setSaving(true)
    if (notes.trim() && notes !== lessonHatchNotes(lesson.content)) {
      const content = {
        ...(lesson.content ?? {}),
        library_admin_context: notes.trim(),
      }
      await updateContentBlock(mod.id, lesson.id, { content })
    }
    const ok = await generateContent(courseId, mod.id, lesson.id)
    setSaving(false)
    if (!ok) {
      showToast('Regeneration failed')
      return
    }
    showToast('Lesson regenerated from Company Information')
    onUpdated()
  }

  const handleRegenerateModule = async () => {
    if (!mod) return
    const ok = await generateContent(courseId, mod.id)
    if (!ok) {
      showToast('Module generation failed')
      return
    }
    showToast('Module lessons updated')
    onUpdated()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={MODAL_SHELL}
        overlayClassName="sn-modal-blur-backdrop"
        showCloseButton={false}
      >
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="absolute right-5 top-5 z-10 flex size-9 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          aria-label="Close"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        {!mod ? (
          <div className="flex flex-1 items-center justify-center p-10 text-sn-base text-[color:var(--t2)]">
            Module not found.
          </div>
        ) : selectedLessonId && lesson ? (
          <>
            <header className="shrink-0 bg-[color:var(--s2)]/80 px-8 pb-5 pt-8 pr-14">
              <button
                type="button"
                className="mb-4 inline-flex items-center gap-1.5 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--blue)]"
                onClick={() => setSelectedLessonId(null)}
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                {mod.title}
              </button>
              <DialogTitle className="text-left text-sn-lg font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                {lessonDisplayTitle(lesson)}
              </DialogTitle>
              <p className="mt-2 text-sn-sm text-[color:var(--t3)]">
                Lesson {lessonIndex + 1} of {blocks.length} · {kindShort(lesson.block_type)} · ~
                {blockMinutes(lesson.block_type)} min
              </p>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto sn-v3-scrollbar">
              <div className="grid gap-6 px-8 py-6 lg:grid-cols-2 lg:gap-8">
                <section className="min-w-0">
                  <p className="text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                    Lesson content
                  </p>
                  <div className="mt-3 overflow-hidden rounded-xl bg-[color:var(--bg)]">
                    {lesson && lessonIndex >= 0 ? (
                      <LibraryLessonBlockPreview
                        lesson={lesson}
                        lessonIndex={lessonIndex}
                        moduleId={mod.id}
                        courseId={courseId}
                      />
                    ) : null}
                  </div>
                </section>

                <section className="flex min-w-0 flex-col">
                  <Link
                    href={libraryModuleEditorHref(mod.id, courseId, lesson.id)}
                    className="mb-4 inline-flex h-9 w-fit items-center rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90"
                  >
                    Edit in course editor
                  </Link>
                  <p className="text-sn-base font-semibold text-[color:var(--t1)]">Notes for Hatch</p>
                  <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t3)]">
                    Optional context Hatch uses with your Company Information when you regenerate.
                  </p>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={8}
                    className="mt-4 min-h-[160px] flex-1 resize-y rounded-xl bg-[color:var(--s2)] px-4 py-3 text-sn-base leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:ring-2 focus:ring-[color:var(--blue)]/30"
                    placeholder="Add context for this lesson…"
                  />
                </section>
              </div>
            </div>

            <footer className="shrink-0 bg-[color:var(--s2)]/60 px-8 py-5">
              {toast ? (
                <p className="mb-3 text-sn-sm font-medium text-[color:var(--blue)]" role="status">
                  {toast}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={saving || generatingContent}
                  className="inline-flex h-10 min-w-[140px] flex-1 items-center justify-center rounded-xl bg-[color:var(--s3)] text-sn-base font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s4)] disabled:opacity-50 sm:flex-none"
                  onClick={() => void handleSaveNotes()}
                >
                  {saving ? <Loader2 className="size-4 animate-spin" /> : 'Save notes'}
                </button>
                <button
                  type="button"
                  disabled={saving || generatingContent}
                  className="inline-flex h-10 min-w-[180px] flex-1 items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] text-sn-base font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 sm:flex-none"
                  onClick={() => void handleRegenerateLesson()}
                >
                  {generatingContent ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : null}
                  Regenerate lesson
                </button>
              </div>
            </footer>
          </>
        ) : (
          <>
            <header className="shrink-0 bg-[color:var(--s2)]/80 px-8 pb-6 pt-8 pr-14">
              <DialogTitle className="text-left text-sn-xl font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
                {mod.title}
              </DialogTitle>
              {mod.description ? (
                <p className="mt-3 max-w-prose text-sn-base leading-relaxed text-[color:var(--t2)]">
                  {mod.description}
                </p>
              ) : null}
              <p className="mt-3 text-sn-sm text-[color:var(--t3)]">
                {blocks.length} lesson{blocks.length === 1 ? '' : 's'} · {mod.status}
              </p>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto sn-v3-scrollbar px-8 py-2 pb-8">
              {toast ? (
                <p className="mb-4 text-sn-sm font-medium text-[color:var(--blue)]" role="status">
                  {toast}
                </p>
              ) : null}

              {blocks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl bg-[color:var(--s2)] px-6 py-16 text-center">
                  <p className="text-sn-base text-[color:var(--t2)]">No lessons in this module yet.</p>
                  <button
                    type="button"
                    disabled={generatingContent}
                    className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[color:var(--blue)] px-5 text-sn-base font-semibold text-white disabled:opacity-50"
                    onClick={() => void handleRegenerateModule()}
                  >
                    {generatingContent ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : null}
                    Generate lessons
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-4 flex items-center justify-between gap-4">
                    <p className="text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t3)]">
                      Lessons
                    </p>
                    <button
                      type="button"
                      disabled={generatingContent}
                      className="text-sn-sm font-medium text-[color:var(--blue)] transition-opacity hover:opacity-80 disabled:opacity-50"
                      onClick={() => void handleRegenerateModule()}
                    >
                      Regenerate all
                    </button>
                  </div>
                  <ul className="space-y-2">
                    {blocks.map((b, bi) => (
                      <li key={b.id}>
                        <button
                          type="button"
                          className="group flex w-full items-center gap-4 rounded-xl bg-[color:var(--s2)] px-4 py-3.5 text-left transition-all duration-150 hover:bg-[color:var(--s3)] hover:shadow-[0_4px_20px_rgba(0,0,0,0.2)]"
                          onClick={() => setSelectedLessonId(b.id)}
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bg)] text-sn-sm font-semibold tabular-nums text-[color:var(--t3)] group-hover:text-[color:var(--t2)]">
                            {bi + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sn-base font-medium text-[color:var(--t2)] group-hover:text-[color:var(--t1)]">
                              {lessonListLabel(b, bi)}
                            </span>
                            <span className="mt-0.5 block line-clamp-1 text-sn-xs text-[color:var(--t3)]">
                              {lessonDisplayTitle(b)}
                            </span>
                          </span>
                          <span
                            className={cn(
                              'shrink-0 rounded-md px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                              kindPill(b.block_type),
                            )}
                          >
                            {kindShort(b.block_type)}
                          </span>
                          <span className="w-10 shrink-0 text-right text-sn-xs tabular-nums text-[color:var(--t3)]">
                            {blockMinutes(b.block_type)}m
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-[color:var(--t3)] transition-transform group-hover:translate-x-0.5 group-hover:text-[color:var(--blue)]"
                            aria-hidden="true"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
