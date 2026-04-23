'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: string | number
  icon?: ReactNode
  change?: string
  color?: string
  suffix?: string
  animate?: boolean
}

export function StatCard({ label, value, icon, change, color, suffix, animate = true }: StatCardProps) {
  const numValue = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.]/g, ''))
  const isNumeric = !isNaN(numValue) && animate
  const [display, setDisplay] = useState(isNumeric ? 0 : value)
  const mounted = useRef(false)

  useEffect(() => {
    if (!isNumeric) { setDisplay(value); return }
    if (mounted.current) return
    mounted.current = true

    const duration = 600
    const start = 0
    const step = numValue / (duration / 16)
    let current = start
    const timer = setInterval(() => {
      current += step
      if (current >= numValue) { current = numValue; clearInterval(timer) }
      setDisplay(Math.round(current))
    }, 16)
    return () => clearInterval(timer)
  }, [numValue, isNumeric, value])

  return (
    <div className="flex flex-col gap-1.5 p-4 rounded-xl"
      style={{ background: 'var(--sn-bg-elevated)' }}>
      {icon && (
        <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-1"
          style={{ background: color ? `${color}22` : 'hsl(var(--muted))', color: color ?? 'var(--sn-text-2)' }}>
          {icon}
        </div>
      )}
      <p className="stat-value" style={{ color: color }}>
        {display}{suffix}
      </p>
      <p className="stat-label">{label}</p>
      {change && (
        <p className="text-[11px] font-medium"
          style={{
            color: change.startsWith('+')
              ? 'var(--sn-green)'
              : change.startsWith('-')
                ? 'var(--sn-chart-negative)'
                : 'var(--sn-text-3)',
          }}>
          {change}
        </p>
      )}
    </div>
  )
}
