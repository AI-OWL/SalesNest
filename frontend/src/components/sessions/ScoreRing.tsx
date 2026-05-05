'use client'

import { useEffect, useState } from 'react'
import { getScoreColor } from './scoreColor'

type ScoreRingProps = {
  score: number
  size?: number
}

export function ScoreRing({ score, size = 36 }: ScoreRingProps) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])

  const clamped = Math.max(0, Math.min(100, score))
  const r = size / 2 - 3
  const circumference = 2 * Math.PI * r
  const strokeDashoffset = mounted
    ? circumference - (clamped / 100) * circumference
    : circumference
  const color = getScoreColor(clamped)

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="text-[color:var(--line2)]"
      aria-hidden
    >
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={3}
        strokeDasharray={circumference}
        strokeDashoffset={strokeDashoffset}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.8s ease' }}
      />
    </svg>
  )
}
