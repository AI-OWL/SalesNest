'use client'

import { type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { AdminTabs, TabbedHeader, useTabbedModule } from '@/features/admin-portal/AdminTabs';
import { legacyPath } from '@/features/admin-portal/routes';
import { cn } from '@/lib/utils'

export interface PageHeaderProps {
  overline: string
  title: string
  description?: string
  backHref?: string
  backLabel?: string
  /** When set, runs instead of navigating to `backHref` (e.g. `router.back()`). */
  onBack?: () => void
  actions?: ReactNode
  /** Sits on the title row, after the heading (for example a status pill). */
  titleAside?: ReactNode
  /** Optional root class (e.g. border color overrides). */
  className?: string
  /** Looser gaps between overline, title, and description (e.g. Library hero). */
  relaxedTitleSpacing?: boolean
  /**
   * `stacked`: title block first, actions on their own row (mobile) or right column (lg+).
   * Keeps long titles and action clusters aligned without awkward mid-line wrapping.
   */
  layout?: 'default' | 'stacked'
}

export function PageHeader({
  overline,
  title,
  description,
  backHref,
  backLabel = 'Back',
  onBack,
  actions,
  titleAside,
  className,
  relaxedTitleSpacing = false,
  layout = 'default',
}: PageHeaderProps) {
  const router = useRouter()
  const pathname = legacyPath(usePathname() ?? '')
  const section = useTabbedModule()

  const handleBack = () => {
    if (onBack) {
      onBack()
      return
    }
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

  const showBack = Boolean(onBack || (backHref && backHref.trim() !== '')) && !hideBackOnTopLevel

  const backBtn = showBack ? (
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
  ) : null

  const titleBlock = (
    <div className="min-w-0 flex-1">
      <span
        className={cn(
          'block text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]',
          relaxedTitleSpacing ? 'mb-3' : 'mb-1.5',
          layout === 'default' && 'font-medium tracking-[0.08em]',
        )}
      >
        {overline}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        <h1
          className={cn(
            'sn-page-title text-[color:var(--t1)]',
            layout === 'stacked' && 'leading-[1.15]',
          )}
        >
          {title}
        </h1>
        {titleAside}
      </div>
      {description ? (
        <p
          className={cn(
            'max-w-2xl text-sn-sm leading-snug text-[color:var(--t2)]',
            relaxedTitleSpacing ? 'mt-4' : 'mt-1.5',
          )}
        >
          {description}
        </p>
      ) : null}
    </div>
  )

  if (section) return <TabbedHeader module={section} actions={actions} className="px-4 sm:px-7" />

  if (layout === 'stacked') {
    return (
      <div
        className={cn(
          'border-b border-[color:rgba(255,255,255,0.10)] px-5 pb-8 pt-6 sm:px-8',
          'flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between lg:gap-10',
          className,
        )}
      >
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {backBtn}
          {titleBlock}
        </div>
        {actions ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:w-auto lg:max-w-[min(100%,24rem)] lg:shrink-0 lg:justify-end">
            {actions}
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <>
    <div
      className={cn(
        'flex items-start gap-4 border-b border-[color:var(--line)] px-7 pb-6 pt-7',
        className,
      )}
    >
      {backBtn}

      {titleBlock}

      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1">{actions}</div>
      ) : null}
    </div>
    <AdminTabs className="mx-4 my-4 sm:mx-7" />
    </>
  )
}
