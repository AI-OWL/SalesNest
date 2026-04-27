'use client'

import UniqueLoading from '@/components/ui/morph-loading'

export function RouteMorphLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-[var(--bg)] px-4">
      <div className="relative flex flex-col items-center gap-4">
        <UniqueLoading variant="morph" size="md" />
        <p className="text-xs font-medium tracking-wide text-[color:var(--t2)]">{label}</p>
      </div>
    </div>
  )
}
