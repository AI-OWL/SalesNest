'use client'

import { ClipboardList, Layers } from 'lucide-react'
import { cn } from '@/lib/utils'

export type HatchHistoryViewId = 'practice' | 'calls'

const TABS: { id: HatchHistoryViewId; label: string; icon: typeof Layers }[] = [
  { id: 'practice', label: 'Practice sessions', icon: Layers },
  { id: 'calls', label: 'Call coaching', icon: ClipboardList },
]

type HatchHistoryTabBarProps = {
  active: HatchHistoryViewId
  onChange: (view: HatchHistoryViewId) => void
}

function tabPillClass(selected: boolean) {
  return cn(
    'inline-flex items-center gap-2 rounded-[8px] px-3.5 py-2 text-[13px] font-semibold transition-all duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/35 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--s1)]',
    selected
      ? 'bg-[color:var(--blue)] text-white shadow-[0_1px_2px_rgba(0,0,0,0.14)]'
      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
  )
}

export function HatchHistoryTabBar({ active, onChange }: HatchHistoryTabBarProps) {
  return (
    <div
      role="tablist"
      aria-label="History views"
      className="inline-flex items-center gap-0.5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-0.5"
    >
      {TABS.map((tab) => {
        const selected = active === tab.id
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={tabPillClass(selected)}
          >
            <Icon className="size-4 shrink-0 opacity-90" aria-hidden />
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

export function parseHatchHistoryView(view: string | null): HatchHistoryViewId {
  if (view === 'calls') return 'calls'
  return 'practice'
}
