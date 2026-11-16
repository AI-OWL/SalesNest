'use client'

import { motion, useReducedMotion } from 'framer-motion'
import type { LucideIcon } from 'lucide-react'
import { AnimatedNumber } from '@/components/ui/AnimatedNumber'
import { USE_MOCK_TEAM_TAB } from '@/features/team/teamTabMock'
import { cn } from '@/lib/utils'

export type TeamRosterSummaryCell = {
  id: string
  value: number
  label: string
  icon: LucideIcon
  iconShellClassName: string
  motionDelayMs: number
  /** Short always-visible note under the label. */
  caption?: string
}

type TeamRosterSummaryStripProps = {
  cells: TeamRosterSummaryCell[]
  activeId?: string | null
  onSelect?: (id: string) => void
  ariaLabel: string
  /** `inline` is "12 sales reps". `stacked` puts the label under the number. */
  labelPlacement?: 'inline' | 'stacked'
  className?: string
}

const SPRING = { type: 'spring' as const, stiffness: 420, damping: 28, mass: 0.85 }

export function TeamSampleDataPill() {
  if (!USE_MOCK_TEAM_TAB) return null
  return (
    <span className="inline-flex items-center rounded-full border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s1))] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)]">
      Sample data
    </span>
  )
}

export function TeamRosterSummaryStrip({
  cells,
  activeId = null,
  onSelect,
  ariaLabel,
  labelPlacement = 'inline',
  className,
}: TeamRosterSummaryStripProps) {
  const reduceMotion = useReducedMotion() === true

  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        'overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
        className,
      )}
    >
      <div className="flex flex-col sm:flex-row">
        {cells.map((cell, index) => {
          const Icon = cell.icon
          const selected = activeId === cell.id
          const interactive = Boolean(onSelect)
          const shared = cn(
            'flex min-w-0 flex-1 items-center gap-3 px-5 py-3.5 text-left transition-colors',
            index > 0 && 'border-t border-[color:var(--line2)] sm:border-l sm:border-t-0',
            interactive && 'hover:bg-[color:var(--s3)]/50',
            interactive &&
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]/40',
            selected && 'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
          )
          const body = (
            <>
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
                  cell.iconShellClassName,
                )}
              >
                <Icon className="size-5" strokeWidth={2} aria-hidden />
              </span>
              {labelPlacement === 'stacked' ? (
                <span className="min-w-0">
                  <span className="block text-[length:var(--text-xl)] font-semibold leading-none tabular-nums text-[color:var(--t1)]">
                    <AnimatedNumber value={cell.value} />
                  </span>
                  <span className="mt-1 block text-sn-xs text-[color:var(--t2)]">{cell.label}</span>
                  {cell.caption ? (
                    <span className="mt-0.5 block text-sn-xs text-[color:var(--t3)]">{cell.caption}</span>
                  ) : null}
                </span>
              ) : (
                <span className="min-w-0 text-sn-sm text-[color:var(--t2)]">
                  <span className="text-[length:var(--text-lg)] font-semibold leading-none tabular-nums text-[color:var(--t1)]">
                    <AnimatedNumber value={cell.value} />
                  </span>{' '}
                  {cell.label}
                </span>
              )}
            </>
          )
          const motionProps = {
            initial: reduceMotion ? false : { opacity: 0, y: 14, scale: 0.985 },
            animate: { opacity: 1, y: 0, scale: 1 },
            transition: reduceMotion ? { duration: 0 } : { ...SPRING, delay: cell.motionDelayMs / 1000 },
            className: shared,
          }

          if (!onSelect) {
            return (
              <motion.div key={cell.id} {...motionProps}>
                {body}
              </motion.div>
            )
          }

          return (
            <motion.button
              key={cell.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(cell.id)}
              {...motionProps}
            >
              {body}
            </motion.button>
          )
        })}
      </div>
    </section>
  )
}
