'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import type { CourseBlueprint, CourseLesson, CourseModule } from '@/types/course-blueprint'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Button } from '@/components/ui/button'
import { HairlineField, hairlineTextarea } from '@/features/hatch-course/components/HairlineField'
import { EditorField } from '@/features/hatch-course/components/EditorField'
import { cn } from '@/lib/utils'

type ContentMode = 'write' | 'upload' | 'generate'

async function extractUploadText(file: File): Promise<string> {
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const parts: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      parts.push(content.items.map((item) => ('str' in item && typeof item.str === 'string' ? item.str : '')).join(' '))
    }
    return parts.join('\n\n').trim()
  }
  return (await file.text()).trim()
}

function ModePicker({ mode, onChange }: { mode: ContentMode; onChange: (mode: ContentMode) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {(
        [
          ['write', 'Write'],
          ['upload', 'Upload file'],
          ['generate', 'Generate with AI'],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={cn(
            'rounded-md px-3 py-1.5 text-sn-xs font-semibold',
            mode === id ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export function BlueprintCourseEditor({
  courseId,
  onAvailability,
  onChanged,
}: {
  courseId: string
  onAvailability?: (available: boolean) => void
  onChanged?: () => void
}) {
  const [blueprint, setBlueprint] = useState<CourseBlueprint | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [mode, setMode] = useState<ContentMode>('write')
  const [target, setTarget] = useState<'module' | 'lesson' | null>(null)
  const [moduleId, setModuleId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [objective, setObjective] = useState('')
  const [body, setBody] = useState('')
  const [editingLesson, setEditingLesson] = useState<{ moduleId: string; lesson: CourseLesson } | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editBody, setEditBody] = useState('')
  const [editMode, setEditMode] = useState<ContentMode>('write')
  const [renaming, setRenaming] = useState<CourseModule | null>(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [renameObjective, setRenameObjective] = useState('')
  const [deleting, setDeleting] = useState<{ kind: 'module' | 'lesson'; moduleId: string; lessonId?: string; title: string } | null>(
    null,
  )

  const load = useCallback(async () => {
    const res = await authFetch<CourseBlueprint>(`/api/courses/${encodeURIComponent(courseId)}/blueprint`)
    if (res.status === 404 || !res.data?.modules) {
      setMissing(true)
      setBlueprint(null)
      onAvailability?.(false)
      return
    }
    setMissing(false)
    setBlueprint(res.data)
    setExpandedId((current) => current || res.data?.modules[0]?.id || null)
    onAvailability?.(true)
  }, [courseId, onAvailability])

  useEffect(() => {
    void load()
  }, [load])

  async function mutate(path: string, method: string, payload?: unknown) {
    setBusy(true)
    setError(null)
    const res = await authFetch<CourseBlueprint>(path, {
      method,
      body: payload ? JSON.stringify(payload) : undefined,
      timeoutMs: 70000,
    })
    setBusy(false)
    if (res.error || !res.data?.modules) {
      setError(res.error || 'Could not update the course.')
      return false
    }
    setBlueprint(res.data)
    onChanged?.()
    return true
  }

  function openCreate(nextTarget: 'module' | 'lesson', nextModuleId?: string) {
    setTarget(nextTarget)
    setModuleId(nextModuleId || null)
    setMode('write')
    setTitle('')
    setObjective('')
    setBody('')
    setEditingLesson(null)
    setError(null)
  }

  function openEdit(nextModuleId: string, lesson: CourseLesson) {
    setEditingLesson({ moduleId: nextModuleId, lesson })
    setEditTitle(lesson.title)
    setEditBody(lesson.learn?.body || '')
    setEditMode('write')
    setTarget(null)
    setError(null)
  }

  async function submitCreate() {
    if (title.trim().length < 2) return
    const payload = {
      mode,
      title: title.trim(),
      objective: objective.trim() || title.trim(),
      lessonTitle: title.trim(),
      prompt: body.trim(),
      sourceText: body.trim(),
    }
    const ok =
      target === 'module'
        ? await mutate(`/api/courses/${encodeURIComponent(courseId)}/blueprint/modules`, 'POST', payload)
        : moduleId
          ? await mutate(
              `/api/courses/${encodeURIComponent(courseId)}/blueprint/modules/${encodeURIComponent(moduleId)}/lessons`,
              'POST',
              payload,
            )
          : false
    if (ok) {
      setTarget(null)
      setTitle('')
      setObjective('')
      setBody('')
    }
  }

  async function submitEdit() {
    if (!editingLesson || editTitle.trim().length < 2) return
    const payload = {
      title: editTitle.trim(),
      headline: editTitle.trim(),
      body: editBody.trim(),
      mode: editMode,
      prompt: editBody.trim(),
      sourceText: editBody.trim(),
    }
    const ok = await mutate(
      `/api/courses/${encodeURIComponent(courseId)}/blueprint/modules/${encodeURIComponent(editingLesson.moduleId)}/lessons/${encodeURIComponent(editingLesson.lesson.id)}`,
      'PATCH',
      payload,
    )
    if (ok) setEditingLesson(null)
  }

  const contentReady =
    mode === 'generate' || (mode === 'upload' ? body.trim().length >= 20 : body.trim().length >= 12)
  const editReady =
    editMode === 'generate' || (editMode === 'upload' ? editBody.trim().length >= 20 : editBody.trim().length >= 12)
  const lessonTotal = blueprint?.modules.reduce((sum, module) => sum + module.lessons.length, 0) || 0

  if (missing) return null
  if (!blueprint) {
    return <p className="text-sn-sm text-[color:var(--t3)]">Loading course modules…</p>
  }

  return (
    <section className="space-y-4" aria-labelledby="curriculum-heading">
      <div>
        <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Training</p>
        <h2 id="curriculum-heading" className="mt-1 text-sn-lg font-semibold text-[color:var(--t1)]">
          Modules and lessons
        </h2>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
          {blueprint.modules.length} modules · {lessonTotal} lessons
        </p>
      </div>

      <ul className="space-y-2.5">
        {blueprint.modules.map((module: CourseModule, index) => {
          const expanded = expandedId === module.id
          return (
            <li
              key={module.id}
              className={cn(
                'group overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] transition-[background-color,box-shadow,border-color] duration-200',
                expanded ? 'shadow-[0_8px_24px_rgba(0,0,0,0.22)] ring-1 ring-[color:var(--blue)]/25' : 'hover:border-[color:rgba(255,255,255,0.12)]',
              )}
            >
              <div className={cn('flex min-h-16 items-center gap-2 px-3 py-3.5 sm:px-4', expanded ? 'bg-[color:var(--bt)]/12' : 'bg-transparent')}>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : module.id)}
                  aria-expanded={expanded}
                  aria-label={`${expanded ? 'Collapse' : 'Expand'} lessons for ${module.title}`}
                  className={cn(
                    'inline-flex size-8 shrink-0 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
                    expanded ? 'bg-[color:var(--blue)] text-white' : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : module.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
                >
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-md text-sn-xs font-bold tabular-nums',
                      expanded ? 'bg-[color:var(--blue)]/20 text-[color:var(--blue)]' : 'bg-[color:var(--s4)] text-[color:var(--t2)]',
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
                      {formatLibraryCourseTitle(module.title)}
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sn-xs text-[color:var(--t2)]">
                      <span>
                        {module.lessons.length} lesson{module.lessons.length === 1 ? '' : 's'}
                      </span>
                      <span className="text-[color:var(--t3)]" aria-hidden>
                        ·
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-1.5 rounded-full bg-[color:var(--g)]" aria-hidden />
                        Ready
                      </span>
                    </span>
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setRenaming(module)
                      setRenameTitle(module.title)
                      setRenameObjective(module.objective)
                    }}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] disabled:opacity-40"
                    aria-label={`Rename ${module.title}`}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        disabled={busy}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] disabled:opacity-40"
                        aria-label={`Actions for ${module.title}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)]">
                      <DropdownMenuItem
                        onSelect={() => {
                          setRenaming(module)
                          setRenameTitle(module.title)
                          setRenameObjective(module.objective)
                        }}
                      >
                        <Pencil className="size-3.5" /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={blueprint.modules.length < 2}
                        onSelect={() => setDeleting({ kind: 'module', moduleId: module.id, title: module.title })}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>

              {expanded ? (
                <div className="border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-3 pb-3 pt-2 sm:px-4">
                  <p className="mb-2 px-1 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t2)]">Lessons</p>
                  <ul className="space-y-0.5">
                    {module.lessons.map((lesson, lessonIndex) => (
                      <li key={lesson.id} className="group/lesson">
                        <div className="-mx-1 flex items-center gap-3 px-1 py-2.5 transition-colors duration-150 hover:bg-[color:var(--s2)]/60 sm:gap-4 sm:py-3">
                          <button
                            type="button"
                            onClick={() => openEdit(module.id, lesson)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 sm:gap-4"
                          >
                            <span className="flex w-6 shrink-0 items-center justify-center text-sn-xs font-medium tabular-nums text-[color:var(--t2)] group-hover/lesson:text-[color:var(--t1)]">
                              {lessonIndex + 1}
                            </span>
                            <div className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                              <div className="min-w-0">
                                <p className="text-sn-sm font-medium leading-snug text-[color:var(--t1)]">{lesson.title}</p>
                                {lesson.learn?.body ? (
                                  <p className="mt-0.5 line-clamp-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">{lesson.learn.body}</p>
                                ) : null}
                              </div>
                              <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                                <span className="rounded-md bg-[color:var(--bt)] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                                  Lesson
                                </span>
                                <span className="w-9 text-right text-sn-xs tabular-nums text-[color:var(--t2)]">
                                  {lesson.durationMinutes || 8}m
                                </span>
                              </div>
                            </div>
                            <ChevronRight className="size-4 shrink-0 text-[color:var(--t2)] transition-transform duration-150 group-hover/lesson:translate-x-0.5 group-hover/lesson:text-[color:var(--blue)]" />
                          </button>
                          <button
                            type="button"
                            disabled={busy || module.lessons.length < 2}
                            onClick={() => setDeleting({ kind: 'lesson', moduleId: module.id, lessonId: lesson.id, title: lesson.title })}
                            className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:opacity-30"
                            aria-label={`Delete ${lesson.title}`}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => openCreate('lesson', module.id)}
                    className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-lg px-2 text-sn-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)]"
                  >
                    <Plus className="size-3.5" />
                    Add lesson
                  </button>
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>

      <button
        type="button"
        onClick={() => openCreate('module')}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 text-sn-sm font-semibold text-[color:var(--blue)] outline-none transition-colors hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
      >
        <Plus className="size-4" />
        Add module
      </button>

      {error ? <p className="text-sn-sm text-[color:var(--a)]">{error}</p> : null}

      <Dialog open={Boolean(target)} onOpenChange={(open) => !open && !busy && setTarget(null)}>
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="flex max-h-[min(90vh,calc(100%-2rem))] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[480px]"
        >
          <div className="relative shrink-0 border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-5 pt-6">
            <DialogHeader className="gap-1.5 space-y-0 pr-8 text-left">
              <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                {target === 'module' ? 'Add a module' : 'Add a lesson'}
              </DialogTitle>
              <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Write the content, upload a file, or generate it from verified course facts.
              </DialogDescription>
            </DialogHeader>
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <ModePicker mode={mode} onChange={setMode} />
            <HairlineField
              label={target === 'module' ? 'Module title' : 'Lesson title'}
              value={title}
              onChange={setTitle}
              placeholder={target === 'module' ? 'e.g. Product Overview' : 'e.g. Exterior identity'}
            />
            {target === 'module' ? (
              <HairlineField label="What reps should learn" value={objective} onChange={setObjective} placeholder="Identify this vehicle on the lot" />
            ) : null}
            {mode === 'upload' ? (
              <label className="block rounded-xl border border-dashed border-[color:var(--line2)] px-3.5 py-3 text-sn-sm text-[color:var(--t2)]">
                Upload .txt, .md, .csv, or .pdf
                <input
                  type="file"
                  accept=".txt,.md,.csv,.pdf,application/pdf,text/plain"
                  className="mt-2 block w-full text-sn-xs"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    void extractUploadText(file)
                      .then((text) => setBody(text.slice(0, 20000)))
                      .catch(() => setError('Could not read that file.'))
                  }}
                />
              </label>
            ) : (
              <EditorField label={mode === 'generate' ? 'Optional prompt' : 'Lesson content'}>
                <textarea
                  className={cn(hairlineTextarea, 'min-h-[108px] text-sn-base')}
                  rows={4}
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  placeholder={
                    mode === 'generate'
                      ? 'Tell the AI what this lesson must cover. It stays on verified facts.'
                      : 'Write the lesson content reps should learn.'
                  }
                />
              </EditorField>
            )}
            {mode === 'upload' && body ? <p className="line-clamp-3 text-sn-xs text-[color:var(--t3)]">{body}</p> : null}
          </div>
          <DialogFooter className="border-t border-[color:var(--line)] px-6 py-4">
            <Button type="button" variant="ghost" onClick={() => setTarget(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" disabled={busy || title.trim().length < 2 || !contentReady} onClick={() => void submitCreate()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingLesson)} onOpenChange={(open) => !open && !busy && setEditingLesson(null)}>
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="flex max-h-[min(90vh,calc(100%-2rem))] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[480px]"
        >
          <DialogHeader className="shrink-0 gap-2 px-6 pb-0 pt-6 pr-12">
            <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">Edit lesson</DialogTitle>
            <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Rewrite it, replace it from a file, or regenerate it from verified course facts.
            </DialogDescription>
          </DialogHeader>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
            <ModePicker mode={editMode} onChange={setEditMode} />
            <HairlineField label="Lesson title" value={editTitle} onChange={setEditTitle} />
            {editMode === 'upload' ? (
              <label className="block rounded-xl border border-dashed border-[color:var(--line2)] px-3.5 py-3 text-sn-sm text-[color:var(--t2)]">
                Upload replacement text
                <input
                  type="file"
                  accept=".txt,.md,.csv,.pdf,application/pdf,text/plain"
                  className="mt-2 block w-full text-sn-xs"
                  onChange={(event) => {
                    const file = event.target.files?.[0]
                    if (!file) return
                    void extractUploadText(file)
                      .then((text) => setEditBody(text.slice(0, 20000)))
                      .catch(() => setError('Could not read that file.'))
                  }}
                />
              </label>
            ) : (
              <EditorField label={editMode === 'generate' ? 'Optional prompt' : 'Lesson content'}>
                <textarea
                  className={cn(hairlineTextarea, 'min-h-[108px] text-sn-base')}
                  rows={5}
                  value={editBody}
                  onChange={(event) => setEditBody(event.target.value)}
                />
              </EditorField>
            )}
            {editMode === 'upload' && editBody ? <p className="line-clamp-3 text-sn-xs text-[color:var(--t3)]">{editBody}</p> : null}
          </div>
          <DialogFooter className="border-t border-[color:var(--line)] px-6 py-4">
            <Button type="button" variant="ghost" onClick={() => setEditingLesson(null)} disabled={busy}>
              Cancel
            </Button>
            <Button type="button" disabled={busy || editTitle.trim().length < 2 || !editReady} onClick={() => void submitEdit()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : null}
              Save lesson
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(renaming)} onOpenChange={(open) => !open && !busy && setRenaming(null)}>
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[480px]"
        >
          <DialogHeader className="gap-2 px-6 pb-0 pt-6 pr-12">
            <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">Rename module</DialogTitle>
            <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
              Update the title and objective shown in the course structure.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 px-6 py-5">
            <HairlineField label="Module title" value={renameTitle} onChange={setRenameTitle} />
            <HairlineField label="Objective" value={renameObjective} onChange={setRenameObjective} />
          </div>
          <DialogFooter className="border-t border-[color:var(--line)] px-6 py-4">
            <Button type="button" variant="ghost" onClick={() => setRenaming(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={busy || renameTitle.trim().length < 2 || !renaming}
              onClick={() => {
                if (!renaming) return
                void mutate(
                  `/api/courses/${encodeURIComponent(courseId)}/blueprint/modules/${encodeURIComponent(renaming.id)}`,
                  'PATCH',
                  { title: renameTitle.trim(), objective: renameObjective.trim() },
                ).then((ok) => {
                  if (ok) setRenaming(null)
                })
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && !busy && setDeleting(null)}>
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="rounded-2xl border-0 bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[420px]"
        >
          <DialogHeader>
            <DialogTitle>Delete {deleting?.kind === 'module' ? 'module' : 'lesson'}?</DialogTitle>
            <DialogDescription>
              {deleting?.title} will be removed from this course. Learners will see the updated structure.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy || !deleting}
              onClick={() => {
                if (!deleting) return
                const path =
                  deleting.kind === 'module'
                    ? `/api/courses/${encodeURIComponent(courseId)}/blueprint/modules/${encodeURIComponent(deleting.moduleId)}`
                    : `/api/courses/${encodeURIComponent(courseId)}/blueprint/modules/${encodeURIComponent(deleting.moduleId)}/lessons/${encodeURIComponent(deleting.lessonId || '')}`
                void mutate(path, 'DELETE').then((ok) => {
                  if (ok) setDeleting(null)
                })
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
