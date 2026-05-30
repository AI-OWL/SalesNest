'use client'

import { Check, Circle, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CourseBuildChecklistStep } from '@/lib/library/courseBuildChecklist'

export type CourseBuildChecklistProps = {
  steps: CourseBuildChecklistStep[]
  /** 0-based index of the active step; `steps.length` means all complete. */
  activeStepIndex: number
  className?: string
}

export function CourseBuildChecklist({ steps, activeStepIndex, className }: CourseBuildChecklistProps) {
  const activeIdx = Math.max(0, Math.min(steps.length, activeStepIndex))

  return (
    <ol
      className={cn('mt-2 w-full max-w-md space-y-1.5 text-left', className)}
      aria-label="Course build progress"
    >
      {steps.map((step, i) => {
        const done = i < activeIdx
        const current = i === activeIdx && activeIdx < steps.length
        const pending = !done && !current

        return (
          <li
            key={step.id}
            className={cn(
              'flex gap-3 rounded-[var(--r-lg)] px-3 py-2.5 transition-colors',
              current && 'bg-[color:var(--bt)]',
            )}
            aria-current={current ? 'step' : undefined}
          >
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center" aria-hidden>
              {done ? (
                <Check className="size-4 text-[color:var(--blue)]" strokeWidth={2.5} />
              ) : current ? (
                <Loader2 className="size-4 animate-spin text-[color:var(--blue)]" />
              ) : (
                <Circle className="size-4 text-[color:var(--t3)]" strokeWidth={1.5} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-[13px] font-medium leading-snug',
                  done || current ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]',
                  pending && 'font-normal',
                )}
              >
                {step.label}
              </p>
              <p
                className={cn(
                  'mt-0.5 text-[12px] leading-snug',
                  current ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                )}
              >
                {step.detail}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
