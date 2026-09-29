'use client'

import { useMemo } from 'react'

export type CompanyDnaAdminGapsStripProps = {
  gaps: string[]
  onAddUrl: () => void
  onAddFile: () => void
}

/** Suggested evidence adds — shown directly under the Company Information page title. */
export function CompanyDnaAdminGapsStrip({ gaps, onAddUrl, onAddFile }: CompanyDnaAdminGapsStripProps) {
  const lines = useMemo(() => gaps.map((g) => g.trim()).filter(Boolean), [gaps])
  if (lines.length === 0) return null

  return (
    <div
      className="mb-5 rounded-xl border border-[color:color-mix(in_oklab,var(--line)_42%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_2.5%,var(--s2))] px-4 py-4 sm:px-5"
      aria-label="Suggested evidence to strengthen training"
    >
      <div className="min-w-0 flex-1">
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Suggested adds for sharper training</p>
        <p className="mt-0.5 text-sn-xs leading-snug text-[color:var(--t2)]">
          Optional — upload or link evidence so scores and module ideas stay grounded in real materials.
        </p>
        <ul className="mt-3 space-y-2">
          {lines.slice(0, 5).map((g) => (
            <li
              key={g}
              className="flex flex-col gap-2 rounded-lg border border-[color:color-mix(in_oklab,var(--line)_38%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_2%,transparent)] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <span className="min-w-0 text-sn-xs leading-snug text-[color:var(--t1)]">{g}</span>
              <span className="flex shrink-0 flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onAddFile}
                  className="rounded-md bg-[color:var(--s3)] px-2.5 py-1 text-sn-xs font-semibold text-[color:var(--t1)] ring-1 ring-[color:var(--line2)] hover:bg-[color:var(--s4)]"
                >
                  Upload / paste
                </button>
                <button
                  type="button"
                  onClick={onAddUrl}
                  className="rounded-md bg-[color:var(--blue)] px-2.5 py-1 text-sn-xs font-semibold text-white hover:opacity-90"
                >
                  Add link
                </button>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
