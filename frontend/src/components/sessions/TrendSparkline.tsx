'use client'

import { cn } from '@/lib/utils'
import { getScoreColor } from './scoreColor'

type TrendSparklineProps = {
  values: number[]
  /** Latest score — drives accent colour */
  latestScore: number
}

export function TrendSparkline({ values, latestScore }: TrendSparklineProps) {
  const series = values.length ? values.slice(-5) : [0, 0, 0, 0, 0]
  const numeric = series.map((v) => Math.max(0, v))
  const max = Math.max(1, ...numeric)
  const noSignal = numeric.every((v) => v <= 0)
  const h = 22
  const barW = 'w-[3px]'

  if (noSignal) {
    return (
      <div
        className="flex h-6 w-[52px] items-end justify-between gap-1"
        role="img"
        aria-label="No trend data yet"
      >
        {numeric.map((_, i) => (
          <div
            key={i}
            className={cn(barW, 'rounded-sm bg-muted-foreground/22')}
            style={{ height: 5 }}
          />
        ))}
      </div>
    )
  }

  const accent = latestScore <= 0 ? 'rgb(100 116 139)' : getScoreColor(latestScore)

  return (
    <div
      className="flex h-6 w-[52px] items-end justify-between gap-1"
      role="img"
      aria-label="Score trend last five sessions"
    >
      {numeric.map((v, i) => {
        const pct = v / max
        const barH = Math.max(5, Math.round(pct * h))
        const isLatest = i === numeric.length - 1
        const opacity = isLatest ? 1 : 0.28 + (i / (numeric.length - 1 || 1)) * 0.32
        return (
          <div
            key={i}
            className={cn(barW, 'rounded-sm transition-[height,opacity] duration-200')}
            style={{
              height: barH,
              backgroundColor: accent,
              opacity,
            }}
          />
        )
      })}
    </div>
  )
}
