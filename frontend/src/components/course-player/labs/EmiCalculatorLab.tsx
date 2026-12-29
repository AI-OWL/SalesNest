'use client'

import { useMemo, useState } from 'react'
import { SpecValue } from '@/components/course-player/VerifyBadge'
import { formatMsrp, trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'
import type { LabProps } from '@/components/course-player/labs/labTypes'

const TERMS = [36, 48, 60, 72]
const CHECKS = [
  'Verify exact VIN and Monroney window sticker match the quoted trim',
  'Confirm trade-in payoff and appraisal figure with desk manager',
  'Present 2-3 clear down payment / term options (e.g., 48, 60, 72 mo)',
  'Review state-specific title, registration, sales tax, and dealer fees',
  'Pair customer phone wirelessly and review driver-assist settings',
  'Complete delivery walkaround and schedule first service reminder',
]

export function EmiCalculatorLab({ blueprint, selectedTrimId, onSelectTrim }: LabProps) {
  const trims = blueprint.trims || []
  const selected = trims.find((trim, index) => trimKey(trim, index) === selectedTrimId) || trims[0]
  const base = typeof selected?.msrp === 'number' ? selected.msrp : 0
  const [down, setDown] = useState(3000)
  const [months, setMonths] = useState(60)
  const [apr, setApr] = useState(5.9)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const payment = useMemo(() => {
    const principal = Math.max(0, base - down)
    if (!principal || !months) return 0
    const r = apr / 100 / 12
    if (r === 0) return principal / months
    return (principal * r) / (1 - Math.pow(1 + r, -months))
  }, [apr, base, down, months])
  const totalInterest = Math.max(0, Math.round(payment * months - Math.max(0, base - down)))

  return (
    <div className="space-y-5">
      <h3 className="text-sn-lg font-bold text-[color:var(--text-primary)]">Live EMI / Monthly Payment Calculator</h3>
      <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
        <div className="space-y-4">
          <label className="block text-sn-xs font-semibold text-[color:var(--text-muted)]">
            Select Trim Price
            <select
              className="mt-1 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--text-primary)]"
              value={selected ? trimKey(selected, trims.indexOf(selected)) : ''}
              onChange={(event) => onSelectTrim(event.target.value)}
            >
              {trims.map((trim, index) => (
                <option key={trimKey(trim, index)} value={trimKey(trim, index)}>
                  {trim.name} — {formatMsrp(trim.msrp)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sn-xs text-[color:var(--text-muted)]">
            <span className="flex justify-between font-semibold">
              Down Payment <span className="tabular-nums text-[color:var(--text-primary)]">${down.toLocaleString('en-US')}</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(8000, Math.round(base * 0.4) || 8000)}
              step={250}
              value={down}
              onChange={(event) => setDown(Number(event.target.value))}
              className="mt-1 w-full accent-[color:var(--blue)]"
            />
          </label>
          <label className="block text-sn-xs text-[color:var(--text-muted)]">
            <span className="flex justify-between font-semibold">
              APR % <span className="tabular-nums text-[color:var(--text-primary)]">{apr.toFixed(1)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={18}
              step={0.1}
              value={apr}
              onChange={(event) => setApr(Number(event.target.value))}
              className="mt-1 w-full accent-[color:var(--blue)]"
            />
          </label>
          <div>
            <p className="text-sn-xs font-semibold text-[color:var(--text-muted)]">Loan Term (Months)</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {TERMS.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setMonths(term)}
                  className={cn(
                    'rounded-full px-3 py-1.5 text-sn-xs font-semibold',
                    months === term ? 'bg-[color:var(--blue)] text-white' : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
                  )}
                >
                  {term} mo
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="rounded-[12px] bg-[color:var(--s3)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">Estimated monthly payment</p>
          <p className="mt-1 text-3xl font-bold tabular-nums text-[color:var(--blue)]">
            {base ? `$${Math.round(payment).toLocaleString('en-US')}` : '—'}
            <span className="text-sn-sm font-semibold text-[color:var(--text-muted)]"> / mo</span>
          </p>
          <div className="mt-4 space-y-1 text-sn-xs text-[color:var(--text-secondary)]">
            <p className="flex justify-between">
              <span>Total Interest</span>
              <span className="tabular-nums">{base ? `$${totalInterest.toLocaleString('en-US')}` : '—'}</span>
            </p>
            <p className="flex justify-between">
              <span>Total Cost (incl. down payment)</span>
              <span className="tabular-nums">
                {base ? `$${Math.round(payment * months + down).toLocaleString('en-US')}` : '—'}
              </span>
            </p>
          </div>
          {!selected?.msrp ? <SpecValue value={null} fallback="MSRP unconfirmed" /> : null}
        </div>
      </div>
      <div>
        <h4 className="text-sn-sm font-bold text-[color:var(--text-primary)]">State Paperwork & Closing Checklist</h4>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {CHECKS.map((item) => (
            <label
              key={item}
              className="flex cursor-pointer items-start gap-2 rounded-[12px] border border-[color:var(--line2)] px-3 py-2.5 text-sn-xs text-[color:var(--text-secondary)] hover:bg-[color:var(--s3)]"
            >
              <input
                type="checkbox"
                checked={Boolean(checked[item])}
                onChange={() => setChecked((prev) => ({ ...prev, [item]: !prev[item] }))}
                className="mt-0.5 accent-[color:var(--blue)]"
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </div>
      <p className="text-sn-xs text-[color:var(--text-muted)]">
        Illustration only. Tax, title, destination, and dealer fees are extra. Never present this APR as an approved offer.
      </p>
    </div>
  )
}
