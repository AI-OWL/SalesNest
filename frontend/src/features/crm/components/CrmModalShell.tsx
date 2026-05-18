'use client'

import type { MouseEvent, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface CrmModalShellProps {
  isOpen: boolean
  onClose: () => void
  children: ReactNode
  className?: string
  panelClassName?: string
  zIndex?: 'default' | 'nested' | 'top'
  role?: string
  ariaLabelledby?: string
  ariaDescribedby?: string
}

const Z_INDEX = {
  default: 'z-[200]',
  nested: 'z-[210]',
  top: 'z-[9999]',
} as const

export function CrmModalShell({
  isOpen,
  onClose,
  children,
  className,
  panelClassName,
  zIndex = 'default',
  role = 'dialog',
  ariaLabelledby,
  ariaDescribedby,
}: CrmModalShellProps) {
  if (!isOpen) return null

  const stopPanelClick = (e: MouseEvent) => e.stopPropagation()

  return (
    <div
      role="presentation"
      className={cn(
        'fixed inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-md',
        Z_INDEX[zIndex],
        className,
      )}
      onClick={onClose}
    >
      <div
        role={role}
        aria-modal="true"
        aria-labelledby={ariaLabelledby}
        aria-describedby={ariaDescribedby}
        className={cn(
          'w-full overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-2xl',
          panelClassName,
        )}
        onClick={stopPanelClick}
      >
        {children}
      </div>
    </div>
  )
}
