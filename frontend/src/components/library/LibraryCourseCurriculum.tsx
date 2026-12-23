'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  GripVertical,
  Loader2,
  Lock,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react'
import type { ModuleSummary } from '@/features/hatch-learning/api'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { VisualAssetsPanel } from '@/features/visual-learning/admin/VisualAssetsPanel'
import {
  getLearnerOutlineLessonAccess,
  isModuleUnlocked,
  type LessonAccess,
} from '@/features/hatch-learning/sequentialAccess'
import {
  getCompletedBlocks,
  getModuleFlowBlockId,
} from '@/features/hatch-course-rooms/progressStorage'
import {
  buildExpandedVisibleLessons,
  lessonOutlineHint,
  lessonOutlineKindShort,
  lessonOutlineTitle,
} from '@/lib/curriculum/visibleLessons'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  addHatchModule,
  DEFAULT_MODULE_BLOCK_FLOW,
  generateHatchModuleContent,
  planHatchModuleStructure,
  waitForModuleLessons,
} from '@/lib/library/courseAdminApi'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { libraryLessonDetailHref } from '@/lib/library/lessonDetailHref'
import { blockMinutes } from '@/lib/library/courseDetailDerivations'
import {
  moduleHasCompleteLessons,
  moduleNeedsLessons,
  countLessonsNeedingContentInModule,
  hatchModuleEditorialLabel,
  curriculumBlockNeedsLessonGeneration,
  type ModuleLessonCompletenessContext,
} from '@/features/hatch-course/lib/moduleContentComplete'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useHatchCourseStore, type CreationStep } from '@/store/hatchCourseStore'
import { HairlineField, hairlineTextarea } from '@/features/hatch-course/components/HairlineField'
import { EditorField } from '@/features/hatch-course/components/EditorField'

export type CurriculumModule = {
  id: string
  title: string
  description?: string | null
  order_index: number
  status: string
  dna_stale?: boolean
  block_flow?: string[] | null
  needs_lessons?: boolean
  module_metadata?: Record<string, unknown> | null
  content_blocks: {
    id: string
    block_type: string
    order_index: number
    title?: string | null
    content?: unknown
    lesson_key?: string | null
  }[]
}

type LibraryCourseCurriculumProps = {
  courseId: string
  modules: CurriculumModule[]
  onChanged: () => void
  editable?: boolean
  /**
   * Learner/rep browse mode: same structure UI as admin, but module/lesson links go to
   * the learn path (or a custom opener) and edit chrome stays hidden.
   */
  learnerMode?: boolean
  /** Enrollment progress for learnerMode status + sequential unlock. */
  progressModules?: ModuleSummary[]
  /** Overrides default admin editor navigation when opening a module. */
  onOpenModule?: (moduleId: string) => void
  /** Overrides default admin lesson detail href for each lesson row. */
  lessonHref?: (moduleId: string, lessonId: string) => string
  /** Used to resolve Sales Ramp block_flow when the API omits it (e.g. renamed module titles). */
  libraryAudience?: string | null
}

type ModuleDialog =
  | { type: 'add' }
  | { type: 'rename'; module: CurriculumModule }
  | { type: 'delete'; module: CurriculumModule }
  | null

type AddModuleGenerateState = {
  moduleId: string
  moduleTitle: string
  steps: CreationStep[]
  currentStepIndex: number
  /** Single coherent 0–100 for the progress UI (not course-wide API %). */
  progressPercent: number
  statusMessage: string
  error: string | null
  baselineReady: number
  /** Wall-clock start of the long generate step — drives smooth progress. */
  generateStartedAt: number | null
}

const ADD_MODULE_GEN_STEPS: CreationStep[] = [
  { label: 'Save module on this course', status: 'pending' },
  { label: 'Generate lessons from your description', status: 'pending' },
  { label: 'Finish up', status: 'pending' },
]

/** Expected wall time for one-module generation — used only for smooth UI progress. */
const MODULE_GEN_EXPECTED_MS = 240_000

function withStepStatus(steps: CreationStep[], index: number, status: CreationStep['status']): CreationStep[] {
  return steps.map((step, i) => (i === index ? { ...step, status } : step))
}

function advanceSteps(steps: CreationStep[], completedThrough: number): CreationStep[] {
  return steps.map((step, i) => {
    if (i < completedThrough) return { ...step, status: 'completed' as const }
    if (i === completedThrough) return { ...step, status: 'in_progress' as const }
    return { ...step, status: 'pending' as const }
  })
}

/** Map phase → stable percent band so the bar never jumps backward or fights the API. */
function phaseProgressPercent(
  phase: 0 | 1 | 2,
  generateStartedAt: number | null,
  now = Date.now(),
): number {
  if (phase === 0) return 8
  if (phase === 2) return 100
  if (!generateStartedAt) return 18
  const elapsed = Math.max(0, now - generateStartedAt)
  const t = Math.min(1, elapsed / MODULE_GEN_EXPECTED_MS)
  // Ease-out: climbs quickly early, then slows toward ~92% until real completion.
  const eased = 1 - (1 - t) * (1 - t)
  return Math.round(18 + eased * 74)
}

function moduleStatus(
  module: CurriculumModule,
  incomplete: boolean,
  lessonCompletenessCtx?: ModuleLessonCompletenessContext,
): { label: string; dotClassName: string } {
  // Prefer shared editorial labels (Needs lessons over Draft).
  void incomplete
  const editorial = hatchModuleEditorialLabel(module, lessonCompletenessCtx)
  if (editorial.tone === 'needs') {
    return { label: editorial.label, dotClassName: 'bg-[color:var(--a)]' }
  }
  if (editorial.tone === 'refresh') {
    return { label: editorial.label, dotClassName: 'bg-[color:var(--a)]' }
  }
  if (editorial.tone === 'ready') {
    return { label: editorial.label, dotClassName: 'bg-[color:var(--g)]' }
  }
  return { label: editorial.label, dotClassName: 'bg-[color:var(--a)]' }
}

function learnerModuleStatus(
  prog: ModuleSummary | undefined,
  unlocked: boolean,
): { label: string; dotClassName: string; locked: boolean } {
  if (!unlocked) {
    return { label: 'Locked', dotClassName: 'bg-[color:var(--t3)]', locked: true }
  }
  const s = (prog?.progress_status ?? '').toLowerCase()
  if (s === 'completed') {
    return { label: 'Completed', dotClassName: 'bg-[color:var(--g)]', locked: false }
  }
  if (s === 'in_progress') {
    return { label: 'In progress', dotClassName: 'bg-[color:var(--blue)]', locked: false }
  }
  return { label: 'Up next', dotClassName: 'bg-[color:var(--blue)]', locked: false }
}

function learnerStartLabel(prog: ModuleSummary | undefined): 'Start' | 'Continue' | 'Review' {
  const s = (prog?.progress_status ?? '').toLowerCase()
  if (s === 'completed') return 'Review'
  if (s === 'in_progress' || (prog?.blocks_completed ?? 0) > 0) return 'Continue'
  return 'Start'
}

function lessonTypeMeta(blockType: string): { label: string; className: string } {
  const label = lessonOutlineKindShort(blockType)
  const type = blockType.toLowerCase()
  if (type === 'intro') {
    return { label, className: 'bg-[color:var(--bt)] text-[color:var(--blue)]' }
  }
  if (type.includes('example')) {
    return { label, className: 'bg-[color:var(--put)] text-[color:var(--pu)]' }
  }
  if (type.includes('quiz')) {
    return { label, className: 'bg-[color:var(--at)] text-[color:var(--a)]' }
  }
  if (type.startsWith('activity_')) {
    return { label, className: 'bg-[color:var(--put)] text-[color:var(--pu)]' }
  }
  if (type.includes('assessment')) {
    return { label, className: 'bg-[color:var(--gt)] text-[color:var(--g)]' }
  }
  return { label, className: 'bg-[color:var(--s4)] text-[color:var(--t2)]' }
}

export function LibraryCourseCurriculum({
  courseId,
  modules,
  onChanged,
  editable = true,
  learnerMode = false,
  progressModules = [],
  onOpenModule,
  lessonHref,
  libraryAudience,
}: LibraryCourseCurriculumProps) {
  const router = useRouter()
  const canEdit = editable && !learnerMode
  const lessonCompletenessCtx = useMemo<ModuleLessonCompletenessContext>(
    () => ({ libraryAudience }),
    [libraryAudience],
  )
  const progressById = useMemo(
    () => new Map(progressModules.map((m) => [String(m.id), m] as const)),
    [progressModules],
  )
  const progressInOrder = useMemo(
    () =>
      [...progressModules].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
    [progressModules],
  )
  const reorderModules = useHatchCourseStore((state) => state.reorderModules)
  const updateModule = useHatchCourseStore((state) => state.updateModule)
  const deleteModule = useHatchCourseStore((state) => state.deleteModule)
  const addContentBlock = useHatchCourseStore((state) => state.addContentBlock)
  const [displayModules, setDisplayModules] = useState(() =>
    [...modules].sort((a, b) => a.order_index - b.order_index),
  )
  const [dialog, setDialog] = useState<ModuleDialog>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  /** Add-module wizard: 1 = description, 2 = structure preview; generate uses a separate dialog. */
  const [addModuleStep, setAddModuleStep] = useState<1 | 2>(1)
  const [structurePreview, setStructurePreview] = useState<{
    blockFlow: string[]
    previewLines: string[]
    rationale: string
    usedFallback: boolean
    siblingCount: number
  } | null>(null)
  const [structureLoading, setStructureLoading] = useState(false)
  const [structureError, setStructureError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(null)
  const [generateState, setGenerateState] = useState<AddModuleGenerateState | null>(null)

  useEffect(() => {
    setDisplayModules([...modules].sort((a, b) => a.order_index - b.order_index))
    setExpandedModuleId((current) =>
      current && modules.some((module) => module.id === current) ? current : null,
    )
  }, [modules])

  useEffect(() => {
    if (!dialog) {
      setTitle('')
      setDescription('')
      setAddModuleStep(1)
      setStructurePreview(null)
      setStructureLoading(false)
      setStructureError(null)
      return
    }
    if (dialog.type === 'rename') {
      setTitle(dialog.module.title)
      setDescription('')
      setAddModuleStep(1)
      setStructurePreview(null)
      setStructureLoading(false)
      setStructureError(null)
      return
    }
    setTitle('')
    setDescription('')
    setAddModuleStep(1)
    setStructurePreview(null)
    setStructureLoading(false)
    setStructureError(null)
  }, [dialog])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const sortableIds = useMemo(() => displayModules.map((module) => module.id), [displayModules])

  const lessonTotal = useMemo(
    () =>
      displayModules.reduce(
        (total, module) => total + buildExpandedVisibleLessons(module.content_blocks).length,
        0,
      ),
    [displayModules],
  )

  const openEditor = useCallback(
    (moduleId: string) => {
      if (onOpenModule) {
        onOpenModule(moduleId)
        return
      }
      if (learnerMode) {
        router.push(`/hatch/learn/modules/${encodeURIComponent(moduleId)}`)
        return
      }
      router.push(libraryModuleEditorHref(moduleId, courseId))
    },
    [courseId, learnerMode, onOpenModule, router],
  )

  const ensureDraftStatus = useCallback(
    async (moduleId: string) => {
      await updateModule(courseId, moduleId, { status: 'draft' })
    },
    [courseId, updateModule],
  )

  // Smooth progress while the long generate step is in flight (API has no per-module %).
  const generateTickAt = generateState?.generateStartedAt ?? null
  const generateStep = generateState?.currentStepIndex ?? -1
  const generateHasError = Boolean(generateState?.error)
  useEffect(() => {
    if (generateTickAt == null || generateHasError || generateStep !== 1) return
    const id = window.setInterval(() => {
      setGenerateState((prev) => {
        if (!prev || prev.error || prev.generateStartedAt == null || prev.currentStepIndex !== 1) {
          return prev
        }
        const next = phaseProgressPercent(1, prev.generateStartedAt)
        if (next <= prev.progressPercent) return prev
        return { ...prev, progressPercent: next }
      })
    }, 400)
    return () => window.clearInterval(id)
  }, [generateTickAt, generateStep, generateHasError])

  const runGenerationForModule = useCallback(
    async (
      moduleId: string,
      moduleTitle: string,
      baselineReady: number,
      opts?: { regenerate?: boolean; previousBlockIds?: string[] },
    ) => {
      const isRegen = Boolean(opts?.regenerate)
      const startedAt = Date.now()
      setGenerateState({
        moduleId,
        moduleTitle,
        steps: advanceSteps(ADD_MODULE_GEN_STEPS, 1),
        currentStepIndex: 1,
        progressPercent: phaseProgressPercent(1, startedAt, startedAt),
        statusMessage: isRegen
          ? 'Regenerating all lessons in this module…'
          : 'Writing lessons from your description…',
        error: null,
        baselineReady,
        generateStartedAt: startedAt,
      })

      const started = await generateHatchModuleContent(courseId, moduleId)
      if (started.error) {
        setGenerateState((prev) =>
          prev
            ? {
                ...prev,
                steps: withStepStatus(prev.steps, 1, 'pending'),
                statusMessage: 'Generation could not start.',
                error: started.error ?? 'Could not start generation.',
                generateStartedAt: null,
              }
            : null,
        )
        return
      }

      const completed = await waitForModuleLessons(courseId, moduleId, {
        maxAttempts: 240,
        intervalMs: 3000,
        previousBlockIds: opts?.previousBlockIds,
      })

      await ensureDraftStatus(moduleId)

      if (!completed) {
        setGenerateState((prev) =>
          prev
            ? {
                ...prev,
                steps: withStepStatus(prev.steps, 1, 'pending'),
                statusMessage: 'Still waiting on generation.',
                error:
                  'Generation is taking longer than expected. Your draft module is still here. Retry when you are ready.',
                generateStartedAt: null,
              }
            : null,
        )
        onChanged()
        return
      }

      setGenerateState((prev) =>
        prev
          ? {
              ...prev,
              steps: ADD_MODULE_GEN_STEPS.map((step) => ({ ...step, status: 'completed' as const })),
              currentStepIndex: 2,
              progressPercent: 100,
              statusMessage: isRegen ? 'Module regenerated.' : 'Lessons ready.',
              error: null,
              generateStartedAt: null,
            }
          : null,
      )
      setExpandedModuleId(moduleId)
      onChanged()
      await new Promise((r) => setTimeout(r, 450))
      setGenerateState(null)
    },
    [courseId, ensureDraftStatus, onChanged],
  )

  const createModuleShell = useCallback(
    async (
      nextTitle: string,
      nextDescription: string,
      planned?: {
        blockFlow: string[]
        rationale: string
      } | null,
    ) => {
      const { module, error } = await addHatchModule(courseId, {
        title: nextTitle,
        description: nextDescription,
        block_flow: planned?.blockFlow,
        module_metadata: planned
          ? { structure_planned: true, structure_rationale: planned.rationale }
          : undefined,
      })
      if (!module || error) {
        return { module: null as null, error: error ?? 'Could not add the module.' }
      }
      return { module, error: null as null }
    },
    [courseId],
  )

  const previewAddModuleStructure = async () => {
    const nextTitle = title.trim()
    const nextDescription = description.trim()
    if (!nextTitle || !nextDescription || structureLoading) return

    setStructureLoading(true)
    setStructureError(null)
    const plan = await planHatchModuleStructure(courseId, {
      title: nextTitle,
      description: nextDescription,
    })
    setStructureLoading(false)

    if (plan.error) {
      setStructurePreview(null)
      setStructureError(plan.error)
      return
    }

    setStructurePreview({
      blockFlow: plan.blockFlow,
      previewLines: plan.previewLines,
      rationale: plan.rationale,
      usedFallback: plan.usedFallback,
      siblingCount: plan.siblingCount,
    })
    setAddModuleStep(2)
  }

  const submitAddWithGenerate = async () => {
    const nextTitle = title.trim()
    const nextDescription = description.trim()
    if (!nextTitle || !nextDescription) return
    if (!structurePreview?.blockFlow?.length) {
      setStructureError('Preview the lesson structure before generating.')
      setAddModuleStep(1)
      return
    }

    const planned = structurePreview
    setBusy('add')
    setMessage(null)
    setDialog(null)

    setGenerateState({
      moduleId: '',
      moduleTitle: nextTitle,
      steps: advanceSteps(ADD_MODULE_GEN_STEPS, 0),
      currentStepIndex: 0,
      progressPercent: phaseProgressPercent(0, null),
      statusMessage: 'Saving this module to the course…',
      error: null,
      baselineReady: 0,
      generateStartedAt: null,
    })

    const { module, error } = await createModuleShell(nextTitle, nextDescription, {
      blockFlow: planned.blockFlow,
      rationale: planned.rationale,
    })
    if (!module || error) {
      setGenerateState(null)
      setMessage(error ?? 'Could not add the module.')
      setBusy(null)
      return
    }

    setGenerateState((prev) =>
      prev
        ? {
            ...prev,
            moduleId: module.id,
            steps: advanceSteps(ADD_MODULE_GEN_STEPS, 1),
            currentStepIndex: 1,
            progressPercent: 18,
            statusMessage: 'Writing lessons from your description…',
          }
        : null,
    )
    onChanged()
    setBusy(null)
    await runGenerationForModule(module.id, nextTitle, 0)
  }

  const submitAddManual = async () => {
    const nextTitle = title.trim()
    const nextDescription = description.trim()
    if (!nextTitle || !nextDescription) return

    setBusy('add-manual')
    setMessage(null)
    // No plan-structure call — empty shell with the default block flow for manual editing.
    const { module, error } = await addHatchModule(courseId, {
      title: nextTitle,
      description: nextDescription,
      block_flow: [...DEFAULT_MODULE_BLOCK_FLOW],
    })
    if (!module || error) {
      setMessage(error ?? 'Could not add the module.')
      setBusy(null)
      return
    }
    setDialog(null)
    setBusy(null)
    onChanged()
  }

  const retryGeneration = async () => {
    if (!generateState?.moduleId) return
    const mod = displayModules.find((m) => m.id === generateState.moduleId)
    const previousBlockIds = (mod?.content_blocks ?? []).map((b) => b.id)
    await runGenerationForModule(
      generateState.moduleId,
      generateState.moduleTitle,
      generateState.baselineReady,
      previousBlockIds.length
        ? { regenerate: true, previousBlockIds }
        : undefined,
    )
  }

  const regenerateModule = async (module: CurriculumModule) => {
    if (generateState || busy) return
    setMessage(null)
    const previousBlockIds = (module.content_blocks ?? []).map((b) => b.id)
    await runGenerationForModule(module.id, module.title, 0, {
      regenerate: true,
      previousBlockIds,
    })
  }

  const handleDragEnd = useCallback(
    async ({ active, over }: DragEndEvent) => {
      if (!canEdit || !over || active.id === over.id) return
      const from = displayModules.findIndex((module) => module.id === active.id)
      const to = displayModules.findIndex((module) => module.id === over.id)
      if (from < 0 || to < 0 || from === to) return
      const previous = displayModules
      const next = arrayMove(displayModules, from, to).map((module, index) => ({
        ...module,
        order_index: index + 1,
      }))
      setDisplayModules(next)
      setBusy('reorder')
      const ok = await reorderModules(
        courseId,
        next.map((module) => ({ id: module.id, order_index: module.order_index })),
      )
      setBusy(null)
      if (!ok) {
        setDisplayModules(previous)
        setMessage('Could not save the module order.')
        return
      }
      onChanged()
    },
    [canEdit, courseId, displayModules, onChanged, reorderModules],
  )

  const submitRename = async () => {
    if (dialog?.type !== 'rename') return
    const nextTitle = title.trim()
    if (!nextTitle) return
    setBusy(dialog.module.id)
    const ok = await updateModule(courseId, dialog.module.id, { title: nextTitle })
    setBusy(null)
    if (!ok) {
      setMessage('Could not rename the module.')
      return
    }
    setDialog(null)
    onChanged()
  }

  const submitDelete = async () => {
    if (dialog?.type !== 'delete') return
    setBusy(dialog.module.id)
    const ok = await deleteModule(courseId, dialog.module.id)
    setBusy(null)
    if (!ok) {
      setMessage('Could not delete the module.')
      return
    }
    setDialog(null)
    onChanged()
  }

  const duplicate = async (module: CurriculumModule) => {
    setBusy(module.id)
    const created = await addHatchModule(courseId, {
      title: `${module.title} copy`,
      description: module.description ?? undefined,
      block_flow: module.content_blocks
        .slice()
        .sort((a, b) => a.order_index - b.order_index)
        .map((block) => block.block_type),
    })
    if (!created.module) {
      setMessage(created.error ?? 'Could not duplicate the module.')
      setBusy(null)
      return
    }
    const blocks = [...module.content_blocks].sort((a, b) => a.order_index - b.order_index)
    for (const [index, block] of blocks.entries()) {
      const ok = await addContentBlock(created.module.id, {
        block_type: block.block_type,
        order_index: index,
        ...(block.title ? { title: block.title } : {}),
        content: block.content && typeof block.content === 'object' ? block.content : {},
      })
      if (!ok) {
        setMessage('The module was created, but some lessons could not be copied.')
        break
      }
    }
    setBusy(null)
    onChanged()
  }

  const generateEmptyModules = async () => {
    const empty = displayModules.filter((mod) =>
      moduleNeedsLessons(mod, lessonCompletenessCtx),
    )
    if (empty.length === 0) return
    setBusy('generate')
    setMessage(null)
    try {
      const snapshots = empty.map((mod) => ({
        id: mod.id,
        title: mod.title,
        previousBlockIds: mod.content_blocks.map((block) => block.id),
      }))
      for (const snap of snapshots) {
        const started = await generateHatchModuleContent(courseId, snap.id)
        if (started.error) {
          setMessage(started.error)
          return
        }
      }
      const finished = await Promise.all(
        snapshots.map((snap) =>
          waitForModuleLessons(courseId, snap.id, {
            maxAttempts: 90,
            intervalMs: 2000,
            previousBlockIds: snap.previousBlockIds,
          }),
        ),
      )
      const stalled = snapshots.find((_, index) => !finished[index])
      if (stalled) {
        setMessage(
          `Lesson generation is still running for “${stalled.title}”. Refresh this page in a minute.`,
        )
      }
    } finally {
      setBusy(null)
      onChanged()
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="curriculum-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Training
          </p>
          <h2 id="curriculum-heading" className="mt-1 text-sn-lg font-semibold text-[color:var(--t1)]">
            Modules and lessons
          </h2>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
            {displayModules.length} modules · {lessonTotal} lessons
          </p>
        </div>
        {canEdit && displayModules.some((module) => moduleNeedsLessons(module, lessonCompletenessCtx)) ? (
          <Button
            type="button"
            disabled={busy !== null}
            onClick={() => void generateEmptyModules()}
            className="h-10 gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 text-sn-sm font-semibold text-[color:var(--blue)] shadow-sm transition-colors hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)]"
          >
            {busy === 'generate' ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Wand2 className="size-4" aria-hidden />
            )}
            {busy === 'generate' ? 'Generating lessons…' : 'Generate missing lessons'}
            {busy !== 'generate' ? (
              <span className="ml-0.5 rounded-md bg-[color:var(--s1)]/80 px-1.5 py-0.5 text-sn-xs leading-none text-[color:var(--t2)]">
                {
                  displayModules.filter((module) =>
                    moduleNeedsLessons(module, lessonCompletenessCtx),
                  ).length
                }
              </span>
            ) : null}
          </Button>
        ) : null}
      </div>

      {message ? (
        <div className="flex items-center justify-between gap-3 rounded-lg bg-[color:var(--at)] px-3 py-2 text-sn-xs text-[color:var(--a)]" role="status">
          <span>{message}</span>
          <button type="button" onClick={() => setMessage(null)} className="font-semibold hover:underline">
            Dismiss
          </button>
        </div>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={(event) => void handleDragEnd(event)}>
        <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
          <ul className="space-y-2.5">
            {displayModules.map((module, index) => {
              const prog = progressById.get(module.id)
              const unlocked =
                !learnerMode ||
                (prog
                  ? isModuleUnlocked(prog, progressInOrder)
                  : index === 0 ||
                    displayModules
                      .slice(0, index)
                      .every((m) => progressById.get(m.id)?.progress_status === 'completed'))
              return (
                <SortableModuleRow
                  key={module.id}
                  courseId={courseId}
                  module={module}
                  index={index}
                  expanded={expandedModuleId === module.id}
                  disabled={!canEdit || busy !== null || generateState !== null}
                  showEditChrome={canEdit}
                  learnerMode={learnerMode}
                  learnerProgress={prog}
                  learnerUnlocked={unlocked}
                  lessonHref={lessonHref}
                  lessonCompletenessCtx={lessonCompletenessCtx}
                  onOpen={openEditor}
                  onToggle={() =>
                    setExpandedModuleId((current) => (current === module.id ? null : module.id))
                  }
                  onDuplicate={(item) => void duplicate(item)}
                  onRegenerate={(item) => void regenerateModule(item)}
                  onRename={(item) => setDialog({ type: 'rename', module: item })}
                  onDelete={(item) => setDialog({ type: 'delete', module: item })}
                />
              )
            })}
            {displayModules.length === 0 ? (
              <li className="rounded-xl bg-[color:var(--s2)] px-5 py-12 text-center text-sn-sm text-[color:var(--t2)]">
                {canEdit
                  ? 'No modules yet. Add the first module below.'
                  : 'No modules yet for this program.'}
              </li>
            ) : null}
          </ul>
        </SortableContext>
      </DndContext>

      {canEdit ? (
        <button
          type="button"
          onClick={() => setDialog({ type: 'add' })}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 text-sn-sm font-semibold text-[color:var(--blue)] outline-none transition-colors hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
        >
          <Plus className="size-4" aria-hidden />
          Add module
        </button>
      ) : null}

      {canEdit ? (
        <VisualAssetsPanel
          courseId={courseId}
          modules={displayModules.map((m) => ({ id: m.id, title: m.title }))}
          className="mt-6 border-t border-[color:var(--line2)] pt-6"
        />
      ) : null}

      <Dialog
        open={dialog?.type === 'add' || dialog?.type === 'rename'}
        onOpenChange={(open) => !open && !busy && !structureLoading && setDialog(null)}
      >
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="flex max-h-[min(90vh,calc(100%-2rem))] flex-col gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[480px]"
        >
          {dialog?.type === 'add' ? (
            <div className="relative shrink-0 border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-5 pt-6">
              <DialogHeader className="gap-1.5 space-y-0 pr-8 text-left">
                <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                  {addModuleStep === 2 ? 'Review lesson structure' : 'Add a module'}
                </DialogTitle>
                <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  {addModuleStep === 2
                    ? 'Confirm these screens before we create the module and generate lessons.'
                    : 'Name it, describe what reps should learn, then preview the lesson structure for this course.'}
                </DialogDescription>
              </DialogHeader>
            </div>
          ) : (
            <DialogHeader className="shrink-0 gap-2 px-6 pb-0 pt-6 pr-12">
              <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                Rename module
              </DialogTitle>
              <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Update the title shown in the course structure.
              </DialogDescription>
            </DialogHeader>
          )}

          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {dialog?.type === 'rename' ? (
              <HairlineField
                label="Module title"
                value={title}
                onChange={setTitle}
                placeholder="e.g. Presenting Solutions"
              />
            ) : addModuleStep === 1 ? (
              <>
                <div className="space-y-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3.5 py-3">
                  <HairlineField
                    label="Module title"
                    value={title}
                    onChange={setTitle}
                    placeholder="e.g. Presenting Solutions"
                  />
                </div>
                <div className="space-y-1.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3.5 py-3">
                  <EditorField label="Description" hint="What should this module teach reps?">
                    <textarea
                      className={cn(hairlineTextarea, 'min-h-[108px] text-sn-base')}
                      rows={4}
                      value={description}
                      onChange={(event) => {
                        setDescription(event.target.value)
                        if (structureError) setStructureError(null)
                      }}
                      placeholder="e.g. Teach reps how to handle mid funnel pricing pushback without discounting too early."
                    />
                  </EditorField>
                  <p className="pt-1 text-sn-xs tabular-nums text-[color:var(--t3)]">
                    {description.trim().length > 0
                      ? `${description.trim().length} characters`
                      : 'A clear description produces better lessons'}
                  </p>
                </div>
                {structureError ? (
                  <p className="rounded-lg bg-[color:var(--at)] px-3 py-2 text-sn-xs text-[color:var(--a)]" role="alert">
                    {structureError}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/80 px-3.5 py-3">
                <p className="text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  Lesson structure
                </p>
                {structurePreview ? (
                  <>
                    <p className="mt-1.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                      {structurePreview.rationale}
                    </p>
                    <ol className="mt-2 list-decimal space-y-1 pl-4 text-sn-sm text-[color:var(--t1)]">
                      {structurePreview.previewLines.map((line, index) => (
                        <li key={`${line}-${index}`}>{line}</li>
                      ))}
                    </ol>
                    {structurePreview.siblingCount > 0 ? (
                      <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
                        Grounded in {structurePreview.siblingCount} existing module
                        {structurePreview.siblingCount === 1 ? '' : 's'} on this course.
                      </p>
                    ) : (
                      <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
                        This is the first module. Later modules will be able to test against it.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="mt-2 text-sn-sm text-[color:var(--t2)]">
                    No structure preview yet. Go back and preview again.
                  </p>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="!m-0 !flex-col !items-stretch !gap-2 !rounded-none !border-t !border-[color:var(--line)] !bg-[color:var(--s2)]/40 !p-4 sm:!flex-col">
            {dialog?.type === 'rename' ? (
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
                  onClick={() => setDialog(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!title.trim() || busy !== null}
                  onClick={() => void submitRename()}
                  className="h-10 rounded-xl bg-[color:var(--blue)] px-5 font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
                >
                  {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                  Save name
                </Button>
              </div>
            ) : addModuleStep === 1 ? (
              <>
                <Button
                  type="button"
                  disabled={!title.trim() || !description.trim() || structureLoading || busy !== null}
                  onClick={() => void previewAddModuleStructure()}
                  className="h-11 w-full rounded-xl bg-[color:var(--blue)] px-5 text-sn-base font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
                >
                  {structureLoading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
                  {structureLoading ? 'Planning structure…' : 'Preview structure'}
                </Button>
                <Button
                  type="button"
                  disabled={!title.trim() || !description.trim() || structureLoading || busy !== null}
                  onClick={() => void submitAddManual()}
                  className="h-10 w-full rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-sn-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)]"
                >
                  {busy === 'add-manual' ? <Loader2 className="size-4 animate-spin" /> : null}
                  Skip. I&apos;ll build this myself
                </Button>
                <button
                  type="button"
                  className="mx-auto pt-0.5 text-sn-xs font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)] disabled:opacity-50"
                  onClick={() => setDialog(null)}
                  disabled={busy !== null || structureLoading}
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  disabled={!structurePreview?.blockFlow?.length || busy !== null}
                  onClick={() => void submitAddWithGenerate()}
                  className="h-11 w-full rounded-xl bg-[color:var(--blue)] px-5 text-sn-base font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
                >
                  {busy === 'add' ? <Loader2 className="size-4 animate-spin" /> : null}
                  Looks good — generate lessons
                </Button>
                <Button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => {
                    setAddModuleStep(1)
                    setStructureError(null)
                  }}
                  className="h-10 w-full rounded-xl border border-[color:var(--bb)] bg-[color:var(--bt)] text-sn-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--blue)] hover:text-[color:var(--color-primary-text)]"
                >
                  Edit description
                </Button>
                <button
                  type="button"
                  className="mx-auto pt-0.5 text-sn-xs font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)] disabled:opacity-50"
                  onClick={() => setDialog(null)}
                  disabled={busy !== null}
                >
                  Cancel
                </button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={generateState !== null}
        onOpenChange={(open) => {
          if (!open && generateState?.error) setGenerateState(null)
        }}
      >
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[440px]"
          showCloseButton={Boolean(generateState?.error)}
          onPointerDownOutside={(event) => {
            if (!generateState?.error) event.preventDefault()
          }}
          onEscapeKeyDown={(event) => {
            if (!generateState?.error) event.preventDefault()
          }}
        >
          {generateState ? (
            <AddModuleProgressPanel
              state={generateState}
              onClose={() => {
                setGenerateState(null)
                onChanged()
              }}
              onRetry={() => void retryGeneration()}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={dialog?.type === 'delete'} onOpenChange={(open) => !open && busy === null && setDialog(null)}>
        <DialogContent
          overlayClassName="bg-black/55 backdrop-blur-md"
          className="gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[420px]"
        >
          <div className="border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-5 pt-6">
            <div className="flex items-start gap-3 pr-8">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--at)] text-[color:var(--a)] ring-1 ring-[color:var(--ab)]">
                <Trash2 className="size-5" aria-hidden />
              </span>
              <DialogHeader className="gap-1.5 space-y-0 text-left">
                <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                  Delete this module?
                </DialogTitle>
                <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  This can&apos;t be undone. Lessons and practice screens inside the module will be removed too.
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>

          <div className="px-6 py-5">
            <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-4 py-3.5">
              <p className="text-sn-xs font-medium uppercase tracking-[0.07em] text-[color:var(--t3)]">
                Module
              </p>
              <p className="mt-1.5 text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
                {dialog?.type === 'delete' ? dialog.module.title : ''}
              </p>
              {dialog?.type === 'delete' && dialog.module.content_blocks.length > 0 ? (
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">
                  {dialog.module.content_blocks.length} lesson
                  {dialog.module.content_blocks.length === 1 ? '' : 's'} will be deleted
                </p>
              ) : null}
            </div>
          </div>

          <DialogFooter className="!m-0 !gap-2 !rounded-none !border-t !border-[color:var(--line)] !bg-[color:var(--s2)]/40 !p-4 sm:!flex-row sm:!justify-end">
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
              disabled={busy !== null}
              onClick={() => setDialog(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy !== null}
              onClick={() => void submitDelete()}
              className="h-10 gap-2 rounded-xl px-5 font-semibold"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" aria-hidden />}
              Delete module
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function AddModuleProgressPanel({
  state,
  onClose,
  onRetry,
}: {
  state: AddModuleGenerateState
  onClose: () => void
  onRetry: () => void
}) {
  const percent = Math.max(0, Math.min(100, state.progressPercent))
  const hasError = Boolean(state.error)

  return (
    <div className="relative" role="status" aria-live="polite" aria-busy={!hasError && percent < 100}>
      <div className="relative space-y-5 px-6 pb-5 pt-6">
        <div className="pr-6">
          <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
            {hasError ? 'Generation paused' : `Building “${state.moduleTitle}”`}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {hasError
              ? 'Your draft module is saved. You can retry without re-entering the title or description.'
              : 'Generating your module. This usually takes 30 to 90 seconds.'}
          </DialogDescription>
        </div>

        <div className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 p-4">
          <div className="mb-3 flex items-end justify-between gap-3">
            <p className="text-sn-xs font-medium text-[color:var(--t2)]">{state.statusMessage}</p>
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
          <p className="mt-2.5 text-sn-xs leading-snug text-[color:var(--t3)]">
            Keep this tab open. You will stay on this course when generation finishes.
          </p>
        </div>

        <ul className="space-y-2">
          {state.steps.map((step, index) => {
            const isActive = step.status === 'in_progress'
            const isDone = step.status === 'completed'
            return (
              <li
                key={`add-mod-step-${index}`}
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
                    isDone && 'text-[color:var(--t1)]',
                    isActive && 'text-[color:var(--t1)]',
                    step.status === 'pending' && 'text-[color:var(--t3)]',
                  )}
                >
                  {step.label}
                </span>
              </li>
            )
          })}
        </ul>
      </div>

      {hasError ? (
        <div className="space-y-3 border-t border-[color:var(--line)] bg-[color:var(--s2)]/35 px-6 py-4">
          <p className="text-sn-sm leading-relaxed text-[color:var(--a)]">{state.error}</p>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
              onClick={onClose}
            >
              Close
            </Button>
            <Button
              type="button"
              disabled={!state.moduleId}
              onClick={onRetry}
              className="h-10 rounded-xl bg-[color:var(--blue)] px-5 font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
            >
              Retry generation
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function SortableModuleRow({
  courseId,
  module,
  index,
  expanded,
  disabled,
  showEditChrome = true,
  learnerMode = false,
  learnerProgress,
  learnerUnlocked = true,
  lessonHref,
  lessonCompletenessCtx,
  onOpen,
  onToggle,
  onDuplicate,
  onRegenerate,
  onRename,
  onDelete,
}: {
  courseId: string
  module: CurriculumModule
  index: number
  expanded: boolean
  disabled: boolean
  showEditChrome?: boolean
  learnerMode?: boolean
  learnerProgress?: ModuleSummary
  learnerUnlocked?: boolean
  lessonHref?: (moduleId: string, lessonId: string) => string
  lessonCompletenessCtx?: ModuleLessonCompletenessContext
  onOpen: (moduleId: string) => void
  onToggle: () => void
  onDuplicate: (module: CurriculumModule) => void
  onRegenerate: (module: CurriculumModule) => void
  onRename: (module: CurriculumModule) => void
  onDelete: (module: CurriculumModule) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: module.id, disabled })
  const lessons = useMemo(
    () => buildExpandedVisibleLessons(module.content_blocks),
    [module.content_blocks],
  )
  const needsLessons = moduleNeedsLessons(module, lessonCompletenessCtx)
  const lessonsNeedingContent = needsLessons
    ? countLessonsNeedingContentInModule(module)
    : 0
  const empty = lessons.length === 0
  const adminStatus = moduleStatus(module, needsLessons, lessonCompletenessCtx)
  const learnerStatus = learnerModuleStatus(learnerProgress, learnerUnlocked)
  const status = learnerMode ? learnerStatus : adminStatus
  const moduleLocked = learnerMode && learnerStatus.locked
  const startLabel = learnerStartLabel(learnerProgress)

  return (
    <li
      id={`module-${module.id}`}
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'group overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] transition-[background-color,box-shadow,border-color] duration-200',
        expanded
          ? 'shadow-[0_8px_24px_rgba(0,0,0,0.22)] ring-1 ring-[color:var(--blue)]/25'
          : !moduleLocked && 'hover:border-[color:rgba(255,255,255,0.12)]',
        moduleLocked && 'opacity-[0.72]',
        isOver && !isDragging && 'border-[color:var(--blue)]',
        isDragging && 'z-20 opacity-70 shadow-[var(--shadow-card)]',
      )}
    >
      <div
        className={cn(
          'flex min-h-16 items-center gap-2 px-3 py-3.5 sm:px-4',
          expanded ? 'bg-[color:var(--bt)]/12' : 'bg-transparent',
        )}
      >
        {showEditChrome ? (
          <button
            type="button"
            disabled={disabled}
            className="inline-flex size-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-[color:var(--t3)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={`Reorder module ${index + 1}: ${module.title}`}
            {...listeners}
            {...attributes}
          >
            <GripVertical className="size-4" aria-hidden />
          </button>
        ) : null}

        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={`module-lessons-${module.id}`}
          aria-label={`${expanded ? 'Collapse' : 'Expand'} lessons for ${module.title}`}
          className={cn(
            'inline-flex size-8 shrink-0 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
            expanded
              ? 'bg-[color:var(--blue)] text-white'
              : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
          )}
        >
          {expanded ? (
            <ChevronDown className="size-4" aria-hidden />
          ) : (
            <ChevronRight className="size-4" aria-hidden />
          )}
        </button>

        <button
          type="button"
          disabled={moduleLocked}
          onClick={() => {
            if (moduleLocked) return
            onOpen(module.id)
          }}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
            moduleLocked && 'cursor-not-allowed',
          )}
        >
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-md text-sn-xs font-bold tabular-nums',
              moduleLocked
                ? 'bg-[color:var(--s4)] text-[color:var(--t3)]'
                : expanded
                  ? 'bg-[color:var(--blue)]/20 text-[color:var(--blue)]'
                  : 'bg-[color:var(--s4)] text-[color:var(--t2)]',
            )}
          >
            {moduleLocked ? <Lock className="size-3.5" aria-hidden /> : index + 1}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
              {formatLibraryCourseTitle(module.title)}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sn-xs text-[color:var(--t2)]">
              <span>{empty ? 'No lessons' : `${lessons.length} lessons`}</span>
              {!learnerMode ? (
                <>
                  <span className="text-[color:var(--t3)]" aria-hidden>
                    ·
                  </span>
                  {needsLessons ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[color:var(--at)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--a)]">
                      Needs lessons
                      {lessonsNeedingContent > 0 ? (
                        <span className="font-bold tabular-nums">· {lessonsNeedingContent}</span>
                      ) : null}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">
                      <span className={cn('size-1.5 rounded-full', status.dotClassName)} aria-hidden />
                      {status.label}
                    </span>
                  )}
                </>
              ) : null}
            </span>
          </span>
        </button>

        {learnerMode ? (
          moduleLocked ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 px-2 text-sn-xs font-medium text-[color:var(--t3)]">
              <Lock className="size-3.5" aria-hidden />
              Locked
            </span>
          ) : (
            <button
              type="button"
              onClick={() => onOpen(module.id)}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 text-sn-xs font-semibold text-white transition-opacity hover:opacity-90"
            >
              <Play className="size-3.5" aria-hidden />
              {startLabel}
            </button>
          )
        ) : null}

        {showEditChrome ? (
          <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
            <button
              type="button"
              onClick={() => onRename(module)}
              disabled={disabled}
              className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] disabled:pointer-events-none disabled:opacity-40"
              aria-label={`Rename ${module.title}`}
              title="Rename module"
            >
              <Pencil className="size-3.5" aria-hidden />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={disabled}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t2)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] disabled:opacity-40"
                  aria-label={`Actions for ${module.title}`}
                >
                  <MoreHorizontal className="size-4" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)]">
                <DropdownMenuItem onSelect={() => onRegenerate(module)}>
                  <Wand2 className="size-3.5" /> Regenerate module
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onDuplicate(module)}>
                  <Copy className="size-3.5" /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onRename(module)}>
                  <Pencil className="size-3.5" /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(module)}>
                  <Trash2 className="size-3.5" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </div>

      {expanded ? (
        <div
          id={`module-lessons-${module.id}`}
          className="border-t border-[color:var(--line2)] bg-[color:var(--s3)] px-3 pb-3 pt-2 sm:px-4"
        >
          {moduleLocked ? (
            <p className="rounded-lg bg-[color:var(--s2)] px-4 py-4 text-sn-sm text-[color:var(--t2)]">
              Complete the previous module to unlock these lessons.
            </p>
          ) : lessons.length > 0 ? (
            <>
              <p className="mb-2 px-1 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--t2)]">
                Lessons
              </p>
              <ul className="space-y-0.5">
                {lessons.map((lesson, lessonIndex) => {
                  const typeMeta = lessonTypeMeta(lesson.block_type)
                  const hint = lessonOutlineHint(lesson, lessonIndex)
                  const href = lessonHref
                    ? lessonHref(module.id, lesson.id)
                    : libraryLessonDetailHref(courseId, module.id, lesson.id)
                  const sourceBlock =
                    module.content_blocks.find((b) => b.id === lesson.parentBlockId) ??
                    module.content_blocks.find((b) => b.id === lesson.id)
                  const lessonNeedsContent =
                    !learnerMode &&
                    (!sourceBlock ||
                      curriculumBlockNeedsLessonGeneration({
                        ...sourceBlock,
                        content: lesson.content ?? sourceBlock.content,
                        title: lesson.title ?? sourceBlock.title,
                        block_type: lesson.block_type,
                        id: lesson.id,
                      }))
                  const lessonAccess: LessonAccess = learnerMode
                    ? getLearnerOutlineLessonAccess({
                        lessonId: lesson.id,
                        lessonIndex,
                        lessons,
                        completedBlockIds: getCompletedBlocks(courseId, module.id),
                        currentBlockId: getModuleFlowBlockId(module.id),
                        apiBlocksCompleted: learnerProgress?.blocks_completed ?? 0,
                        moduleProgressStatus: learnerProgress?.progress_status,
                        moduleUnlocked: !moduleLocked,
                      })
                    : 'current'
                  const lessonLocked = learnerMode && lessonAccess === 'locked'
                  const rowClass =
                    'group/lesson -mx-1 flex items-center gap-3 px-1 py-2.5 transition-colors duration-150 sm:gap-4 sm:py-3'
                  const inner = (
                    <>
                      <span
                        className={cn(
                          'flex w-6 shrink-0 items-center justify-center text-sn-xs font-medium tabular-nums',
                          lessonLocked
                            ? 'text-[color:var(--t3)]'
                            : lessonAccess === 'completed'
                              ? 'text-[color:var(--g)]'
                              : 'text-[color:var(--t2)] group-hover/lesson:text-[color:var(--t1)]',
                        )}
                      >
                        {lessonLocked ? (
                          <Lock className="size-3.5" aria-hidden />
                        ) : lessonAccess === 'completed' ? (
                          <CheckCircle2 className="size-3.5" aria-hidden />
                        ) : (
                          lessonIndex + 1
                        )}
                      </span>
                      <div className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                        <div className="min-w-0">
                          <p
                            className={cn(
                              'text-sn-sm font-medium leading-snug',
                              lessonLocked ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
                            )}
                          >
                            {lessonOutlineTitle(lesson, lessonIndex)}
                          </p>
                          {hint && !lessonLocked ? (
                            <p className="mt-0.5 line-clamp-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                              {hint}
                            </p>
                          ) : lessonLocked ? (
                            <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
                              Complete the previous lesson to unlock
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                          {learnerMode && lessonAccess === 'current' ? (
                            <span className="rounded-md bg-[color:var(--bt)] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                              Current
                            </span>
                          ) : null}
                          {lessonNeedsContent ? (
                            <span className="rounded-md bg-[color:var(--at)] px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--a)]">
                              Needs content
                            </span>
                          ) : null}
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide',
                              lessonLocked
                                ? 'bg-[color:var(--s4)] text-[color:var(--t3)]'
                                : typeMeta.className,
                            )}
                          >
                            {typeMeta.label}
                          </span>
                          <span className="w-9 text-right text-sn-xs tabular-nums text-[color:var(--t2)]">
                            {blockMinutes(lesson.block_type)}m
                          </span>
                        </div>
                      </div>
                      {lessonLocked ? (
                        <Lock className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
                      ) : (
                        <ChevronRight
                          className="size-4 shrink-0 text-[color:var(--t2)] transition-transform duration-150 group-hover/lesson:translate-x-0.5 group-hover/lesson:text-[color:var(--blue)]"
                          aria-hidden
                        />
                      )}
                    </>
                  )
                  return (
                    <li key={lesson.id}>
                      {lessonLocked ? (
                        <div
                          className={cn(rowClass, 'cursor-not-allowed opacity-70')}
                          aria-disabled="true"
                        >
                          {inner}
                        </div>
                      ) : (
                        <Link
                          href={href}
                          className={cn(
                            rowClass,
                            'hover:bg-[color:var(--s2)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s3)]',
                          )}
                        >
                          {inner}
                        </Link>
                      )}
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p className="rounded-lg bg-[color:var(--s2)] px-4 py-4 text-sn-sm text-[color:var(--t1)]">
              No lessons in this module yet.
            </p>
          )}
        </div>
      ) : null}
    </li>
  )
}
