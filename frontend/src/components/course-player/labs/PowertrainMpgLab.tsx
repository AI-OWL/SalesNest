'use client'

import { SpecValue } from '@/components/course-player/VerifyBadge'
import { trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function PowertrainMpgLab({ blueprint, selectedTrimId, onSelectTrim }: LabProps) {
  const trims = blueprint.trims || []
  if (!trims.length) {
    return (
      <p className="text-sn-sm text-[color:var(--text-secondary)]">
        Powertrain and MPG are unpublished. <SpecValue value={null} fallback="Verify with OEM" />
      </p>
    )
  }
  return (
    <div className="space-y-2">
      {trims.map((trim, index) => {
        const id = trimKey(trim, index)
        const active = (selectedTrimId || trimKey(trims[0], 0)) === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelectTrim(id)}
            className={cn(
              'flex w-full flex-wrap items-center justify-between gap-2 rounded-[12px] border px-3 py-2.5 text-left hover:bg-[color:var(--s3)]',
              active
                ? 'border-[color:var(--accent)] bg-[color:var(--accent-soft)]'
                : 'border-[color:var(--border-subtle)] bg-[color:var(--bg-surface)]',
            )}
          >
            <div>
              <p className="text-sn-sm font-semibold text-[color:var(--text-primary)]">{trim.name}</p>
              <p className="text-sn-xs text-[color:var(--text-secondary)]">
                <SpecValue value={trim.powertrain} fallback="Powertrain unconfirmed" />
              </p>
            </div>
            <p className="text-sn-sm tabular-nums text-[color:var(--text-primary)]">
              <SpecValue value={trim.mpg} fallback="MPG unconfirmed" />
            </p>
          </button>
        )
      })}
    </div>
  )
}
