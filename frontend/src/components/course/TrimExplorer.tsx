'use client'

import { useMemo, useState } from 'react'
import type { CourseBlueprint, VehicleTrim } from '@/types/course-blueprint'
import { formatMsrp, msrpDelta, trimKey } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'

type StudioView = 'trim' | 'year' | 'lineup'

const VIEWS: { id: StudioView; label: string }[] = [
  { id: 'trim', label: 'This trim' },
  { id: 'year', label: 'Vs last year' },
  { id: 'lineup', label: 'What’s new' },
]

function Fact({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-[10px] bg-[color:var(--s3)] px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{label}</p>
      <p className="mt-0.5 text-sn-sm font-semibold text-[color:var(--t1)]">{value || 'Confirm on sticker'}</p>
    </div>
  )
}

function CompareRow({
  label,
  prior,
  current,
}: {
  label: string
  prior?: string | null
  current?: string | null
}) {
  const changed = Boolean(prior && current && prior !== current)
  return (
    <div className="grid grid-cols-[88px_1fr_1fr] gap-2 border-b border-[color:var(--line2)] py-2 last:border-b-0">
      <p className="text-sn-xs font-semibold text-[color:var(--t3)]">{label}</p>
      <p className="text-sn-xs text-[color:var(--t2)]">{prior || '—'}</p>
      <p className={cn('text-sn-xs', changed ? 'font-semibold text-[color:var(--t1)]' : 'text-[color:var(--t2)]')}>
        {current || '—'}
        {changed ? <span className="ml-1 text-[color:var(--blue)]">Changed</span> : null}
      </p>
    </div>
  )
}

export function TrimExplorer({ blueprint }: { blueprint: CourseBlueprint }) {
  const trims = useMemo(() => blueprint.trims || [], [blueprint.trims])
  const yearCompare = blueprint.yearCompare
  const [selectedKey, setSelectedKey] = useState(() => trimKey(trims[0] || { name: 'LX' }, 0))
  const [view, setView] = useState<StudioView>('trim')
  const [compareKey, setCompareKey] = useState<string | null>(null)

  const selectedIndex = Math.max(
    0,
    trims.findIndex((trim, index) => trimKey(trim, index) === selectedKey),
  )
  const selected = trims[selectedIndex]
  const previous = selectedIndex > 0 ? trims[selectedIndex - 1] : null
  const compareTrim = useMemo(() => {
    if (!compareKey) return previous
    return trims.find((trim, index) => trimKey(trim, index) === compareKey) || previous
  }, [compareKey, previous, trims])

  if (blueprint.status === 'upcoming_unverified' || !trims.length) {
    return (
      <section className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Trim lineup</h2>
        <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Official trims for this model are not published. Do not invent MSRP, MPG, or equipment.
          Verify OEM/VIN before quoting.
        </p>
      </section>
    )
  }

  if (!selected) return null

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sn-sm font-semibold text-[color:var(--t1)]">Choose a trim</h2>
          <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">
            Select one to see equipment, the customer line, and last year’s changes.
          </p>
        </div>
        <p className="text-sn-xs text-[color:var(--t3)]">MSRP excludes destination and fees</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {trims.map((trim, index) => {
          const key = trimKey(trim, index)
          const active = key === trimKey(selected, selectedIndex)
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSelectedKey(key)
                setCompareKey(null)
              }}
              className={cn(
                'min-w-[132px] shrink-0 rounded-[12px] border px-3 py-2 text-left transition-colors hover:bg-[color:var(--s3)]',
                active
                  ? 'border-[color:var(--bb)] bg-[color:var(--bt)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
              )}
            >
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{trim.name}</p>
              <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">{formatMsrp(trim.msrp)}</p>
              <p className="text-[11px] text-[color:var(--t3)]">{trim.mpg ? `${trim.mpg} MPG` : 'MPG on sticker'}</p>
            </button>
          )
        })}
      </div>

      <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              Selected trim
            </p>
            <h3 className="mt-1 text-sn-base font-semibold text-[color:var(--t1)]">{selected.name}</h3>
            <p className="mt-1 max-w-2xl text-sn-sm text-[color:var(--t2)]">{selected.notes}</p>
          </div>
          <div className="text-right">
            <p className="text-sn-base font-semibold tabular-nums text-[color:var(--t1)]">
              {formatMsrp(selected.msrp)}
            </p>
            <p className="text-sn-xs text-[color:var(--t3)]">
              {msrpDelta(selected.msrp, selected.priorMsrp) || 'MSRP'}
            </p>
          </div>
        </div>

        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Fact label="Powertrain" value={selected.powertrain} />
          <Fact label="EPA city / hwy / comb" value={selected.mpg} />
          <Fact label="Seats / wheels" value={[selected.seating, selected.wheels].filter(Boolean).join(' · ')} />
          <Fact label="Screen" value={selected.screen} />
        </div>

        <div className="mt-4 flex flex-wrap gap-1">
          {VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={cn(
                'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                view === item.id
                  ? 'bg-[color:var(--s3)] text-[color:var(--t1)]'
                  : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
              )}
            >
              {item.id === 'year' && yearCompare ? `Vs ${yearCompare.priorYear}` : item.label}
            </button>
          ))}
        </div>

        {view === 'trim' ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                What this trim includes
              </p>
              <ul className="mt-2 space-y-1.5">
                {(selected.features || []).map((feature) => (
                  <li key={feature} className="text-sn-sm text-[color:var(--t2)]">
                    {feature}
                  </li>
                ))}
              </ul>
              {(selected.notIncluded || []).length ? (
                <>
                  <p className="mt-4 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                    Do not promise
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {selected.notIncluded?.map((item) => (
                      <li key={item} className="text-sn-sm text-[color:var(--t2)]">
                        {item}
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </div>
            <div className="space-y-3">
              <div className="rounded-[12px] bg-[color:var(--s3)] p-3">
                <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  Say this to the customer
                </p>
                <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t1)]">
                  {selected.sayThis || selected.notes}
                </p>
              </div>
              {previous ? (
                <div>
                  <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                    Step up from {previous.name}
                  </p>
                  <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                    {formatMsrp(previous.msrp)} → {formatMsrp(selected.msrp)}
                    {typeof previous.msrp === 'number' && typeof selected.msrp === 'number'
                      ? ` · +$${(selected.msrp - previous.msrp).toLocaleString('en-US')}`
                      : ''}
                  </p>
                  <label className="mt-2 block text-sn-xs text-[color:var(--t3)]">
                    Compare with another trim
                    <select
                      className="mt-1 h-9 w-full rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 text-sn-sm text-[color:var(--t1)]"
                      value={compareTrim ? trimKey(compareTrim, trims.indexOf(compareTrim)) : ''}
                      onChange={(event) => setCompareKey(event.target.value)}
                    >
                      {trims
                        .filter((trim, index) => trimKey(trim, index) !== trimKey(selected, selectedIndex))
                        .map((trim) => (
                          <option key={trimKey(trim, trims.indexOf(trim))} value={trimKey(trim, trims.indexOf(trim))}>
                            {trim.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {compareTrim ? <TrimDiff from={compareTrim} to={selected} /> : null}
                </div>
              ) : (
                <p className="text-sn-sm text-[color:var(--t2)]">
                  This is the starting trim in the published lineup. Select the next trim to see what the step-up adds.
                </p>
              )}
            </div>
          </div>
        ) : null}

        {view === 'year' ? (
          <div className="mt-4">
            {yearCompare && selected.priorMsrp ? (
              <>
                <div className="mb-2 grid grid-cols-[88px_1fr_1fr] gap-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  <span />
                  <span>{yearCompare.priorYear}</span>
                  <span>{yearCompare.currentYear}</span>
                </div>
                <CompareRow label="MSRP" prior={formatMsrp(selected.priorMsrp)} current={formatMsrp(selected.msrp)} />
                <CompareRow label="MPG" prior={selected.priorMpg} current={selected.mpg} />
                <CompareRow label="Wheels" prior={selected.priorWheels} current={selected.wheels} />
                <CompareRow label="Screen" prior={selected.priorScreen} current={selected.screen} />
                <ul className="mt-3 space-y-1.5">
                  {(selected.yearChanges || []).map((change) => (
                    <li key={change} className="text-sn-sm text-[color:var(--t2)]">
                      {change}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
                  Tell the customer what changed, then confirm this VIN. Do not invent incentives or APR.
                </p>
              </>
            ) : (
              <p className="text-sn-sm text-[color:var(--t2)]">
                Prior-year specs are not verified for this model. Do not quote last year’s numbers as current.
              </p>
            )}
          </div>
        ) : null}

        {view === 'lineup' ? (
          <div className="mt-4 space-y-2">
            {yearCompare?.lineupChanges?.length ? (
              yearCompare.lineupChanges.map((change) => (
                <div key={change.title} className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{change.title}</p>
                    {change.appliesTo ? (
                      <p className="text-[11px] text-[color:var(--t3)]">{change.appliesTo}</p>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{change.detail}</p>
                </div>
              ))
            ) : (
              <p className="text-sn-sm text-[color:var(--t2)]">
                Year-over-year changes are unpublished. Verify OEM before telling a customer what is new.
              </p>
            )}
          </div>
        ) : null}
      </div>
    </section>
  )
}

function TrimDiff({ from, to }: { from: VehicleTrim; to: VehicleTrim }) {
  const rows = [
    ['Powertrain', from.powertrain, to.powertrain],
    ['MPG', from.mpg, to.mpg],
    ['Seats', from.seating, to.seating],
    ['Wheels', from.wheels, to.wheels],
    ['Screen', from.screen, to.screen],
  ] as const
  return (
    <div className="mt-3 rounded-[12px] border border-[color:var(--line2)] p-3">
      <div className="mb-1 grid grid-cols-[88px_1fr_1fr] gap-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
        <span />
        <span>{from.name}</span>
        <span>{to.name}</span>
      </div>
      {rows.map(([label, left, right]) => (
        <CompareRow key={label} label={label} prior={left} current={right} />
      ))}
    </div>
  )
}
