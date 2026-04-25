'use client'

import UniqueLoading from '@/components/ui/morph-loading'

export function RouteMorphLoading({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex min-h-[42vh] w-full items-center justify-center px-4 py-10">
      <div className="relative flex flex-col items-center gap-4">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 blur-2xl"
          style={{
            background:
              'radial-gradient(closest-side, rgba(45,212,191,0.2) 0%, rgba(45,212,191,0.06) 45%, transparent 75%)',
          }}
        />
        <UniqueLoading variant="morph" size="md" />
        <p className="text-xs font-medium tracking-wide text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}
