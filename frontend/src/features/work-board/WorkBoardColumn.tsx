'use client'

import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { WorkBoardCard } from './WorkBoardCard'
import { STATUS_META, type DisplayStatus } from './statusMeta'
import type { WorkBoardItem } from './api'

export function WorkBoardColumn({
  status,
  label,
  items,
  onPersonClick,
  onOpenDetail,
}: {
  status: DisplayStatus
  label: string
  items: WorkBoardItem[]
  onPersonClick?: (personId: string) => void
  onOpenDetail?: (item: WorkBoardItem) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const meta = STATUS_META[status]

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-[200px] w-[286px] shrink-0 flex-1 flex-col gap-3 rounded-[16px] p-3 transition-colors duration-200 ease-out md:w-auto',
        'bg-neutral-100/70 dark:bg-white/[0.04]',
        isOver && 'bg-neutral-200/60 dark:bg-white/[0.08]',
      )}
    >
      <div className="flex items-center gap-2 px-1">
        <span className={cn('size-2 shrink-0 rounded-full', meta.dot)} />
        <span className="truncate text-sn-sm font-medium tracking-[-0.005em] text-foreground">{label}</span>
        <motion.span
          key={items.length}
          initial={{ y: -4, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 28, mass: 0.85 }}
          className="ml-auto grid h-[18px] min-w-[18px] place-items-center rounded-[6px] bg-black/[0.06] px-1 text-[11px] font-medium tabular-nums text-muted-foreground dark:bg-white/[0.09]"
        >
          {items.length}
        </motion.span>
      </div>
      <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2">
          {items.map((item) => (
            <WorkBoardCard
              key={item.id}
              item={item}
              onPersonClick={onPersonClick}
              onOpenDetail={onOpenDetail}
            />
          ))}
          {items.length === 0 && (
            <div
              className={cn(
                'flex min-h-[80px] items-center justify-center rounded-[12px] border border-dashed text-sn-xs transition-colors duration-200',
                isOver ? 'border-neutral-400/60 text-foreground' : 'border-black/10 text-muted-foreground dark:border-white/10',
              )}
            >
              Drop work here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  )
}
