'use client'

import { cn } from '@/lib/utils'

export type LibraryMainTab = 'all' | 'live' | 'drafts' | 'courses' | 'tracks' | 'archived'

type LibraryTabsProps = {
  counts: { all: number; live: number; drafts: number; courses: number }
  activeTab: LibraryMainTab
  onTabChange: (t: LibraryMainTab) => void
}

const TABS: { key: LibraryMainTab; label: string; showCount: boolean }[] = [
  { key: 'all', label: 'All modules', showCount: true },
  { key: 'live', label: 'Live', showCount: true },
  { key: 'drafts', label: 'Drafts', showCount: true },
  { key: 'courses', label: 'Courses', showCount: true },
  { key: 'tracks', label: 'Tracks', showCount: false },
  { key: 'archived', label: 'Archived', showCount: false },
]

export function LibraryTabs({ counts, activeTab, onTabChange }: LibraryTabsProps) {
  const countFor = (key: LibraryMainTab) => {
    if (key === 'all') return counts.all
    if (key === 'live') return counts.live
    if (key === 'drafts') return counts.drafts
    if (key === 'courses') return counts.courses
    return 0
  }

  return (
    <div className="border-b border-[color:var(--line)] px-7" role="tablist" aria-label="Module views">
      <div className="-mb-px flex min-h-[48px] flex-wrap gap-1 sm:gap-2">
        {TABS.map((t) => {
          const active = activeTab === t.key
          const c = t.showCount ? countFor(t.key) : null
          const zero = typeof c === 'number' && c === 0
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={cn(
                'relative flex items-center gap-2 rounded-t-lg px-3 py-3 text-[14px] transition-colors duration-150 sm:px-3.5',
                active
                  ? 'font-semibold text-[color:var(--t1)] after:pointer-events-none after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[color:var(--blue)]'
                  : 'font-medium text-[color:var(--t1)]/[0.55] hover:text-[color:var(--t1)]',
              )}
              onClick={() => onTabChange(t.key)}
            >
              <span>{t.label}</span>
              {t.showCount && typeof c === 'number' ? (
                <span
                  className={cn(
                    'inline-flex min-h-[1.35rem] min-w-[1.35rem] items-center justify-center rounded-md px-1.5 text-[11px] font-bold tabular-nums',
                    active
                      ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                      : zero
                        ? 'bg-[color:var(--s2)] text-[color:var(--t1)]/[0.45]'
                        : 'bg-[color:var(--s3)] text-[color:var(--t1)]/[0.75]',
                  )}
                >
                  {c}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
