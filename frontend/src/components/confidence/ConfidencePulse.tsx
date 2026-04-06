'use client'

import { useState, useEffect } from 'react'
import { Activity } from 'lucide-react'

interface PulseState {
  level: 'green' | 'amber' | 'red'
  label: string
  tip: string
}

interface ConfidencePulseProps {
  /** emotion frames streamed from the voice session */
  confidenceLevel?: number
  hesitationLevel?: number
  hasDiscountSignal?: boolean
}

const STATES: Record<string, PulseState> = {
  green: {
    level: 'green',
    label: 'Strong',
    tip: 'Great momentum — keep going',
  },
  amber: {
    level: 'amber',
    label: 'Holding',
    tip: 'Slow down — ask a question',
  },
  red: {
    level: 'red',
    label: 'Losing ground',
    tip: 'Hold your value — don\'t discount',
  },
}

const COLORS = {
  green: '#22C55E',
  amber: '#F59E0B',
  red: '#E53935',
}

export function ConfidencePulse({
  confidenceLevel = 70,
  hesitationLevel = 20,
  hasDiscountSignal = false,
}: ConfidencePulseProps) {
  const [expanded, setExpanded] = useState(false)
  const [history, setHistory] = useState<PulseState[]>([])

  const state = (() => {
    if (hasDiscountSignal || (hesitationLevel > 60 && confidenceLevel < 40)) return STATES.red
    if (hesitationLevel > 40 || confidenceLevel < 55) return STATES.amber
    return STATES.green
  })()

  useEffect(() => {
    const next =
      hasDiscountSignal || (hesitationLevel > 60 && confidenceLevel < 40)
        ? STATES.red
        : hesitationLevel > 40 || confidenceLevel < 55
          ? STATES.amber
          : STATES.green
    setHistory(prev => [...prev.slice(-2), next])
  }, [confidenceLevel, hesitationLevel, hasDiscountSignal])

  const color = COLORS[state.level]

  return (
    <div
      className="fixed bottom-24 right-4 z-50"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      {/* Collapsed — 56px circle */}
      <div
        className="relative cursor-pointer select-none"
        style={{ width: 56, height: 56 }}
      >
        {/* Pulse ring */}
        <div
          className="absolute inset-0 rounded-full pulse-ping"
          style={{ background: color, opacity: 0.25 }}
        />
        {/* Main circle */}
        <div
          className="relative w-full h-full rounded-full flex items-center justify-center transition-all duration-300"
          style={{ background: 'var(--sn-bg-card)', border: `2px solid ${color}` }}
        >
          <Activity className="w-5 h-5" style={{ color }} />
        </div>
      </div>

      {/* Expanded panel */}
      {expanded && (
        <div
          className="absolute bottom-14 right-0 rounded-xl p-3 w-48 nba-card-enter"
          style={{
            background: 'var(--sn-bg-card)',
            border: `1px solid ${color}40`,
            boxShadow: `0 8px 32px ${color}20`,
          }}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2 h-2 rounded-full" style={{ background: color }} />
            <span className="text-xs font-semibold" style={{ color }}>
              {state.label}
            </span>
            <span className="text-[10px] text-muted-foreground ml-auto">Confidence Pulse</span>
          </div>

          {/* Mini bars */}
          <div className="flex items-end gap-1 mb-2 h-8">
            {history.map((h, i) => (
              <div
                key={i}
                className="flex-1 rounded-sm transition-all duration-500"
                style={{
                  height: `${h.level === 'green' ? '100%' : h.level === 'amber' ? '65%' : '35%'}`,
                  background: COLORS[h.level],
                  opacity: i === history.length - 1 ? 1 : 0.4,
                }}
              />
            ))}
            {/* current */}
            <div
              className="flex-1 rounded-sm"
              style={{ height: '100%', background: color }}
            />
          </div>

          <p className="text-[11px] text-muted-foreground leading-snug">{state.tip}</p>
        </div>
      )}
    </div>
  )
}
