'use client'

import type { LucideIcon } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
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
  /** Match admin Team Analytics tabs (blue active label). */
  selectedTone?: 'neutral' | 'blue'
}

const TAB_INDICATOR_EASE = [0.16, 1, 0.3, 1] as const

function tabButtonClass(selected: boolean, selectedTone: 'neutral' | 'blue') {
  return cn(
    'relative inline-flex items-center gap-2 pb-3 pt-0.5 text-sn-sm font-semibold tracking-[-0.01em] transition-colors duration-200',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
    selected
      ? selectedTone === 'blue'
        ? 'text-[color:var(--blue)]'
        : 'text-[color:var(--t1)]'
      : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
  )
}

export function PageSectionTabBar<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  className,
  selectedTone = 'neutral',
}: PageSectionTabBarProps<T>) {
  const reduceMotion = useReducedMotion() === true

  return (
    <div role="tablist" aria-label={ariaLabel} className={cn('flex items-center gap-7', className)}>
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
            className={tabButtonClass(selected, selectedTone)}
          >
            {Icon ? (
              <Icon
                className={cn('size-4 shrink-0', selected ? 'text-[color:var(--blue)]' : 'opacity-65')}
                aria-hidden
              />
            ) : null}
            <span className="relative z-[1]">{tab.label}</span>
            {selected ? (
              reduceMotion ? (
                <span
                  className="absolute inset-x-0 -bottom-px z-0 h-[2px] rounded-full bg-[color:var(--blue)]"
                  aria-hidden
                />
              ) : (
                <motion.span
                  layoutId="page-section-tab-indicator"
                  className="absolute inset-x-0 -bottom-px z-0 h-[2px] rounded-full bg-[color:var(--blue)]"
                  transition={{ duration: 0.22, ease: TAB_INDICATOR_EASE }}
                  aria-hidden
                />
              )
            ) : null}
          </button>
        )
      })}
    </div>
  )
}
