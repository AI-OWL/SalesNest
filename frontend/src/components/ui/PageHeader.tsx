'use client'

import { type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

export interface PageHeaderProps {
  overline: string
  title: string
  description: string
  backHref?: string
  backLabel?: string
  actions?: ReactNode
  /** Optional root class (e.g. border color overrides). */
  className?: string
  /** Looser gaps between overline, title, and description (e.g. Library hero). */
  relaxedTitleSpacing?: boolean
}

export function PageHeader({
  overline,
  title,
  description,
  backHref,
  backLabel = 'Back',
  actions,
  className,
  relaxedTitleSpacing = false,
}: PageHeaderProps) {
  const router = useRouter()
  const pathname = usePathname() ?? ''

  const handleBack = () => {
    if (backHref) router.push(backHref)
  }

  /**
   * Top-level "first pages" should not show a back icon.
   * Keep back affordance for nested/detail routes only.
   */
  const hideBackOnTopLevel =
    pathname === '/leaderboard' ||
    pathname === '/sessions' ||
    pathname === '/analytics' ||
    pathname === '/library' ||
    pathname === '/companydna' ||
    pathname === '/company-dna' ||
    pathname === '/notifications' ||
    pathname === '/settings'

  const showBack = Boolean(backHref && backHref.trim() !== '') && !hideBackOnTopLevel

  return (
    <div
      className={cn(
        'flex items-start gap-4 border-b border-[color:var(--line)] px-7 pb-6 pt-7',
        className,
      )}
    >
      {showBack ? (
        <button
          type="button"
          aria-label={backLabel}
          title={backLabel}
          tabIndex={0}
          className={cn(
            'mt-0.5 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-2 border-[color:var(--line2)] bg-[color:var(--s2)] transition-colors duration-150',
            'hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)] active:scale-[0.98]',
            'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)]',
          )}
          onClick={handleBack}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handleBack()
            }
          }}
        >
          <svg width="18" height="18" viewBox="0 0 14 14" fill="none" className="text-[color:var(--t1)]" aria-hidden>
            <path
              d="M9 3L4 7.5 9 12"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      ) : null}

      <div className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--blue)]',
            relaxedTitleSpacing ? 'mb-3' : 'mb-1.5',
          )}
        >
          {overline}
        </span>
        <h1
          className={cn(
            'text-[28px] font-bold leading-tight tracking-[-0.04em] text-[color:var(--t1)]',
            relaxedTitleSpacing ? 'mb-4' : 'mb-2.5',
          )}
        >
          {title}
        </h1>
        <p className="max-w-[min(48rem,100%)] text-[15px] font-normal leading-relaxed tracking-normal text-[color:var(--t2)]">
          {description}
        </p>
      </div>

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1">{actions}</div>
      ) : null}
    </div>
  )
}
