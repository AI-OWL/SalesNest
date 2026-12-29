'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ChevronLeft, ChevronRight, Expand } from 'lucide-react'
import type { ModelStudio, StudioColor, StudioView } from '@/lib/course/modelStudio'
import { colorsForTrim, rotationViews } from '@/lib/course/modelStudio'
import { cn } from '@/lib/utils'

export function Color360Viewer({
  studio,
  trimId,
  compact = false,
  onOpen,
}: {
  studio: ModelStudio
  trimId: string | null
  compact?: boolean
  onOpen?: () => void
}) {
  const colors = useMemo(() => colorsForTrim(studio, trimId), [studio, trimId])
  const [colorId, setColorId] = useState<string | null>(colors[0]?.id || null)
  const views = useMemo(() => rotationViews(studio, colorId), [colorId, studio])
  const [viewIndex, setViewIndex] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<{ x: number; moved: boolean; lastStep: number } | null>(null)

  useEffect(() => {
    if (!colors.length) {
      setColorId(null)
      return
    }
    if (!colorId || !colors.some((item) => item.id === colorId)) {
      setColorId(colors[0].id)
      setViewIndex(0)
    }
  }, [colorId, colors])

  useEffect(() => {
    setViewIndex(0)
  }, [colorId])

  const view = views[Math.min(viewIndex, Math.max(views.length - 1, 0))] as StudioView | undefined
  const color = colors.find((item) => item.id === colorId) as StudioColor | undefined
  const height = compact ? 'h-56' : 'h-[min(28rem,62vh)]'
  const colorHasPhotos = Boolean(color && studio.views.some((item) => item.colorId === color.id))

  const step = (delta: number) => {
    if (views.length < 2) return
    setViewIndex((current) => (current + delta + views.length) % views.length)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, moved: false, lastStep: event.clientX }
    setDragging(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const fromStart = event.clientX - drag.current.x
    if (Math.abs(fromStart) > 6) drag.current.moved = true
    const delta = event.clientX - drag.current.lastStep
    if (Math.abs(delta) >= 28) {
      const frames = Math.trunc(delta / 28)
      step(frames < 0 ? Math.abs(frames) : -frames)
      drag.current.lastStep += frames * 28
    }
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    drag.current = null
    setDragging(false)
  }

  return (
    <div className="space-y-3">
      {colors.length ? (
        <div className="flex flex-wrap items-center gap-2">
          {colors.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.name}
              title={item.name}
              onClick={() => {
                setColorId(item.id)
                setViewIndex(0)
              }}
              className={cn(
                'size-7 rounded-full border border-[color:var(--line2)]',
                colorId === item.id ? 'ring-2 ring-[color:var(--blue)] ring-offset-2 ring-offset-[color:var(--s1)]' : 'hover:scale-105',
              )}
              style={{ background: item.hex }}
            />
          ))}
          {color ? (
            <p className="text-sn-xs text-[color:var(--text-secondary)]">
              {color.name}
              {color.premium ? ' · premium color' : ''}
            </p>
          ) : null}
        </div>
      ) : null}

      <div
        className={cn(
          'relative overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s3)] select-none touch-none',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
          height,
        )}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        role="img"
        aria-label={`${studio.vehicleLabel} view ${viewIndex + 1} of ${Math.max(views.length, 1)}. Drag to change the angle.`}
      >
        {view ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={view.src}
            alt={`${studio.vehicleLabel} ${view.label}`}
            draggable={false}
            className="pointer-events-none h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-4 text-center text-sn-sm text-[color:var(--text-secondary)]">
            Photo unavailable. Confirm this unit on the lot.
          </div>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/55 to-transparent px-3 py-2">
          <p className="text-sn-xs font-semibold text-white">
            {views.length > 1 ? 'Drag left or right to rotate through the views' : 'Confirm this unit on the lot'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Previous view"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => step(-1)}
          className="absolute left-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Next view"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => step(1)}
          className="absolute right-2 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/50"
        >
          <ChevronRight className="size-4" />
        </button>
        {onOpen ? (
          <button
            type="button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={onOpen}
            className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md bg-[color:var(--s1)]/90 px-2 py-1 text-[11px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s1)]"
          >
            <Expand className="size-3.5" />
            Open 360
          </button>
        ) : null}
      </div>
      {views.length > 1 ? (
        <div className="flex justify-center gap-1.5">
          {views.map((item, index) => (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              onClick={() => setViewIndex(index)}
              className={cn('h-1.5 rounded-full', index === viewIndex ? 'w-5 bg-[color:var(--blue)]' : 'w-1.5 bg-[color:var(--s4)]')}
            />
          ))}
        </div>
      ) : null}
      {view ? <p className="text-sn-xs leading-relaxed text-[color:var(--text-secondary)]">{view.caption}</p> : null}
      {color && !colorHasPhotos ? (
        <p className="text-sn-xs text-[color:var(--a)]">
          Official photos for {color.name} are not in this gallery. Drag still rotates through published angles. Confirm this paint on the lot.
        </p>
      ) : null}
    </div>
  )
}
