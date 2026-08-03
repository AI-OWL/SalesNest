'use client'

import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type PageSectionTab<T extends string> = {
  id: T
  label: string
  icon?: LucideIcon
}

type PageSectionTabBarProps<T extends string> = {
  tabs: readonly PageSectionTab<T>[]
  active: T
  onChange: (id: T) => void
  ariaLabel: string
  className?: string
}

function tabButtonClass(selected: boolean) {
  return cn(
    'relative inline-flex items-center gap-2 pb-2.5 pt-1 text-[13px] tracking-[-0.01em] transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
    selected
      ? 'font-semibold text-[color:var(--t1)]'
      : 'font-medium text-[color:var(--t3)] hover:text-[color:var(--t2)]',
  )
}

export function PageSectionTabBar<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  className,
}: PageSectionTabBarProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('flex items-center gap-6', className)}>
      {tabs.map((tab) => {
        const selected = active === tab.id
        const Icon = tab.icon
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={tabButtonClass(selected)}
          >
            {Icon ? (
              <Icon
                className={cn('size-3.5 shrink-0', selected ? 'text-[color:var(--blue)]' : 'opacity-55')}
                aria-hidden
              />
            ) : null}
            <span className="relative">{tab.label}</span>
            {selected ? (
              <span
                className="absolute inset-x-0 -bottom-px h-[2px] bg-[color:var(--blue)]"
                aria-hidden
              />
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
