'use client'

import { useEffect, useState } from 'react'
import { Shield, CheckCircle2, XCircle, ChevronDown, ChevronUp } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'

interface MarginEvent {
  id: string
  event_type: string
  timestamp_ms: number
  transcript_clip: string
  held_value: boolean
}

interface MarginDefenderSectionProps {
  sessionId: string
}

function formatMs(ms: number): string {
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export function MarginDefenderSection({ sessionId }: MarginDefenderSectionProps) {
  const [events, setEvents] = useState<MarginEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState<string | null>(null)

  useEffect(() => {
    authFetch<{ events: MarginEvent[] }>(
      `/api/confidence/margin-events/${sessionId}`
    ).then(r => {
      if (r.data?.events) setEvents(r.data.events)
      setLoading(false)
    })
  }, [sessionId])

  if (loading) {
    return <div className="sn-skeleton h-24 rounded-xl" />
  }

  if (events.length === 0) {
    return null
  }

  const defends = events.filter(e => e.held_value)
  const discounts = events.filter(e => !e.held_value)
  const score = Math.round((defends.length / events.length) * 100)
  const scoreColor = score >= 75 ? '#22C55E' : score >= 50 ? '#F59E0B' : '#E53935'

  const coachingTip = discounts.length > 0
    ? `At ${formatMs(discounts[0].timestamp_ms)} you offered a discount before they asked. This signals pricing flexibility to the buyer. Next time: ask "What makes you say that?" before moving to price.`
    : `Excellent margin discipline — you held your value throughout the call. Keep building on this.`

  return (
    <div
      className="rounded-2xl overflow-hidden"
      style={{ border: '1px solid var(--sn-border)', background: 'var(--sn-bg-card)' }}
    >
      {/* Header */}
      <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4" style={{ color: 'var(--sn-margin)' }} />
          <span className="font-semibold text-foreground text-sm">Margin Defender</span>
        </div>
        <p className="text-[12px] text-muted-foreground mt-1">
          How well did you protect your value before touching price?
        </p>
      </div>

      {/* Stats */}
      <div className="px-5 py-4 grid grid-cols-3 gap-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
        <div className="text-center">
          <p className="text-xl font-black" style={{ color: 'var(--sn-margin)' }}>{defends.length}</p>
          <p className="text-[11px] text-muted-foreground">Value Defended</p>
        </div>
        <div className="text-center">
          <p className="text-xl font-black" style={{ color: '#E53935' }}>{discounts.length}</p>
          <p className="text-[11px] text-muted-foreground">Discount Moments</p>
        </div>
        <div className="text-center">
          <p className="text-xl font-black" style={{ color: scoreColor }}>{score}</p>
          <p className="text-[11px] text-muted-foreground">Defender Score</p>
        </div>
      </div>

      {/* Timeline */}
      {events.length > 0 && (
        <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
          <p className="text-[11px] font-medium text-muted-foreground mb-3 uppercase tracking-wider">
            Timeline
          </p>
          <div className="relative flex items-center">
            {/* Track */}
            <div
              className="absolute left-0 right-0 h-0.5"
              style={{ background: 'var(--sn-bg-elevated)', top: '50%', transform: 'translateY(-50%)' }}
            />
            {/* Dots */}
            {events.map((e, i) => {
              const pct = events.length > 1
                ? (i / (events.length - 1)) * 100
                : 50
              return (
                <button
                  key={e.id}
                  className="absolute timeline-dot rounded-full flex items-center justify-center transition-transform hover:scale-125 focus:outline-none"
                  style={{
                    left: `${pct}%`,
                    transform: 'translateX(-50%)',
                    width: 24, height: 24,
                    background: e.held_value ? 'var(--sn-margin)' : '#E53935',
                    zIndex: 10,
                    animationDelay: `${i * 80}ms`,
                  }}
                  title={`${e.held_value ? 'Value Defended' : 'Discount Offered'} at ${formatMs(e.timestamp_ms)}`}
                  onClick={() => setExpanded(expanded === e.id ? null : e.id)}
                >
                  {e.held_value
                    ? <CheckCircle2 className="w-3 h-3 text-white" />
                    : <XCircle className="w-3 h-3 text-white" />
                  }
                </button>
              )
            })}
            {/* Spacer */}
            <div className="w-full h-6" />
          </div>
          {/* Dot labels */}
          <div className="relative mt-2">
            {events.map((e, i) => {
              const pct = events.length > 1 ? (i / (events.length - 1)) * 100 : 50
              return (
                <span
                  key={e.id + '_label'}
                  className="absolute text-[10px] text-muted-foreground"
                  style={{ left: `${pct}%`, transform: 'translateX(-50%)' }}
                >
                  {formatMs(e.timestamp_ms)}
                </span>
              )
            })}
            <div className="h-4" />
          </div>
        </div>
      )}

      {/* Expanded clip */}
      {expanded && (() => {
        const ev = events.find(e => e.id === expanded)
        if (!ev) return null
        return (
          <div
            className="px-5 py-3 border-b text-xs"
            style={{ borderColor: 'var(--sn-border)', background: 'var(--sn-bg-elevated)' }}
          >
            <p className="font-medium text-muted-foreground mb-1 uppercase text-[10px] tracking-wider">
              Transcript clip at {formatMs(ev.timestamp_ms)}
            </p>
            <p className="text-foreground leading-relaxed">"{ev.transcript_clip}"</p>
          </div>
        )
      })()}

      {/* Coaching tip */}
      <div className="px-5 py-4">
        <p className="text-[12px] leading-relaxed" style={{ color: 'var(--sn-text-2)' }}>
          💡 {coachingTip}
        </p>
      </div>
    </div>
  )
}
