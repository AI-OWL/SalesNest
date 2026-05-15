'use client'

import type { ReactNode } from 'react'
import type { TrainingModule } from '@/types/module'
import { ModuleCard } from '@/components/library/ModuleCard'
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens'
import { Layers, Plus, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

type ModuleGridProps = {
  modules: TrainingModule[]
  onAssign: (m: TrainingModule) => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onCreateNew: () => void
  onModuleUpdate: (m: TrainingModule) => void
  onModuleAdd: (m: TrainingModule) => void
  /** Rendered as the last grid cell so layout stays aligned with module cards. */
  trailingSlot?: ReactNode
}

export function CreateNewModuleCard({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        WORKSPACE_CARD_CLASS,
        'group flex min-h-[220px] flex-col items-center justify-center gap-3.5 border-dashed border-[color:var(--line2)] transition-colors duration-200',
        'hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]',
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] transition-colors group-hover:border-[color:var(--bb)] group-hover:bg-[color:var(--s1)]">
        <Plus className="size-5 text-[color:var(--blue)]" aria-hidden />
      </span>
      <span className="text-center">
        <span className="block text-[14px] font-semibold text-[color:var(--t1)]">New course</span>
        <span className="mt-0.5 block text-[13px] text-[color:var(--t1)]/[0.55]">Wizard, DNA, or manual</span>
      </span>
    </button>
  )
}

export function ModuleGrid({
  modules,
  onAssign,
  onEdit,
  onDelete,
  onCreateNew,
  onModuleUpdate,
  onModuleAdd,
  trailingSlot,
}: ModuleGridProps) {
  if (modules.length === 0) {
    return (
      <div className={cn(WORKSPACE_CARD_CLASS, 'relative overflow-hidden rounded-2xl py-16')}>
        <div className="relative flex flex-col items-center px-4">
          <div className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
            <Layers className="size-7 text-[color:var(--blue)]" aria-hidden />
          </div>
          <p className="text-[18px] font-semibold tracking-tight text-[color:var(--t1)]">Nothing matches yet</p>
          <p className="mb-6 mt-2 max-w-md text-center text-[15px] leading-relaxed text-[color:var(--t1)]/[0.65]">
            Adjust filters or start fresh — your next playbook course is a click away.
          </p>
          <button type="button" className="btn-primary inline-flex items-center gap-2 text-[13px] font-semibold" onClick={onCreateNew}>
            <Sparkles className="size-4" aria-hidden />
            Create course
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-7 xl:grid-cols-3 xl:gap-8"
      role="tabpanel"
      aria-label="Courses"
    >
      {modules.map((m) => (
        <ModuleCard
          key={m.id}
          module={m}
          onAssign={onAssign}
          onEdit={onEdit}
          onDelete={onDelete}
          onModuleUpdate={onModuleUpdate}
          onModuleAdd={onModuleAdd}
        />
      ))}
      {trailingSlot}
    </div>
  )
}
