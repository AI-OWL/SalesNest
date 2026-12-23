'use client'

import { useMemo, useState } from 'react'
import type { PhotoAngle, VisualExplorer } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'

const ANGLES: { id: PhotoAngle; label: string }[] = [
  { id: 'exterior', label: 'Exterior' },
  { id: 'interior', label: 'Interior' },
  { id: 'detail', label: 'Detail' },
  { id: 'engine', label: 'Engine' },
]

export function PhotoExplorerTab({ explorer }: { explorer?: VisualExplorer | null }) {
  const [angle, setAngle] = useState<PhotoAngle>('exterior')
  const [failed, setFailed] = useState(false)
  const src = useMemo(() => {
    if (!explorer) return null
    if (angle === 'interior') return explorer.interiorUrl
    if (angle === 'detail') return explorer.detailUrl
    if (angle === 'engine') return explorer.engineUrl
    return explorer.exteriorUrl
  }, [angle, explorer])
  const pins = useMemo(() => {
    const all = explorer?.hotspots ?? []
    const angled = all.filter((pin) => pin.angle)
    if (!angled.length) return all
    return angled.filter((pin) => pin.angle === angle)
  }, [angle, explorer])
  const [activeId, setActiveId] = useState<string | null>(pins[0]?.id ?? null)
  const active = pins.find((h) => h.id === activeId) ?? pins[0] ?? null
  const fallback =
    explorer?.vinFallback ||
    'Photo unavailable — verify on physical unit / Monroney label.'
  const visibleAngles = ANGLES.filter((item) => {
    if (!explorer) return item.id === 'exterior'
    if (item.id === 'interior') return Boolean(explorer.interiorUrl)
    if (item.id === 'detail') return Boolean(explorer.detailUrl)
    if (item.id === 'engine') return Boolean(explorer.engineUrl)
    return Boolean(explorer.exteriorUrl)
  })

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-sn-xs text-[color:var(--t2)]">
        Verify the VIN and window sticker on the physical unit before quoting equipment or price.
        {explorer?.caption ? ` ${explorer.caption}` : ''}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {visibleAngles.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setAngle(item.id)
              setFailed(false)
              setActiveId(null)
            }}
            className={cn(
              'rounded-md px-3 py-1.5 text-sn-xs font-semibold',
              angle === item.id
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      {!src || failed ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
            Photo unavailable — verify on physical unit / Monroney label
          </p>
          <p className="mt-2 text-sn-sm text-[color:var(--t2)]">{fallback}</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s3)]">
          {/* Real photography only — never a drawn vehicle. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={`${angle} vehicle photograph`}
            className="block max-h-[420px] w-full object-contain"
            onError={() => setFailed(true)}
          />
          {pins.map((pin) => (
            <button
              key={pin.id}
              type="button"
              aria-label={pin.label}
              onClick={() => setActiveId(pin.id)}
              className={cn(
                'absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--s1)] shadow',
                active?.id === pin.id ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--t1)] hover:bg-[color:var(--blue)]',
              )}
              style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
            />
          ))}
        </div>
      )}
      {active ? (
        <div className="rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{active.label}</p>
          <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{active.benefit}</p>
          {active.policyRef ? (
            <span className="mt-2 inline-flex rounded-md bg-[color:var(--bt)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)]">
              {active.policyRef}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
