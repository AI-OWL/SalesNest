'use client'

import dynamic from 'next/dynamic'
import { useMemo, useState } from 'react'
import type { PhotoAngle, VisualExplorer } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'
import type { CameraPreset } from '@/components/course-player/Product3DCanvasInner'

const Inner = dynamic(() => import('@/components/course-player/Product3DCanvasInner'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center text-sn-sm text-[color:var(--text-muted)]">Loading vehicle…</div>
  ),
})

const PRESETS: { id: CameraPreset; label: string; angle: PhotoAngle }[] = [
  { id: 'front', label: 'Front', angle: 'exterior' },
  { id: 'side', label: 'Side', angle: 'exterior' },
  { id: 'rear', label: 'Rear', angle: 'detail' },
  { id: 'wheel', label: 'Wheel', angle: 'detail' },
  { id: 'interior', label: 'Interior', angle: 'interior' },
]

const SWATCHES = [
  { id: 'silver', label: 'Silver', color: '#c5c9ce' },
  { id: 'black', label: 'Black', color: '#1f2328' },
  { id: 'blue', label: 'Blue', color: '#3b6ea5' },
  { id: 'white', label: 'White', color: '#f4f5f7' },
]

function photoFor(explorer: VisualExplorer | null | undefined, angle: PhotoAngle): string | null {
  if (!explorer) return null
  if (angle === 'interior') return explorer.interiorUrl || null
  if (angle === 'detail') return explorer.detailUrl || explorer.exteriorUrl || null
  if (angle === 'engine') return explorer.engineUrl || null
  return explorer.exteriorUrl || null
}

function ChassisFallback({ label }: { label: string }) {
  return (
    <div className="flex h-56 flex-col items-center justify-center gap-3 rounded-[14px] bg-[color:var(--s3)] px-4">
      <svg viewBox="0 0 320 120" className="h-24 w-full max-w-sm text-[color:var(--text-muted)]" aria-hidden>
        <path
          d="M28 78c8-22 28-38 62-42h92c28 2 52 16 70 38l18 8v16H28V86z"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
        />
        <circle cx="86" cy="96" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="236" cy="96" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
      <p className="text-center text-sn-xs text-[color:var(--text-secondary)]">{label}</p>
    </div>
  )
}

export function Product3DCanvas({
  glbUrl,
  explorer,
  vehicleLabel,
  compact = false,
}: {
  glbUrl?: string | null
  explorer?: VisualExplorer | null
  vehicleLabel: string
  compact?: boolean
}) {
  const [preset, setPreset] = useState<CameraPreset>('front')
  const [paint, setPaint] = useState(SWATCHES[0].color)
  const [resetKey, setResetKey] = useState(0)
  const [hotspot, setHotspot] = useState<string | null>(null)
  const [failed3d, setFailed3d] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const angle = PRESETS.find((item) => item.id === preset)?.angle || 'exterior'
  const photo = photoFor(explorer, angle)
  const pins = useMemo(() => {
    const all = explorer?.hotspots || []
    const angled = all.filter((pin) => !pin.angle || pin.angle === angle)
    return angled.length ? angled : all
  }, [angle, explorer])
  const use3d = Boolean(glbUrl) && !failed3d
  const usePhoto = !use3d && Boolean(photo) && !photoFailed

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setPreset(item.id)}
            className={cn(
              'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
              preset === item.id
                ? 'bg-[color:var(--accent-soft)] text-[color:var(--accent)]'
                : 'text-[color:var(--text-muted)] hover:bg-[color:var(--s3)] hover:text-[color:var(--text-primary)]',
            )}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setResetKey((value) => value + 1)}
          className="ml-auto rounded-md px-2.5 py-1.5 text-sn-xs font-semibold text-[color:var(--text-secondary)] hover:bg-[color:var(--s3)]"
        >
          Reset view
        </button>
      </div>
      {compact ? null : (
        <div className="flex flex-wrap gap-2">
          {SWATCHES.map((swatch) => (
            <button
              key={swatch.id}
              type="button"
              aria-label={`${swatch.label} paint`}
              onClick={() => setPaint(swatch.color)}
              className={cn(
                'size-6 rounded-full border border-[color:var(--border-subtle)]',
                paint === swatch.color ? 'ring-2 ring-[color:var(--accent)]/40' : 'hover:scale-105',
              )}
              style={{ background: swatch.color }}
            />
          ))}
        </div>
      )}
      <div className="relative overflow-hidden rounded-[14px] border border-[color:var(--border-subtle)] bg-[color:var(--s3)]">
        {use3d && glbUrl ? (
          <div className={compact ? 'h-56' : 'h-72'}>
            <Inner
              url={glbUrl}
              paint={paint}
              preset={preset}
              resetKey={resetKey}
              hotspot={hotspot}
              onHotspot={setHotspot}
              onFail={() => setFailed3d(true)}
            />
          </div>
        ) : usePhoto && photo ? (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt={`${vehicleLabel} ${preset} view`}
              className={cn('w-full object-cover', compact ? 'h-56' : 'h-72')}
              onError={() => setPhotoFailed(true)}
            />
            {pins.map((pin) => (
              <button
                key={pin.id}
                type="button"
                aria-label={pin.label}
                onClick={() => setHotspot(pin.id)}
                className="absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[color:var(--accent)] shadow"
                style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
              />
            ))}
          </div>
        ) : (
          <ChassisFallback label={explorer?.vinFallback || 'Photo unavailable. Confirm this unit on the lot.'} />
        )}
      </div>
      {hotspot ? (
        <p className="rounded-[10px] bg-[color:var(--s3)] px-3 py-2 text-sn-sm text-[color:var(--text-secondary)]">
          {(explorer?.hotspots || []).find((pin) => pin.id === hotspot)?.benefit || hotspot}
        </p>
      ) : compact ? null : (
        <p className="text-sn-xs text-[color:var(--text-muted)]">Tap a view, then confirm equipment on this VIN.</p>
      )}
    </div>
  )
}
