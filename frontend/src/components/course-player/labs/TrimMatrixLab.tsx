'use client'

import { SpecValue } from '@/components/course-player/VerifyBadge'
import { trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function TrimMatrixLab({ blueprint, selectedTrimId, onSelectTrim }: LabProps) {
  const trims = blueprint.trims || []
  const selected = trims.find((trim, index) => trimKey(trim, index) === selectedTrimId) || trims[0]
  if (!trims.length) {
    return (
      <p className="text-sn-sm text-[color:var(--text-secondary)]">
        Official trims are not published. Do not invent MSRP or equipment.
      </p>
    )
  }
  return (
    <div className="space-y-4">
      <h3 className="text-sn-lg font-bold text-[color:var(--text-primary)]">Interactive Trim Walk-Up Table</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sn-xs">
          <thead>
            <tr className="text-[color:var(--text-muted)]">
              <th className="py-2 pr-3 font-semibold">Trim</th>
              <th className="py-2 pr-3 font-semibold">MSRP*</th>
              <th className="py-2 pr-3 font-semibold">Powertrain</th>
              <th className="py-2 pr-3 font-semibold">EPA MPG</th>
              <th className="py-2 font-semibold">Screen</th>
            </tr>
          </thead>
          <tbody>
            {trims.map((trim, index) => {
              const id = trimKey(trim, index)
              const active = selected ? trimKey(selected, trims.indexOf(selected)) === id : false
              return (
                <tr
                  key={id}
                  className={cn(
                    'cursor-pointer border-t border-[color:var(--border-subtle)] hover:bg-[color:var(--s3)]',
                    active && 'bg-[color:var(--bt)]',
                  )}
                  onClick={() => onSelectTrim(id)}
                >
                  <td className="py-2.5 pr-3 font-semibold text-[color:var(--text-primary)]">{trim.name}</td>
                  <td className="py-2.5 pr-3 tabular-nums font-semibold text-[color:var(--blue)]">
                    <SpecValue value={trim.msrp} />
                  </td>
                  <td className="py-2.5 pr-3 text-[color:var(--text-secondary)]">
                    <SpecValue value={trim.powertrain} fallback="—" />
                  </td>
                  <td className="py-2.5 pr-3 tabular-nums text-[color:var(--text-secondary)]">
                    <SpecValue value={trim.mpg} fallback="—" />
                  </td>
                  <td className="py-2.5 text-[color:var(--text-secondary)]">
                    <SpecValue value={trim.screen} fallback="—" />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {selected ? (
        <div className="rounded-[12px] bg-[color:var(--bt)] px-4 py-3">
          <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--blue)]">
            Selected: {selected.name} — say this
          </p>
          <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--text-primary)]">
            {selected.sayThis || selected.notes}
          </p>
        </div>
      ) : null}
      <p className="text-sn-xs text-[color:var(--text-muted)]">
        MSRP excludes destination, taxes, title, license, and dealer fees. Verify live VIN and window sticker before quoting.
      </p>
    </div>
  )
}
