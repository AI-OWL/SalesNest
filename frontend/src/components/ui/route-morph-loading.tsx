'use client'

import { useAppTopLoader } from '@/hooks/useAppTopLoader'
import { cn } from '@/lib/utils'

export type RouteMorphLoadingProps = {
  label?: string
  /**
   * `fullscreen` — auth / marketing (no app shell yet).
   * `embedded` — inside AppShell main column only; keeps sidebar visible and avoids whole-page takeover.
   */
  variant?: 'fullscreen' | 'embedded'
  /** When false, skip driving NextTopLoader (parent already owns it). Default true. */
  topLoader?: boolean
}

/**
 * Simple page loader — top progress bar + short label.
 * No morph / ball animation. Uses NextTopLoader only (no second fixed bar).
 */
export function RouteMorphLoading({
  label = 'Loading',
  variant = 'fullscreen',
  topLoader = true,
}: RouteMorphLoadingProps) {
  const embedded = variant === 'embedded'
  useAppTopLoader(topLoader)

  return (
    <div
      className={cn(
        'relative flex w-full flex-col items-center justify-center px-4',
        embedded
          ? 'min-h-[min(280px,50dvh)] flex-1 bg-transparent py-12'
          : 'min-h-[100dvh] bg-[var(--bg)]',
      )}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label}
    >
      <div className="relative flex w-full max-w-[220px] flex-col items-center gap-3">
        <p className="text-center text-[13px] font-medium tracking-wide text-[color:var(--t2)]">
          {label}
        </p>
        <div
          className="h-1 w-full overflow-hidden rounded-full bg-[color:var(--s4)]"
          aria-hidden
        >
          <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
        </div>
      </div>
    </div>
  )
}

/** Standard fullscreen / Suspense / dynamic() loading — prefer over ad-hoc spinners. */
export function RouteLoadingFallback({ label = 'Loading' }: Pick<RouteMorphLoadingProps, 'label'>) {
  return <RouteMorphLoading label={label} />
}
