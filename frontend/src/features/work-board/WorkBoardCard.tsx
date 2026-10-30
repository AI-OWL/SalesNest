'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  BookOpen,
  MessageSquareWarning,
  Swords,
  ClipboardCheck,
  AlertTriangle,
  CalendarDays,
  Flag,
} from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import type { WorkBoardItem, WorkBoardKind, WorkBoardPriority } from './api'

const KIND_META: Record<WorkBoardKind, { label: string; icon: typeof BookOpen }> = {
  manual: { label: 'Task', icon: ClipboardCheck },
  course_assignment: { label: 'Course', icon: BookOpen },
  scenario_assignment: { label: 'Scenario', icon: Swords },
  course_unassigned: { label: 'Unassigned course', icon: MessageSquareWarning },
  scenario_unassigned: { label: 'Unassigned scenario', icon: MessageSquareWarning },
}

const PRIORITY_META: Record<WorkBoardPriority, { label: string } | null> = {
  high: { label: 'High' },
  normal: null,
  low: { label: 'Low' },
}

function initials(name?: string | null): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/)
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
}

function isOverdue(item: WorkBoardItem): boolean {
  if (!item.due_date || item.status === 'done') return false
  return new Date(item.due_date) < new Date(new Date().toDateString())
}

function AssigneeStack({
  assignees,
  onPersonClick,
}: {
  assignees: WorkBoardItem['assignees']
  onPersonClick?: (personId: string) => void
}) {
  if (assignees.length === 0) {
    return (
      <div className="flex items-center gap-1.5">
        <Avatar className="size-6">
          <AvatarFallback className="text-[10px] text-muted-foreground">—</AvatarFallback>
        </Avatar>
        <span className="text-sn-xs text-muted-foreground">No owner</span>
      </div>
    )
  }

  const shown = assignees.slice(0, 3)
  const rest = assignees.length - shown.length

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onPersonClick?.(shown[0].id)
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      className="flex items-center gap-1.5 rounded-full py-0.5 pr-1.5 transition-colors hover:bg-muted"
      title={assignees.map((a) => a.full_name || a.email || 'Teammate').join(', ')}
    >
      <div className="flex items-center">
        {shown.map((a, i) => (
          <Avatar key={a.id} className={cn('size-6 ring-2 ring-card', i > 0 && '-ml-2')}>
            <AvatarFallback className="bg-muted text-[10px] font-medium text-muted-foreground">
              {initials(a.full_name)}
            </AvatarFallback>
          </Avatar>
        ))}
        {rest > 0 && (
          <span className="-ml-2 grid size-6 place-items-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-card">
            +{rest}
          </span>
        )}
      </div>
      <span className="text-sn-xs font-medium text-foreground hover:underline">
        {assignees.length === 1
          ? shown[0].full_name || 'Teammate'
          : `${assignees.length} assigned`}
      </span>
    </button>
  )
}

function CardBody({
  item,
  onPersonClick,
}: {
  item: WorkBoardItem
  onPersonClick?: (personId: string) => void
}) {
  const meta = KIND_META[item.kind]
  const Icon = meta.icon
  const priority = PRIORITY_META[item.priority]
  const overdue = isOverdue(item)

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <Icon className="size-3.5" />
          {meta.label}
        </span>
        {priority && (
          <span className="inline-flex h-[20px] items-center gap-1 rounded-[7px] bg-muted px-1.5 text-[10.5px] font-medium leading-none text-muted-foreground">
            <Flag className="size-2.5" strokeWidth={2.5} />
            {priority.label}
          </span>
        )}
      </div>
      <p className="text-sn-sm font-semibold leading-snug text-foreground">{item.title}</p>
      {item.description && (
        <p className="line-clamp-2 text-sn-xs text-muted-foreground">{item.description}</p>
      )}
      <div className="flex items-center justify-between gap-2 pt-1">
        <AssigneeStack assignees={item.assignees} onPersonClick={onPersonClick} />
        {item.due_date && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[11px] font-medium tabular-nums',
              overdue ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {overdue ? <AlertTriangle className="size-3" /> : <CalendarDays className="size-3" />}
            {new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
      {item.action_url && (
        <Link
          href={item.action_url}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="text-sn-xs font-medium text-primary hover:underline"
        >
          {item.action_label || 'Open'} →
        </Link>
      )}
    </>
  )
}

export function WorkBoardCard({
  item,
  onPersonClick,
  onOpenDetail,
}: {
  item: WorkBoardItem
  onPersonClick?: (personId: string) => void
  onOpenDetail?: (item: WorkBoardItem) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    data: { status: item.status },
  })
  const pointerDownPos = useRef<{ x: number; y: number } | null>(null)

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      onPointerDownCapture={(e) => {
        pointerDownPos.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerUp={(e) => {
        const start = pointerDownPos.current
        pointerDownPos.current = null
        if (!start || !onOpenDetail) return
        const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y)
        if (moved < 5) onOpenDetail(item)
      }}
      data-dragging={isDragging || undefined}
      className={cn(
        'flex touch-none cursor-grab flex-col gap-2 rounded-[12px] border border-black/[0.06] bg-card p-3 dark:border-white/[0.08]',
        'shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-[border-color,box-shadow,transform,opacity] duration-200 ease-out active:cursor-grabbing',
        'hover:-translate-y-0.5 hover:shadow-[0_6px_16px_-4px_rgb(0_0_0/0.12)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25 dark:focus-visible:ring-white/30',
        isDragging && 'border-dashed border-neutral-400/50 bg-muted/40 opacity-50 shadow-none hover:translate-y-0',
      )}
    >
      <CardBody item={item} onPersonClick={onPersonClick} />
    </div>
  )
}

/** Non-interactive visual twin rendered inside the floating DragOverlay. */
export function WorkBoardCardOverlay({ item, width }: { item: WorkBoardItem; width?: number }) {
  return (
    <div
      style={width ? { width } : undefined}
      className={cn(
        'flex cursor-grabbing flex-col gap-2 rounded-[12px] border border-black/[0.06] bg-card p-3 dark:border-white/[0.08]',
        'rotate-[1.5deg] scale-[1.03] shadow-[0_16px_32px_-12px_rgb(0_0_0/0.28)]',
      )}
    >
      <CardBody item={item} />
    </div>
  )
}
