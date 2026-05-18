'use client'

import UniqueLoading from '@/components/ui/morph-loading'
import { cn } from '@/lib/utils'

export type RouteMorphLoadingProps = {
  label?: string
  /**
   * `fullscreen` — auth / marketing (no app shell yet).
   * `embedded` — inside AppShell main column only; keeps sidebar visible and avoids whole-page takeover.
   */
  variant?: 'fullscreen' | 'embedded'
}

export function RouteMorphLoading({ label = 'Loading', variant = 'fullscreen' }: RouteMorphLoadingProps) {
  const embedded = variant === 'embedded'
  return (
    <div
      className={cn(
        'flex w-full flex-col items-center justify-center px-4',
        embedded
          ? 'min-h-[min(420px,70dvh)] flex-1 bg-transparent py-16'
          : 'min-h-[100dvh] bg-[var(--bg)]',
      )}
    >
      <div className="relative flex flex-col items-center gap-4">
        <UniqueLoading variant="morph" size="md" />
        <p className="text-xs font-medium tracking-wide text-[color:var(--t2)]">{label}</p>
      </div>
    </div>
  )
}

/** Standard fullscreen / Suspense / dynamic() loading — prefer over ad-hoc spinners. */
export function RouteLoadingFallback({ label = 'Loading' }: Pick<RouteMorphLoadingProps, 'label'>) {
  return <RouteMorphLoading label={label} />
}
