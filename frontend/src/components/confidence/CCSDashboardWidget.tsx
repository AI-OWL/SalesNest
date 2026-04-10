'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authFetch } from '@/lib/api/authFetch'
import { TrendingUp, TrendingDown, Minus, ChevronRight, Info, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DASHBOARD_CARD_HEADER_CLASS } from '@/lib/dashboardCardChrome'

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
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full transition-all duration-700 ease-out"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-[11px] font-semibold w-7 text-right" style={{ color }}>
        {score}
      </span>
      {hovered && (
        <div className="pointer-events-none absolute left-0 -top-8 z-50 whitespace-nowrap rounded border border-border bg-muted px-2 py-1 text-[10px] text-foreground">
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

export function CCSDashboardWidget({ className }: { className?: string }) {
  const router = useRouter()
  const [data, setData] = useState<CCSData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    authFetch<CCSData>('/api/confidence/me').then(r => {
      if (r.data) setData(r.data)
      setLoading(false)
    })
  }, [])

  if (loading) {
    return (
      <div
        className={cn(
          'overflow-hidden rounded-2xl border border-border bg-card shadow-sm',
          className,
        )}
      >
        <div className={`${DASHBOARD_CARD_HEADER_CLASS} px-5 py-3.5`}>
          <span className="section-label text-muted-foreground">Call confidence</span>
        </div>
        <div className="sn-skeleton min-h-[200px] w-full p-5" />
      </div>
    )
  }

  if (!data || data.overall_ccs === null) {
    return (
      <div
        className={cn(
          'flex min-h-0 flex-col overflow-hidden rounded-2xl border border-border bg-card text-center shadow-sm',
          className,
        )}
      >
        <div
          className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center justify-center px-5 py-3.5 sm:justify-start`}
        >
          <span className="section-label text-muted-foreground">Call confidence</span>
        </div>
        <div className="flex flex-col items-center gap-3 p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-muted">
            <Target className="w-6 h-6" style={{ color: 'var(--sn-red)' }} aria-hidden />
          </div>
          <p className="text-xs leading-normal max-w-[220px]" style={{ color: 'var(--sn-text-2)' }}>
            {data?.message || 'Complete your first practice call to unlock your score.'}
          </p>
          <button
            type="button"
            onClick={() => router.push('/training')}
            className="w-full max-w-full py-2.5 px-5 rounded-[10px] text-[13px] font-semibold text-white transition-colors"
            style={{
              background: 'var(--sn-red)',
              transition: 'background 150ms cubic-bezier(0.4, 0, 0.2, 1)',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--sn-red-hover)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'var(--sn-red)';
            }}
          >
            Start a Call
          </button>
        </div>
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
      className={cn(
        'card-interactive flex min-h-0 cursor-pointer flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm',
        className,
      )}
      onClick={() => router.push('/analytics/confidence')}
    >
      <div className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center justify-between px-5 py-3.5`}>
        <span className="section-label text-muted-foreground">Call confidence</span>
        <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden />
      </div>

      <div className="flex flex-1 flex-col p-5 pt-4">
      <p className="mb-4 text-[10px] text-muted-foreground">
        Rolling {data.session_count}-call average
      </p>

      {/* Gauge + sub-scores */}
      <div className="flex items-start gap-5 flex-1 min-h-0">
        {/* Circular gauge */}
        <div className="relative shrink-0">
          <svg width="108" height="108" className="-rotate-90">
            {/* Track */}
            <circle
              cx="54" cy="54" r={RADIUS}
              fill="none"
              strokeWidth={STROKE}
              stroke="hsl(var(--muted))"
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
    </div>
  )
}
