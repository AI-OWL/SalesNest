'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import type { DnaGapItem } from '@/types/dnaDashboard'
import { cn } from '@/lib/utils'

export type GapSourceAction = 'link' | 'upload' | 'paste' | 'crm'

export type CriticalGapRowProps = {
  gap: DnaGapItem
  onChoose: (action: GapSourceAction) => void
}

const PRI_DOT: Record<DnaGapItem['priority'], string> = {
  high: 'bg-red-400',
  medium: 'bg-amber-400',
  low: 'bg-slate-500',
}

function actionsForGap(gap: DnaGapItem): { key: GapSourceAction; label: string }[] {
  switch (gap.resolveAction) {
    case 'url':
    case 'pricing':
      return [
        { key: 'link', label: 'Add link' },
        { key: 'paste', label: 'Paste text' },
      ]
    case 'crm':
      return [{ key: 'crm', label: 'Connect CRM' }]
    case 'icp':
      return [
        { key: 'paste', label: 'Paste notes' },
        { key: 'upload', label: 'Upload file' },
        { key: 'crm', label: 'Connect CRM' },
      ]
    default:
      return [
        { key: 'upload', label: 'Upload file' },
        { key: 'paste', label: 'Paste text' },
      ]
  }
}

export function CriticalGapRow({ gap, onChoose }: CriticalGapRowProps) {
  const [open, setOpen] = useState(false)
  const actions = actionsForGap(gap)

  return (
    <li className="border-b border-[color:color-mix(in_oklab,var(--line)_55%,transparent)] last:border-b-0">
      <button
        type="button"
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 py-3.5 text-left transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)] rounded-lg px-2 -mx-2',
          open && 'bg-[color:color-mix(in_oklab,var(--t1)_3%,transparent)]',
        )}
        onClick={() => setOpen((v) => !v)}
      >
        <span
          className={cn('size-2 shrink-0 rounded-full', PRI_DOT[gap.priority])}
          title={gap.priority === 'high' ? 'High priority' : gap.priority === 'medium' ? 'Medium' : 'Low'}
          aria-hidden
        />
        <span className="min-w-0 flex-1 text-[14px] font-medium text-[color:var(--t1)]">{gap.title}</span>
        {open ? (
          <ChevronDown className="size-4 shrink-0 text-slate-500" aria-hidden />
        ) : (
          <ChevronRight className="size-4 shrink-0 text-slate-500" aria-hidden />
        )}
      </button>

      {open ? (
        <div className="pb-4 pl-7 pr-2 pt-0">
          <p className="text-[13px] leading-relaxed text-slate-400">{gap.description}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {actions.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className="rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_92%,transparent)] px-3 py-2 text-[12px] font-semibold text-white transition hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0C0E]"
                onClick={() => onChoose(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </li>
  )
}
