'use client'

import { cn } from '@/lib/utils'
import { getStepTypePill } from './moduleEditorStepTypes'

type StepTypePillProps = {
  blockType: string
  className?: string
  size?: 'sm' | 'md'
}

export function StepTypePill({ blockType, className, size = 'sm' }: StepTypePillProps) {
  const { category, className: pillClass } = getStepTypePill(blockType)
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold uppercase tracking-wide ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]',
        pillClass,
        className,
      )}
    >
      {category}
    </span>
  )
}
