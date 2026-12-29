'use client'

import { SpecValue } from '@/components/course-player/VerifyBadge'
import { formatMsrp } from '@/lib/course/vehicleStudio'
import type { LabProps } from '@/components/course-player/labs/labTypes'

export function YoyCompareLab({ blueprint }: LabProps) {
  const compare = blueprint.yearCompare
  const se = blueprint.trims?.find((trim) => /se/i.test(trim.name) && !/sport/i.test(trim.name))
  const sport = blueprint.trims?.find((trim) => /sport hybrid/i.test(trim.name))
  const lx = blueprint.trims?.[0]
  const cards = [
    se
      ? { kicker: 'SE trim wheels', value: se.wheels || 'Confirm on sticker' }
      : null,
    {
      kicker: 'Sport Hybrid exterior',
      value: compare?.lineupChanges.find((item) => /sport hybrid/i.test(item.title))?.title || 'Confirm year changes on this VIN',
    },
    lx ? { kicker: `${lx.name} starting MSRP`, value: `${formatMsrp(lx.msrp)}${lx.priorMsrp ? ` (${formatMsrp(lx.priorMsrp)} vs ${compare?.priorYear || 'prior'})` : ''}` } : null,
    {
      kicker: 'Core powertrains',
      value: sport && lx ? `${lx.powertrain?.split('/')[0] || 'Turbo'} / ${sport.powertrain?.split('/')[0] || 'Hybrid'}` : 'Confirm powertrain on sticker',
    },
  ].filter(Boolean) as { kicker: string; value: string }[]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sn-lg font-bold text-[color:var(--text-primary)]">
            {compare ? `${compare.priorYear} vs. ${compare.currentYear} Quick Compare` : 'Year compare'}
          </h3>
          <p className="mt-1 text-sn-sm text-[color:var(--text-secondary)]">
            Toggle the facts that changed for showroom conversations.
          </p>
        </div>
        {compare ? (
          <div className="flex rounded-full bg-[color:var(--s3)] p-1 text-sn-xs font-semibold">
            <span className="rounded-full px-3 py-1 text-[color:var(--text-muted)]">{compare.priorYear} {blueprint.model || 'Prior'}</span>
            <span className="rounded-full bg-[color:var(--s1)] px-3 py-1 text-[color:var(--blue)]">{compare.currentYear} {blueprint.model || 'Current'}</span>
          </div>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {cards.map((card) => (
          <div key={card.kicker} className="rounded-[12px] bg-[color:var(--s3)] px-3 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--text-muted)]">{card.kicker}</p>
            <p className="mt-1 text-sn-sm font-semibold text-[color:var(--text-primary)]">{card.value}</p>
          </div>
        ))}
      </div>
      {!compare?.lineupChanges?.length ? (
        <p className="text-sn-sm text-[color:var(--text-secondary)]">
          No verified lineup deltas. <SpecValue value={null} fallback="Changes unconfirmed" />
        </p>
      ) : null}
    </div>
  )
}
