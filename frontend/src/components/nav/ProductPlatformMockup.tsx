'use client'

import { cn } from '@/lib/utils'
import Image from "next/image";

type ProductPlatformMockupProps = {
  className?: string
  /** When a real screenshot is ready, pass `src` to replace the built-in placeholder. */
  imageSrc?: string
  imageAlt?: string
}

const readiness = [
  { label: 'Product Knowledge', value: 82 },
  { label: 'Objection Handling', value: 68 },
  { label: 'Discovery', value: 74 },
  { label: 'Closing', value: 61 },
]

/**
 * Dashboard-style product preview for the Product mega menu right panel.
 * Always rendered in a light UI theme (matches product screenshots).
 * Swap in a real asset via `imageSrc` when available.
 */
export function ProductPlatformMockup({
  className,
  imageSrc,
  imageAlt = 'SalesNest platform dashboard preview',
}: ProductPlatformMockupProps) {
  if (imageSrc) {
    return (
      <div
        className={cn(
          'overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-[0_18px_48px_-24px_rgba(15,23,42,0.18)]',
          className,
        )}
      >
        <Image src={imageSrc} alt={imageAlt} width={1600} height={1000} className="block h-auto w-full object-cover object-top"/>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#f8fafc] text-left shadow-[0_18px_48px_-24px_rgba(15,23,42,0.16)]',
        className,
      )}
      aria-hidden
    >
      <div className="flex min-h-[220px]">
        <aside className="hidden w-[52px] shrink-0 border-r border-[#e2e8f0] bg-white py-3 sm:flex sm:flex-col sm:items-center sm:gap-2.5">
          {['SN', '·', '·', '·', '·'].map((mark, i) => (
            <span
              key={i}
              className={cn(
                'flex size-7 items-center justify-center rounded-md text-[9px] font-bold',
                i === 0
                  ? 'bg-[#4f8ef7]/12 text-[#3b6fd4]'
                  : 'text-[#94a3b8]',
              )}
            >
              {mark}
            </span>
          ))}
        </aside>

        <div className="min-w-0 flex-1 bg-white p-3 sm:p-4">
          <p className="text-[10px] font-medium text-[#64748b]">Good morning, Alex</p>
          <p className="mt-0.5 text-[11px] font-semibold text-[#0f172a]">Team overview</p>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { label: 'Active Learners', value: '24' },
              { label: 'Completed Sessions', value: '186' },
              { label: 'Average Score', value: '78%' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2 py-2"
              >
                <p className="text-[8px] uppercase tracking-[0.12em] text-[#94a3b8]">{stat.label}</p>
                <p className="mt-1 text-sm font-bold tabular-nums text-[#0f172a]">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
            <p className="text-[8px] font-semibold uppercase tracking-[0.14em] text-[#64748b]">
              Team readiness
            </p>
            <ul className="mt-2 space-y-2">
              {readiness.map((row) => (
                <li key={row.label}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[9px] text-[#334155]">
                    <span className="truncate">{row.label}</span>
                    <span className="shrink-0 tabular-nums text-[#64748b]">{row.value}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#e2e8f0]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#4f8ef7] to-[#38bdf8]"
                      style={{ width: `${row.value}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
