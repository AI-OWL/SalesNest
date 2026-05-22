'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import { CornerDownLeft, GripVertical, Plus } from 'lucide-react'
import { useHatchCourseStore, type Course, type Module } from '@/store/hatchCourseStore'
import { cn } from '@/lib/utils'

function moduleStatusStyle(status: string): string {
  const s = status.toLowerCase()
  if (s === 'ready' || s === 'published') return 'bg-[color:var(--gt)] text-[color:var(--g)]'
  if (s === 'draft') return 'bg-[color:var(--at)] text-[color:var(--a)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
}

function moduleStatusDot(status: string): string {
  const s = status.toLowerCase()
  if (s === 'ready' || s === 'published') return 'bg-[color:var(--g)]'
  if (s === 'draft') return 'bg-[color:var(--a)]'
  return 'bg-[color:var(--t3)]'
}

type CourseStructurePanelProps = {
  course: Course
  onModuleSelect: (moduleId: string) => void
  onStructureChange: () => void
}

export function CourseStructurePanel({
  course,
  onModuleSelect,
  onStructureChange,
}: CourseStructurePanelProps) {
  const { addModule, reorderModules, saving } = useHatchCourseStore()
  const [creating, setCreating] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const sortedModules = useMemo(
    () => [...course.modules].sort((a, b) => a.order_index - b.order_index),
    [course.modules],
  )

  const startCreate = () => {
    setCreating(true)
    setNewTitle('')
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const cancelCreate = () => {
    setCreating(false)
    setNewTitle('')
  }

  const submitCreate = async () => {
    const title = newTitle.trim()
    if (!title) {
      cancelCreate()
      return
    }
    const ok = await addModule(course.id, {
      title,
      order_index: sortedModules.length + 1,
    })
    if (ok) {
      onStructureChange()
      cancelCreate()
    }
  }

  const handleDrop = useCallback(
    async (targetId: string) => {
      if (!dragId || dragId === targetId) {
        setDragId(null)
        setOverId(null)
        return
      }
      const list = [...sortedModules]
      const fromIdx = list.findIndex((m) => m.id === dragId)
      const toIdx = list.findIndex((m) => m.id === targetId)
      if (fromIdx < 0 || toIdx < 0) return
      const next = [...list]
      const [moved] = next.splice(fromIdx, 1)
      next.splice(toIdx, 0, moved)
      const items = next.map((m, i) => ({ id: m.id, order_index: i + 1 }))
      setDragId(null)
      setOverId(null)
      await reorderModules(course.id, items)
      onStructureChange()
    },
    [dragId, sortedModules, course.id, reorderModules, onStructureChange],
  )

  return (
    <div className="flex flex-col gap-4 rounded-xl bg-[color:var(--s2)] p-6 shadow-[0_2px_12px_rgba(0,0,0,0.22)]">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
          Current structure
        </p>
        <h2 className="mt-0.5 text-[15px] font-semibold text-[color:var(--t1)]">{course.title}</h2>
        {course.description ? (
          <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">{course.description}</p>
        ) : null}
      </div>

      <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t3)]">
        {sortedModules.length} {sortedModules.length === 1 ? 'module' : 'modules'}
        <span className="ml-2 font-normal normal-case tracking-normal text-[color:var(--t3)]">
          · Drag to reorder
        </span>
      </p>

      <div className="space-y-1.5">
        {sortedModules.map((m, index) => (
          <ModuleRow
            key={m.id}
            module={m}
            index={index}
            isDragging={dragId === m.id}
            isOver={overId === m.id && dragId !== m.id}
            onSelect={() => onModuleSelect(m.id)}
            onDragStart={() => setDragId(m.id)}
            onDragEnd={() => {
              setDragId(null)
              setOverId(null)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setOverId(m.id)
            }}
            onDragLeave={() => setOverId((id) => (id === m.id ? null : id))}
            onDrop={() => void handleDrop(m.id)}
          />
        ))}

        {sortedModules.length === 0 && !creating ? (
          <p className="py-6 text-center text-[13px] text-[color:var(--t2)]">No modules yet.</p>
        ) : null}
      </div>

      {creating ? (
        <div className="rounded-lg bg-[color:var(--bg)] px-3 py-3 ring-2 ring-[color:var(--blue)]">
          <input
            ref={inputRef}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submitCreate()
              if (e.key === 'Escape') cancelCreate()
            }}
            placeholder="What needs to be done?"
            disabled={saving}
            className="w-full border-0 bg-transparent text-[15px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
          />
          <div className="mt-3 flex items-center justify-between">
            <p className="text-[11px] text-[color:var(--t3)]">Enter to create module · Esc to cancel</p>
            <button
              type="button"
              disabled={!newTitle.trim() || saving}
              className="inline-flex size-8 items-center justify-center rounded-md bg-[color:var(--s3)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--blue)] hover:text-white disabled:opacity-40"
              onClick={() => void submitCreate()}
              aria-label="Create module"
            >
              <CornerDownLeft className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2.5 text-[14px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          onClick={startCreate}
        >
          <Plus className="size-4 text-[color:var(--blue)]" aria-hidden="true" />
          Create
        </button>
      )}
    </div>
  )
}

function ModuleRow({
  module: m,
  index,
  isDragging,
  isOver,
  onSelect,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  module: Module
  index: number
  isDragging: boolean
  isOver: boolean
  onSelect: () => void
  onDragStart: () => void
  onDragEnd: () => void
  onDragOver: (e: React.DragEvent) => void
  onDragLeave: () => void
  onDrop: () => void
}) {
  return (
    <div
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e) => {
        e.preventDefault()
        onDrop()
      }}
      className={cn(
        'flex items-center gap-2 rounded-lg bg-[color:var(--s3)]/80 transition-all duration-150',
        isDragging && 'opacity-50',
        isOver && 'ring-2 ring-[color:var(--blue)]/50',
      )}
    >
      <div
        draggable
        onDragStart={(e) => {
          onDragStart()
          e.dataTransfer.effectAllowed = 'move'
          e.dataTransfer.setData('text/plain', m.id)
        }}
        onDragEnd={onDragEnd}
        className="flex cursor-grab touch-none items-center px-2 py-3 text-[color:var(--t3)] active:cursor-grabbing"
        aria-label={`Drag to reorder ${m.title}`}
        role="button"
        tabIndex={0}
      >
        <GripVertical className="size-4" aria-hidden="true" />
      </div>

      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-3 text-left transition-colors hover:bg-[color:var(--s3)]"
        onClick={onSelect}
      >
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:var(--bt)] text-[12px] font-bold text-[color:var(--blue)]">
          {index + 1}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[color:var(--t1)]">
          {m.title}
        </span>
        <span className="shrink-0 text-[11px] tabular-nums text-[color:var(--t3)]">
          {m.content_blocks.length}b
        </span>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase',
            moduleStatusStyle(m.status),
          )}
        >
          <span className={cn('size-1.5 rounded-full', moduleStatusDot(m.status))} aria-hidden="true" />
          {m.status}
        </span>
      </button>
    </div>
  )
}
