'use client'

import Link from 'next/link'
import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { BookOpen, MessageSquareWarning, Swords, ClipboardCheck, AlertTriangle } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { WorkBoardItem, WorkBoardKind } from './api'

const KIND_META: Record<WorkBoardKind, { label: string; icon: typeof BookOpen }> = {
  manual: { label: 'Task', icon: ClipboardCheck },
  course_assignment: { label: 'Course', icon: BookOpen },
  scenario_assignment: { label: 'Scenario', icon: Swords },
  course_unassigned: { label: 'Unassigned course', icon: MessageSquareWarning },
  scenario_unassigned: { label: 'Unassigned scenario', icon: MessageSquareWarning },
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

export function WorkBoardCard({
  item,
  onPersonClick,
}: {
  item: WorkBoardItem
  onPersonClick?: (personId: string) => void
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: item.id,
  })
  const meta = KIND_META[item.kind]
  const Icon = meta.icon
  const overdue = isOverdue(item)

  const style = transform
    ? { transform: CSS.Translate.toString(transform), zIndex: isDragging ? 50 : undefined }
    : undefined

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={cn(
        'flex cursor-grab flex-col gap-2 rounded-lg border border-border bg-card p-3 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-[border-color,box-shadow,transform] duration-150 active:cursor-grabbing',
        'hover:border-[color:rgba(16,24,40,0.16)] hover:shadow-[0_4px_14px_rgba(16,24,40,0.1)] dark:hover:border-[color:rgba(255,255,255,0.16)] dark:hover:shadow-[0_4px_16px_rgba(0,0,0,0.3)]',
        isDragging && 'opacity-60 shadow-lg',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
          <Icon className="size-3.5" />
          {meta.label}
        </span>
        {item.priority === 'high' && (
          <Badge variant="destructive" className="h-4">
            High
          </Badge>
        )}
      </div>
      <p className="text-sn-sm font-semibold leading-snug text-foreground">{item.title}</p>
      {item.description && (
        <p className="line-clamp-2 text-sn-xs text-muted-foreground">{item.description}</p>
      )}
      <div className="flex items-center justify-between gap-2 pt-1">
        {item.assignee && onPersonClick ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onPersonClick(item.assignee!.id)
            }}
            onPointerDown={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 rounded-full py-0.5 pr-1.5 hover:bg-muted"
            title={`See ${item.assignee.full_name || 'this person'}'s work in the People view`}
          >
            <Avatar className="size-6">
              <AvatarFallback className="text-[10px]">{initials(item.assignee.full_name)}</AvatarFallback>
            </Avatar>
            <span className="text-sn-xs font-medium text-foreground hover:underline">
              {item.assignee.full_name || 'Teammate'}
            </span>
          </button>
        ) : (
          <div className="flex items-center gap-1.5">
            <Avatar className="size-6">
              <AvatarFallback className="text-[10px]">—</AvatarFallback>
            </Avatar>
            <span className="text-sn-xs text-muted-foreground">No owner</span>
          </div>
        )}
        {item.due_date && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-[11px] font-medium',
              overdue ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {overdue && <AlertTriangle className="size-3" />}
            {new Date(item.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </span>
        )}
      </div>
      {item.action_url && (
        <Link
          href={item.action_url}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="text-sn-xs font-medium text-primary hover:underline"
        >
          {item.action_label || 'Open'} →
        </Link>
      )}
    </div>
  )
}
