'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authFetch } from '@/lib/api/authFetch'
import { TrendingUp, TrendingDown, Minus, ChevronRight, Info } from 'lucide-react'

interface CCSData {
  overall_ccs: number | null
  price_defense: number
  value_clarity: number
  objection_conf: number
  momentum_close: number
  competitor_conf: number
  session_count: number
  trend: number | null
  message?: string
}

interface SubScoreBarProps {
  label: string
  score: number
  isLowest: boolean
  tooltip: string
}

function SubScoreBar({ label, score, isLowest, tooltip }: SubScoreBarProps) {
  const [hovered, setHovered] = useState(false)
  const color = score >= 75 ? '#22C55E' : score >= 55 ? '#F59E0B' : '#E53935'
  return (
    <div
      className="flex items-center gap-3 group relative cursor-default"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <span className="text-[11px] text-muted-foreground w-[110px] shrink-0 truncate">
        {label}
        {isLowest && (
          <span className="ml-1 inline-block w-1.5 h-1.5 rounded-full bg-amber-400 align-middle" />
        )}
      </span>
      <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--sn-bg-elevated)' }}>
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[11px] font-semibold w-7 text-right" style={{ color }}>
        {score}
      </span>
      {hovered && (
        <div
          className="absolute left-0 -top-8 z-50 px-2 py-1 rounded text-[10px] text-foreground whitespace-nowrap pointer-events-none"
          style={{ background: 'var(--sn-bg-elevated)', border: '1px solid var(--sn-border-md)' }}
        >
          {tooltip}
        </div>
      )}
    </div>
  )
}

function AnimatedNumber({ target, duration = 800 }: { target: number; duration?: number }) {
  const [display, setDisplay] = useState(0)
  const raf = useRef<number | null>(null)

  useEffect(() => {
    const start = performance.now()
    const animate = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.round(eased * target))
      if (progress < 1) raf.current = requestAnimationFrame(animate)
    }
    raf.current = requestAnimationFrame(animate)
    return () => { if (raf.current) cancelAnimationFrame(raf.current) }
  }, [target, duration])

  return <>{display}</>
}

const CCS_COLOR = (score: number) => {
  if (score >= 85) return '#22C55E'
  if (score >= 70) return '#3B82F6'
  if (score >= 50) return '#F59E0B'
  return '#E53935'
}

const SUB_TOOLTIPS: Record<string, string> = {
  price_defense: 'How well you held value before touching price',
  value_clarity: 'Outcome framing vs feature dumping',
  objection_conf: 'Speed & confidence when handling objections',
  momentum_close: 'Did you secure a clear next step?',
  competitor_conf: 'Handled competitor mentions confidently',
}

export function CCSDashboardWidget() {
  const router = useRouter()
  const [data, setData] = useState<CCSData | null>(null)
  const [loading, setLoading] = useState(true)
  const hasFetchedRef = useRef(false)

  useEffect(() => {
    if (hasFetchedRef.current) return
    hasFetchedRef.current = true
    let cancelled = false
    const ac = new AbortController()
    const t = window.setTimeout(() => ac.abort(), 10_000)
    authFetch<CCSData>('/api/confidence/me', { signal: ac.signal })
      .then((r) => {
        if (cancelled) return
        // 404/empty should settle into empty-state card, not endless loading.
        setData(r.data ?? null)
      })
      .finally(() => {
        if (!cancelled) {
          clearTimeout(t)
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
      clearTimeout(t)
      ac.abort()
    }
  }, [])

  if (loading) {
    return (
      <div className="rounded-2xl p-5 sn-skeleton" style={{ height: 220, background: 'var(--sn-bg-card)' }} />
    )
  }

  if (!data || data.overall_ccs === null) {
    return (
      <div
        className="rounded-2xl p-6 flex flex-col items-center justify-center text-center gap-3"
        style={{ background: 'var(--sn-bg-card)', border: '1px solid var(--sn-border)' }}
      >
        <div
          className="w-16 h-16 rounded-full flex items-center justify-center"
          style={{ background: 'var(--sn-bg-elevated)' }}
        >
          <span className="text-2xl">🎯</span>
        </div>
        <p className="text-sm font-semibold text-foreground">Call Confidence Score</p>
        <p className="text-xs text-muted-foreground max-w-[180px]">
          {data?.message || 'Complete your first practice call to unlock your score.'}
        </p>
        <button
          onClick={() => router.push('/training')}
          className="mt-1 px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all hover:-translate-y-0.5 active:scale-95"
          style={{ background: 'var(--sn-red)' }}
        >
          Start a Call →
        </button>
      </div>
    )
  }

  const score = data.overall_ccs
  const color = CCS_COLOR(score)
  const RADIUS = 44
  const STROKE = 7
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS
  const offset = CIRCUMFERENCE * (1 - score / 100)

  const subs = [
    { key: 'price_defense', label: 'Price Defense', score: data.price_defense },
    { key: 'value_clarity', label: 'Value Clarity', score: data.value_clarity },
    { key: 'objection_conf', label: 'Objection Speed', score: data.objection_conf },
    { key: 'momentum_close', label: 'Deal Momentum', score: data.momentum_close },
    { key: 'competitor_conf', label: 'Competitor Edge', score: data.competitor_conf },
  ]
  const lowestKey = subs.reduce((a, b) => (a.score < b.score ? a : b)).key

  const trend = data.trend
  const TrendIcon = trend == null ? Minus : trend > 0 ? TrendingUp : TrendingDown
  const trendColor = trend == null ? 'var(--sn-text-3)' : trend > 0 ? '#22C55E' : '#E53935'

  return (
    <div
      className="rounded-2xl p-5 card-interactive cursor-pointer"
      style={{ background: 'var(--sn-bg-card)', border: '1px solid var(--sn-border)' }}
      onClick={() => router.push('/analytics/confidence')}
    >
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Call Confidence Score
          </p>
          <p className="text-[10px] text-muted-foreground mt-0.5">
            Rolling {data.session_count}-call average
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground" />
      </div>

      {/* Gauge + sub-scores */}
      <div className="flex items-start gap-5">
        {/* Circular gauge */}
        <div className="relative shrink-0">
          <svg width="108" height="108" className="-rotate-90">
            {/* Track */}
            <circle
              cx="54" cy="54" r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              stroke="var(--sn-bg-elevated)"
            />
            {/* Fill */}
            <circle
              cx="54" cy="54" r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              stroke={color}
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={offset}
              className="ccs-ring-circle"
              style={{
                '--ring-circumference': CIRCUMFERENCE,
                '--ring-offset': offset,
              } as React.CSSProperties}
            />
          </svg>
          {/* Center number */}
          <div className="absolute inset-0 flex flex-col items-center justify-center rotate-0">
            <span
              className="text-[28px] font-black leading-none ccs-number"
              style={{ color }}
            >
              <AnimatedNumber target={score} />
            </span>
            <span className="text-[9px] text-muted-foreground mt-0.5">CCS</span>
          </div>
        </div>

        {/* Sub-score bars */}
        <div className="flex-1 flex flex-col gap-1.5 pt-1">
          {subs.map(s => (
            <SubScoreBar
              key={s.key}
              label={s.label}
              score={s.score}
              isLowest={s.key === lowestKey}
              tooltip={SUB_TOOLTIPS[s.key] || ''}
            />
          ))}
        </div>
      </div>

      {/* Trend */}
      {trend !== null && (
        <div className="mt-3 flex items-center gap-1.5">
          <TrendIcon className="w-3.5 h-3.5" style={{ color: trendColor }} />
          <span className="text-[11px]" style={{ color: trendColor }}>
            {trend > 0 ? `+${trend}` : trend} vs last period
          </span>
        </div>
      )}
    </div>
  )
}
