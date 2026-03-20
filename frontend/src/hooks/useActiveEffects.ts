'use client'

import { useState, useEffect, useRef } from 'react'
import type { ActiveEffect } from './useShop'

export function useActiveEffects(effects: ActiveEffect[]) {
  const [timers, setTimers] = useState<Record<string, number>>({})
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    const tick = () => {
      const now = Date.now()
      const updated: Record<string, number> = {}
      effects.forEach((e) => {
        const remaining = Math.max(0, Math.floor((new Date(e.expires_at).getTime() - now) / 1000))
        updated[e.powerup_id] = remaining
      })
      setTimers(updated)
    }

    tick()
    intervalRef.current = setInterval(tick, 1000)
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [effects])

  const formatTime = (seconds: number): string => {
    if (seconds <= 0) return 'Expiring...'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    if (h > 0) return `${h}h ${m}m remaining`
    if (m > 0) return `${m}m ${s}s remaining`
    return `${s}s remaining`
  }

  const formatShort = (seconds: number): string => {
    if (seconds <= 0) return '0s'
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    if (h > 0) return `${h}h ${m}m`
    if (m > 0) return `${m}m ${s}s`
    return `${s}s`
  }

  return { timers, formatTime, formatShort }
}
