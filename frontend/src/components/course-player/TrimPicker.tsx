'use client'

import type { VehicleTrim } from '@/types/course-blueprint'
import { formatMsrp, trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'

export function selectedTrim(trims: VehicleTrim[], selectedTrimId: string | null) {
  return trims.find((trim, index) => trimKey(trim, index) === selectedTrimId) || trims[0] || null
}

export function TrimPicker({
  trims,
  selectedTrimId,
  onSelectTrim,
}: {
  trims: VehicleTrim[]
  selectedTrimId: string | null
  onSelectTrim: (trimId: string) => void
}) {
  if (!trims.length) return null
  const activeId = selectedTrimId || trimKey(trims[0], 0)
  return (
    <div>
      <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Select a trim</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {trims.map((trim, index) => {
          const id = trimKey(trim, index)
          const active = id === activeId
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTrim(id)}
              className={cn(
                'rounded-full px-3 py-1.5 text-sn-xs font-semibold',
                active
                  ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
              )}
            >
              {trim.name}
              {typeof trim.msrp === 'number' ? ` · ${formatMsrp(trim.msrp)}` : ''}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function TrimLessonCard({ trim, moduleIndex }: { trim: VehicleTrim; moduleIndex: number }) {
  const facts =
    moduleIndex === 2
      ? [
          ['Wheels', trim.wheels],
          ['Year change', trim.yearChanges?.[0]],
        ]
      : moduleIndex === 3
        ? [
            ['Powertrain', trim.powertrain],
            ['EPA MPG', trim.mpg],
          ]
        : moduleIndex === 4
          ? [
              ['Seating', trim.seating],
              ['Cabin', trim.notes],
            ]
          : moduleIndex === 5
            ? [
                ['Screen', trim.screen],
                ['Tech', trim.features?.slice(0, 2).join(' · ')],
              ]
            : moduleIndex === 6
              ? [
                  ['Safety', trim.features?.find((item) => /sensing|blind|brake/i.test(item)) || 'Confirm on this VIN'],
                  ['Not on this trim', trim.notIncluded?.[0]],
                ]
              : [
                  ['MSRP', formatMsrp(trim.msrp)],
                  ['Powertrain', trim.powertrain],
                  ['EPA MPG', trim.mpg],
                  ['Screen', trim.screen],
                ]

  return (
    <div className="rounded-[12px] bg-[color:var(--s3)] px-4 py-3">
      <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">{trim.name} on this lesson</p>
      <dl className="mt-2 grid gap-2 sm:grid-cols-2">
        {facts
          .filter(([, value]) => Boolean(value))
          .map(([label, value]) => (
            <div key={label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{label}</dt>
              <dd className="text-sn-sm font-semibold text-[color:var(--t1)]">{value}</dd>
            </div>
          ))}
      </dl>
      {trim.sayThis ? <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t1)]">{trim.sayThis}</p> : null}
    </div>
  )
}
