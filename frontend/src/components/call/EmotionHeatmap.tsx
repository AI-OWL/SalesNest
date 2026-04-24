'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine,
} from 'recharts'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, AlertCircle, CheckCircle, TrendingUp, Award } from 'lucide-react'

// ─── Types ────────────────────────────────────────────────────────────────────
export interface EmotionFrame {
  timestamp_ms: number
  confidence: number
  hesitation: number
  energy: number
  warmth: number
  stress: number
}

export interface OceanScore {
  score: number
  grade: 'A' | 'B' | 'C' | 'D'
  feedback: string[]
  strongest_dimension: string
  weakest_dimension: string
  dimension_scores: Record<string, number>
}

const EMOTION_LINES = [
  { key: 'confidence', label: 'Confidence', color: '#22C55E' },
  { key: 'hesitation', label: 'Hesitation', color: '#F59E0B' },
  { key: 'energy',     label: 'Energy',     color: '#3B82F6' },
  { key: 'warmth',     label: 'Warmth',     color: '#EC4899' },
  { key: 'stress',     label: 'Stress',     color: '#EF4444' },
]

const MAX_LIVE_POINTS = 90  // ~45 seconds at 500ms intervals

// ─── Coach insight ────────────────────────────────────────────────────────────
function getInsights(frames: EmotionFrame[]): Array<{ type: 'warn' | 'good' | 'info'; text: string }> {
  if (!frames.length) return []
  const avg = (key: keyof EmotionFrame) =>
    frames.slice(-20).reduce((s, f) => s + (f[key] as number), 0) / Math.min(frames.length, 20)

  const insights = []
  const avgHes = avg('hesitation')
  const avgConf = avg('confidence')
  const avgStress = avg('stress')
  const maxStress = Math.max(...frames.slice(-10).map(f => f.stress))

  if (avgHes > 0.45) insights.push({ type: 'warn' as const, text: 'High hesitation — slow down and commit to your sentences' })
  if (maxStress > 0.7) insights.push({ type: 'warn' as const, text: `Stress spike detected — take a breath and reframe` })
  if (avgConf > 0.7) insights.push({ type: 'good' as const, text: 'Strong confidence arc — keep this energy!' })
  if (avgConf < 0.35) insights.push({ type: 'warn' as const, text: 'Low confidence detected — speak with more conviction' })

  return insights.slice(0, 2)
}

// ─── OCEAN grade ring ─────────────────────────────────────────────────────────
function OceanGradeRing({ score }: { score: OceanScore }) {
  const color = score.score > 85 ? '#22C55E' : score.score > 70 ? '#3B82F6' : score.score > 55 ? '#F59E0B' : '#EF4444'
  const r = 36
  const circumference = 2 * Math.PI * r

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
      className="flex flex-col items-center gap-4"
    >
      <div className="relative w-24 h-24 flex items-center justify-center">
        <svg width="96" height="96" className="-rotate-90">
          <circle cx="48" cy="48" r={r} fill="none" stroke="hsl(var(--border))" strokeWidth="6" />
          <motion.circle
            cx="48" cy="48" r={r}
            fill="none"
            stroke={color}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: circumference - (score.score / 100) * circumference }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="text-3xl font-black" style={{ color }}>{score.grade}</span>
          <span className="text-xs text-muted-foreground">{score.score}/100</span>
        </div>
      </div>

      <div className="space-y-2 w-full">
        {score.feedback.map((fb, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.15 + 0.8 }}
            className="text-xs text-muted-foreground rounded-lg p-2"
            style={{ background: 'var(--sn-bg-hover)' }}
          >
            {fb}
          </motion.div>
        ))}
        {score.feedback.length === 0 && (
          <p className="text-xs text-green-400 text-center">Perfect persona match!</p>
        )}
      </div>
    </motion.div>
  )
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string; dataKey: string }>; label?: number }) {
  if (!active || !payload?.length) return null
  const sec = Math.round((label ?? 0) / 1000)
  return (
    <div className="rounded-lg border text-xs shadow-xl px-3 py-2 space-y-1"
         style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border-md)', minWidth: 140 }}>
      <p className="font-semibold text-muted-foreground">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}</p>
      {payload.map(p => (
        <div key={p.dataKey} className="flex justify-between gap-4">
          <span style={{ color: p.color }}>{p.name}</span>
          <span className="font-mono text-foreground">{(p.value * 100).toFixed(0)}%</span>
        </div>
      ))}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
interface Props {
  callId: string
  mode: 'live' | 'replay'
  websocket?: WebSocket | null
  oceanScore?: OceanScore | null
  onTimestampClick?: (ts_ms: number) => void
}

export function EmotionHeatmap({ callId, mode, websocket, oceanScore, onTimestampClick }: Props) {
  const [frames, setFrames] = useState<EmotionFrame[]>([])
  const [visibleKeys, setVisibleKeys] = useState<Set<string>>(
    new Set(['confidence', 'hesitation', 'energy', 'warmth', 'stress'])
  )
  const [insights, setInsights] = useState<ReturnType<typeof getInsights>>([])

  // Live mode: subscribe to WS emotion_update events
  useEffect(() => {
    if (mode !== 'live' || !websocket) return

    const handler = (ev: MessageEvent) => {
      try {
        const msg = JSON.parse(ev.data)
        if (msg.type === 'emotion_update' && msg.data) {
          setFrames(prev => {
            const next = [...prev, msg.data as EmotionFrame]
            // Rolling window
            return next.length > MAX_LIVE_POINTS ? next.slice(-MAX_LIVE_POINTS) : next
          })
        }
      } catch { /* ignore non-JSON frames */ }
    }
    websocket.addEventListener('message', handler)
    return () => websocket.removeEventListener('message', handler)
  }, [mode, websocket])

  // Replay mode: fetch from API
  useEffect(() => {
    if (mode !== 'replay') return
    fetch(`/api/calls/${callId}/emotions`, {
      headers: { 'Content-Type': 'application/json' },
    })
      .then(r => r.json())
      .then(d => setFrames(d.frames || []))
      .catch(() => {})
  }, [mode, callId])

  useEffect(() => {
    setInsights(getInsights(frames))
  }, [frames])

  const toggleLine = (key: string) => {
    setVisibleKeys(prev => {
      const next = new Set(prev)
      if (next.has(key)) {
        if (next.size > 1) next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const handleChartClick = useCallback((data: { activePayload?: Array<{ payload: EmotionFrame }> }) => {
    if (mode === 'replay' && data?.activePayload?.[0]) {
      onTimestampClick?.(data.activePayload[0].payload.timestamp_ms)
    }
  }, [mode, onTimestampClick])

  return (
    <div
      className="rounded-2xl border p-4 space-y-4"
      style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" />
          <span className="font-semibold text-sm text-foreground">Emotional Arc</span>
        </div>
        {mode === 'live' && (
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span className="text-xs text-muted-foreground">Live</span>
          </div>
        )}
        {mode === 'replay' && (
          <span className="text-xs text-muted-foreground">{frames.length} data points</span>
        )}
      </div>

      {/* Chart */}
      <div style={{ height: 180 }}>
        {frames.length === 0 ? (
          <div className="h-full flex items-center justify-center">
            <p className="text-sm text-muted-foreground">
              {mode === 'live' ? 'Waiting for speech...' : 'No emotion data recorded'}
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={frames} onClick={handleChartClick} margin={{ top: 5, right: 5, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="timestamp_ms"
                tickFormatter={ms => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`}
                tick={{ fill: 'var(--sn-text-3)', fontSize: 9 }}
              />
              <YAxis
                domain={[0, 1]}
                tickFormatter={v => `${(v * 100).toFixed(0)}%`}
                tick={{ fill: 'var(--sn-text-3)', fontSize: 9 }}
              />
              <Tooltip content={<CustomTooltip />} />
              {EMOTION_LINES.map(({ key, label, color }) =>
                visibleKeys.has(key) ? (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    name={label}
                    stroke={color}
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={mode === 'replay'}
                    animationDuration={800}
                  />
                ) : null
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Legend toggles */}
      <div className="flex flex-wrap gap-2">
        {EMOTION_LINES.map(({ key, label, color }) => (
          <button
            key={key}
            onClick={() => toggleLine(key)}
            className="flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] border transition-all"
            style={{
              borderColor: visibleKeys.has(key) ? color : 'var(--sn-border)',
              background: visibleKeys.has(key) ? `${color}18` : 'transparent',
              color: visibleKeys.has(key) ? color : 'var(--sn-text-3)',
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ background: color }} />
            {label}
          </button>
        ))}
      </div>

      {/* Coach insights strip */}
      <AnimatePresence mode="wait">
        {insights.map((ins, i) => (
          <motion.div
            key={ins.text}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-start gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              background:
                ins.type === 'good'
                  ? 'var(--sn-green-soft)'
                  : ins.type === 'warn'
                    ? 'var(--sn-warning-soft)'
                    : 'var(--sn-blue-soft)',
              color:
                ins.type === 'good' ? 'var(--sn-green)' : ins.type === 'warn' ? 'var(--sn-warning)' : 'var(--sn-blue)',
            }}
          >
            {ins.type === 'good' ? <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
            {ins.text}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* OCEAN score (replay only) */}
      {mode === 'replay' && oceanScore && (
        <div className="border-t pt-4" style={{ borderColor: 'var(--sn-border)' }}>
          <div className="flex items-center gap-2 mb-3">
            <Award className="w-4 h-4 text-primary" />
            <span className="font-semibold text-sm text-foreground">Persona Compatibility</span>
          </div>
          <OceanGradeRing score={oceanScore} />
        </div>
      )}
    </div>
  )
}
