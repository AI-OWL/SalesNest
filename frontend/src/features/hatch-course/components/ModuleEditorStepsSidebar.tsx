'use client'

import { useCallback, useMemo } from 'react'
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
import { ArrowLeft, BookOpen, ClipboardCheck, GripVertical, Phone, Sparkles, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { StepTypePill } from './StepTypePill'
import { stepDisplayTitle } from './moduleEditorStepTypes'
import { editorOverlaySurfaceClass } from './adminEditorStyles'
import { AddLessonPopover } from './AddLessonPopover'

type StepRow = {
  id: string
  block_type: string
  content: unknown
}

type ModuleEditorStepsSidebarProps = {
  steps: StepRow[]
  activeStepId: string | null
  onSelect: (stepId: string) => void
  onReorder: (orderedIds: string[]) => void
  addPopoverOpen: boolean
  onAddPopoverOpenChange: (open: boolean) => void
  onAdd: (blockType: string) => void
  onClose: () => void
  moduleTitle: string
  disabled?: boolean
  className?: string
}

export function ModuleEditorStepsSidebar({
  steps,
  activeStepId,
  onSelect,
  onReorder,
  addPopoverOpen,
  onAddPopoverOpenChange,
  onAdd,
  onClose,
  moduleTitle,
  disabled = false,
  className,
}: ModuleEditorStepsSidebarProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const sortableIds = useMemo(() => steps.map((step) => step.id), [steps])

  const handleDragEnd = useCallback(
    ({ active, over }: DragEndEvent) => {
      if (!over || active.id === over.id) return
      const from = steps.findIndex((step) => step.id === active.id)
      const to = steps.findIndex((step) => step.id === over.id)
      if (from < 0 || to < 0 || from === to) return
      onReorder(arrayMove(steps, from, to).map((step) => step.id))
    },
    [onReorder, steps],
  )

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 w-[min(420px,calc(100vw-24px))] flex-col',
        editorOverlaySurfaceClass,
        className,
      )}
      aria-label="Lessons"
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 bg-[color:var(--s2)] px-4">
        <div className="flex min-w-0 items-center gap-2">
          {addPopoverOpen ? (
            <button
              type="button"
              onClick={() => onAddPopoverOpenChange(false)}
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] outline-none transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
              aria-label="Back to lessons"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
          ) : null}
          <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[color:var(--t1)]">
            {addPopoverOpen ? 'Add lesson' : 'Lessons'}
          </p>
          <p className="truncate text-[11px] text-[color:var(--t3)]">
            {addPopoverOpen
              ? 'Choose a lesson type'
              : `${moduleTitle} · ${steps.length} ${steps.length === 1 ? 'lesson' : 'lessons'}`}
          </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] outline-none transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
          aria-label="Close module structure"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-[color:var(--s3)] p-3">
        <AddLessonPopover
          open={addPopoverOpen}
          disabled={disabled}
          triggerClassName="w-full"
          onOpenChange={onAddPopoverOpenChange}
          onAdd={onAdd}
        />

        {!addPopoverOpen ? (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
              <nav
                className="sn-v3-scrollbar mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain"
                aria-label="Lesson outline"
              >
                <ul className="space-y-1">
                  {steps.map((step, index) => (
                    <SortableStepRow
                      key={step.id}
                      step={step}
                      index={index}
                      active={activeStepId === step.id}
                      disabled={disabled}
                      onSelect={onSelect}
                    />
                  ))}
                  {steps.length === 0 ? (
                    <li className="px-3 py-8 text-center text-[13px] text-[color:var(--t2)]">
                      No lessons yet
                    </li>
                  ) : null}
                </ul>
              </nav>
            </SortableContext>
          </DndContext>
        ) : null}
      </div>

    </aside>
  )
}

function SortableStepRow({
  step,
  index,
  active,
  disabled,
  onSelect,
}: {
  step: StepRow
  index: number
  active: boolean
  disabled: boolean
  onSelect: (stepId: string) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: step.id, disabled })
  const title = stepDisplayTitle(step.content, step.block_type)

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'group relative flex items-center rounded-lg transition-colors',
        active
          ? 'bg-[color:var(--bt)]'
          : 'hover:bg-[color:var(--s4)]',
        isOver && !isDragging && 'ring-1 ring-inset ring-[color:var(--blue)]',
        isDragging && 'z-20 opacity-70 shadow-[var(--shadow-card)]',
      )}
    >
      <button
        type="button"
        className="ml-1 inline-flex size-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-md text-[color:var(--t3)] outline-none hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40"
        disabled={disabled}
        aria-label={`Reorder lesson ${index + 1}: ${title}`}
        {...listeners}
        {...attributes}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => onSelect(step.id)}
        className="flex min-w-0 flex-1 items-center gap-2 px-1 py-2.5 pr-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]"
        aria-current={active ? 'true' : undefined}
      >
        <span className="w-5 shrink-0 text-[11px] tabular-nums text-[color:var(--t3)]">
          {index + 1}
        </span>
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s2)] text-[color:var(--blue)]">
          <LessonTypeIcon blockType={step.block_type} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-[color:var(--t1)]">
            {title}
          </span>
          <StepTypePill blockType={step.block_type} className="mt-1" />
        </span>
      </button>
    </li>
  )
}

function LessonTypeIcon({ blockType }: { blockType: string }) {
  const type = blockType.toLowerCase()
  if (type.includes('quiz') || type.includes('assessment')) {
    return <ClipboardCheck className="size-3.5" aria-hidden />
  }
  if (type.startsWith('activity_')) return <Sparkles className="size-3.5" aria-hidden />
  if (type.includes('call') || type.startsWith('arena_')) {
    return <Phone className="size-3.5" aria-hidden />
  }
  return <BookOpen className="size-3.5" aria-hidden />
}
