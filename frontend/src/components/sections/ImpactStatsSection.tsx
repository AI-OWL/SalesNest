'use client'

import Stats from '@/components/ui/stats-06'

/** Landing snap screen — business-impact numbers after voice practice. */
export function ImpactStatsSection() {
  return (
    <section
      id="impact"
      className="relative flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden px-[clamp(8px,2vw,24px)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[4.25rem]"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-[22%] h-[min(42vw,300px)] w-[min(88vw,720px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.1)_0%,transparent_70%)]"
        aria-hidden
      />
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <Stats />
      </div>
    </section>
  )
}
