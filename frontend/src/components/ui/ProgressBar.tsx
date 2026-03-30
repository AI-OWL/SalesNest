'use client'

import { useEffect, useRef, useState } from 'react'

interface ProgressBarProps {
  value: number       // 0-100
  color?: string
  height?: number
  animated?: boolean
  label?: string
  showValue?: boolean
  className?: string
  /** Flat 3px radius (e.g. XP bar) instead of pill */
  squareTrack?: boolean
}

export function ProgressBar({
  value,
  color = 'var(--sn-red)',
  height = 6,
  animated = true,
  label,
  showValue = false,
  className = '',
  squareTrack = false,
}: ProgressBarProps) {
  const [width, setWidth] = useState(0)
  const mounted = useRef(false)

  useEffect(() => {
    if (!animated) { setWidth(value); return }
    // Defer to next frame so CSS transition fires
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        mounted.current = true
        setWidth(Math.min(100, Math.max(0, value)))
      })
    })
    return () => cancelAnimationFrame(id)
  }, [value, animated])

  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="flex items-center justify-between mb-1.5">
          {label && <span className="text-xs text-muted-foreground">{label}</span>}
          {showValue && <span className="text-xs font-medium text-foreground">{Math.round(value)}%</span>}
        </div>
      )}
      <div
        className={squareTrack ? 'w-full overflow-hidden rounded-[3px]' : 'w-full rounded-full overflow-hidden'}
        style={{ height, background: 'var(--sn-bg-elevated)' }}
      >
        <div
          className={squareTrack ? 'h-full rounded-[3px]' : 'h-full rounded-full'}
          style={{
            width: `${width}%`,
            background: color,
            transition: animated ? 'width 800ms cubic-bezier(0.4,0,0.2,1)' : 'none',
          }}
        />
      </div>
    </div>
  )
}
