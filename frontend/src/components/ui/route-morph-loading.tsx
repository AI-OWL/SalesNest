'use client'

import { useAppTopLoader } from '@/hooks/useAppTopLoader'
import { cn } from '@/lib/utils'

export type RouteMorphLoadingProps = {
  label?: string
  /**
   * `fullscreen` — auth / marketing (no app shell yet): label + track centered.
   * `embedded` — inside AppShell: top progress bar only (no mid-page dual loader).
   */
  variant?: 'fullscreen' | 'embedded'
  /** When false, skip driving NextTopLoader (parent already owns it). Default true. */
  topLoader?: boolean
  /** When false, skip the animated progress track under the label. Default true. */
  showProgress?: boolean
}

/**
 * Page loader. In-app (`embedded`) drives NextTopLoader only — no second progress
 * bar in the middle of the page. Fullscreen keeps a centered label for auth routes.
 */
export function RouteMorphLoading({
  label = 'Loading',
  variant = 'fullscreen',
  topLoader = true,
  showProgress = true,
}: RouteMorphLoadingProps) {
  const embedded = variant === 'embedded'
  useAppTopLoader(topLoader)

  if (embedded) {
    return (
      <div
        className="min-h-0 flex-1 bg-transparent"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
      >
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'relative flex w-full flex-col items-center justify-center px-4',
        'min-h-[100dvh] bg-[var(--bg)]',
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="relative flex w-full max-w-[220px] flex-col items-center gap-3">
        <p className="text-center text-sn-sm font-medium tracking-wide text-[color:var(--t2)]">
          {label}
        </p>
        {showProgress ? (
          <div
            className="h-1 w-full overflow-hidden rounded-full bg-[color:var(--s4)]"
            aria-hidden
          >
            <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
          </div>
        ) : null}
      </div>
    </div>
  )
}

/** Standard fullscreen / Suspense / dynamic() loading — prefer over ad-hoc spinners. */
export function RouteLoadingFallback({ label = 'Loading' }: Pick<RouteMorphLoadingProps, 'label'>) {
  return <RouteMorphLoading label={label} />
}
