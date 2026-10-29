'use client'

import { useDroppable } from '@dnd-kit/core'
import { cn } from '@/lib/utils'
import { WorkBoardCard } from './WorkBoardCard'
import { STATUS_META } from './statusMeta'
import type { WorkBoardItem, WorkBoardStatus } from './api'

export function WorkBoardColumn({
  status,
  label,
  items,
  onPersonClick,
}: {
  status: WorkBoardStatus
  label: string
  items: WorkBoardItem[]
  onPersonClick?: (personId: string) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const meta = STATUS_META[status]

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[200px] w-[272px] shrink-0 flex-1 flex-col gap-3 rounded-xl p-3 ring-1 ring-inset ring-border/60 transition-colors md:w-auto',
        isOver ? 'bg-primary/10 ring-primary/40' : meta.columnBg,
      )}
    >
      <div className={cn('-mx-3 -mt-3 flex items-center gap-2 rounded-t-xl px-4 py-2.5', meta.columnHeaderBg)}>
        <span className={cn('size-2 rounded-full', meta.dot)} />
        <span className="text-sn-sm font-semibold text-foreground">{label}</span>
        <span className="text-sn-xs text-muted-foreground">{items.length}</span>
      </div>
      <div className="flex flex-col gap-2">
        {items.map((item) => (
          <WorkBoardCard key={item.id} item={item} onPersonClick={onPersonClick} />
        ))}
        {items.length === 0 && (
          <div className="flex min-h-[80px] items-center justify-center rounded-lg border border-dashed border-border/70 text-sn-xs text-muted-foreground">
            Drop work here
          </div>
        )}
      </div>
    </div>
  )
}
