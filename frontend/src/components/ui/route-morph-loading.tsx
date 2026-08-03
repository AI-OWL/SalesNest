'use client'

import { useAppTopLoader } from '@/hooks/useAppTopLoader'

export type RouteMorphLoadingProps = {
  label?: string
  /**
   * Visual only: both variants drive the global top progress bar.
   * `embedded` = in-page wait (no layout chrome). `fullscreen` = route-level wait.
   */
  variant?: 'fullscreen' | 'embedded'
}

/**
 * Page / Suspense / data wait fallback.
 * No center spinner — always holds the global top progress bar until unmounted.
 */
export function RouteMorphLoading({
  label = 'Loading',
}: RouteMorphLoadingProps) {
  useAppTopLoader(true)
  return <span className="sr-only">{label}</span>
}

/** Standard fullscreen / Suspense / dynamic() loading — prefer over ad-hoc spinners. */
export function RouteLoadingFallback({ label = 'Loading' }: Pick<RouteMorphLoadingProps, 'label'>) {
  return <RouteMorphLoading label={label} />
}
