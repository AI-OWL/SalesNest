'use client'

import { SpecValue } from '@/components/course-player/VerifyBadge'
import { trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function InfotainmentToggleLab({ blueprint, selectedTrimId, onSelectTrim }: LabProps) {
  const trims = blueprint.trims || []
  const selected =
    trims.find((trim, index) => trimKey(trim, index) === selectedTrimId) || trims[0] || null
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {trims.map((trim, index) => {
          const id = trimKey(trim, index)
          const active = (selectedTrimId || trimKey(trims[0], 0)) === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTrim(id)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                active
                  ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent)]'
                  : 'text-[color:var(--text-muted)] hover:bg-[color:var(--s3)]',
              )}
            >
              {trim.name}
            </button>
          )
        })}
      </div>
      <div className="rounded-[12px] border border-[color:var(--border-subtle)] p-4">
        <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Screen on this trim</p>
        <p className="mt-1 text-sn-base font-semibold text-[color:var(--text-primary)]">
          <SpecValue value={selected?.screen} fallback="Screen size unconfirmed" />
        </p>
        <ul className="mt-3 space-y-1.5">
          {(selected?.features || [])
            .filter((feature) => /screen|carplay|android|audio|wireless|charger|google|hud|bose/i.test(feature))
            .map((feature) => (
              <li key={feature} className="text-sn-sm text-[color:var(--text-secondary)]">
                {feature}
              </li>
            ))}
        </ul>
        {!selected ? (
          <p className="mt-2 text-sn-sm text-[color:var(--text-secondary)]">Infotainment facts are unpublished for this model.</p>
        ) : null}
      </div>
    </div>
  )
}
