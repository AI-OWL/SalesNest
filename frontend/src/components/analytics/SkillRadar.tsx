'use client'

import { useEffect, useState } from 'react'
import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, Tooltip, ResponsiveContainer, Legend,
  LineChart, Line, XAxis, YAxis, CartesianGrid, ReferenceLine,
} from 'recharts'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus, Target, Zap, Award } from 'lucide-react'
import { radarAxisLabel } from '@/features/analytics/rep/repAnalyticsCopy'

// ─── Types ────────────────────────────────────────────────────────────────────
export interface SkillSnapshot {
  empathy: number
  confidence: number
  objection_handling: number
  clarity: number
  pacing: number
  active_listening: number
  closing: number
  rapport: number
  calls_analyzed?: number
  computed_at?: string
}

export interface SkillRadarData {
  current: SkillSnapshot | null
  previous?: SkillSnapshot | null
  history?: Array<SkillSnapshot & { computed_at: string }>
  tips?: Array<{ skill: string; label: string; score: number; tip: string; delta: number | null }>
}

const AXES = [
  { key: 'empathy',            label: 'Empathy',            color: '#93C5FD' },
  { key: 'confidence',         label: 'Confidence',         color: '#60A5FA' },
  { key: 'objection_handling', label: 'Objection Handling', color: '#3B82F6' },
  { key: 'clarity',            label: 'Clarity',            color: '#2563EB' },
  { key: 'pacing',             label: 'Pacing',             color: '#1D4ED8' },
  { key: 'active_listening',   label: 'Active Listening',   color: '#1E40AF' },
  { key: 'closing',            label: 'Closing',            color: '#1E3A8A' },
  { key: 'rapport',            label: 'Rapport',            color: '#0F172A' },
]

/**
 * Skill scores never reach a perfect 100 — there is always something to improve
 * in sales, so we keep a ceiling just below the top of the scale.
 */
const SKILL_SCORE_CEILING = 99
export function capSkillScore(value: number): number {
  return Math.min(SKILL_SCORE_CEILING, value)
}

function buildRadarData(current: SkillSnapshot, previous?: SkillSnapshot | null, compact = false) {
  return AXES.map(({ key, label }) => ({
    skill: compact ? radarAxisLabel(key) : label,
    current: capSkillScore((current as unknown as Record<string, number>)[key] ?? 0),
    previous: previous ? capSkillScore((previous as unknown as Record<string, number>)[key] ?? 0) : undefined,
  }))
}

// ─── Skill delta badge ────────────────────────────────────────────────────────
function DeltaBadge({ delta }: { delta?: number | null }) {
  if (delta == null) return null
  if (Math.abs(delta) < 0.5) return <Minus className="w-3 h-3 text-muted-foreground" />
  return delta > 0
    ? <span className="flex items-center gap-0.5 text-xs text-green-400"><TrendingUp className="w-3 h-3" />+{delta.toFixed(1)}</span>
    : <span className="flex items-center gap-0.5 text-xs text-red-400"><TrendingDown className="w-3 h-3" />{delta.toFixed(1)}</span>
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────
function SkillRadarSkeleton() {
  return (
    <div className="space-y-4">
      <div className="sn-skeleton h-64 w-64 rounded-full mx-auto" />
      <div className="grid grid-cols-2 gap-3">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="sn-skeleton h-16 rounded-xl" />
        ))}
      </div>
    </div>
  )
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────
function CustomTooltip({ active, payload }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string; payload?: { skill?: string } }> }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border px-3 py-2 text-xs shadow-xl" style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border-md)' }}>
      <p className="font-semibold text-foreground mb-1">{payload[0]?.payload?.skill}</p>
      {payload.map(p => (
        <p key={p.name} style={{ color: p.color }}>{p.name}: <strong>{p.value.toFixed(0)}</strong>/100</p>
      ))}
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────
interface Props {
  data?: SkillRadarData | null
  loading?: boolean
  compact?: boolean  // 280px on dashboard
}

export function SkillRadar({ data, loading, compact = false }: Props) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => { setMounted(true) }, [])

  if (loading || !mounted) return <SkillRadarSkeleton />
  if (!data?.current) return null

  const radarData = buildRadarData(data.current, data.previous, compact)
  const size = compact ? undefined : 380
  const chartMargin = compact
    ? { top: 16, right: 52, bottom: 16, left: 52 }
    : { top: 10, right: 30, bottom: 10, left: 30 }

  return (
    <div className={compact ? '' : 'space-y-6'}>
      {/* Radar chart */}
      <motion.div
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
        style={compact ? { width: '100%', height: 220 } : { width: size, height: size }}
        className={compact ? 'w-full' : 'mx-auto'}
      >
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData} margin={chartMargin}>
            <PolarGrid stroke="var(--skill-radar-grid-stroke)" />
            <PolarAngleAxis
              dataKey="skill"
              tick={{ fill: 'var(--sn-text-2)', fontSize: compact ? 11 : 11, fontWeight: 500 }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tick={{ fill: 'var(--skill-radar-scale-tick)', fontSize: compact ? 9 : 9, fontWeight: 500 }}
              tickCount={5}
            />
            {data.previous && (
              <Radar
                name="Last week"
                dataKey="previous"
                stroke="hsl(var(--muted-foreground) / 0.45)"
                fill="hsl(var(--muted-foreground) / 0.08)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            )}
            <Radar
              name="Current"
              dataKey="current"
              stroke="var(--blue)"
              fill="color-mix(in oklab, var(--blue) 16%, transparent)"
              strokeWidth={compact ? 1.5 : 2}
            />
            <Tooltip content={<CustomTooltip />} />
            {!compact && (
              <Legend
                wrapperStyle={{ fontSize: 11, color: 'var(--sn-text-2)' }}
                formatter={(v) => v === 'previous' ? 'Last week' : 'This week'}
              />
            )}
          </RadarChart>
        </ResponsiveContainer>
      </motion.div>

      {/* Skill cards grid — hidden in compact mode */}
      {!compact && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {AXES.map(({ key, label, color }, i) => {
            const score = capSkillScore((data.current as unknown as Record<string, number>)[key] ?? 0)
            const prevScore = data.previous ? capSkillScore((data.previous as unknown as Record<string, number>)[key] ?? 0) : null
            const delta = prevScore != null ? score - prevScore : null

            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 + 0.3, duration: 0.25 }}
                className="rounded-xl p-3 border transition-all hover:border-opacity-100"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] uppercase tracking-wider font-semibold" style={{ color }}>
                    {label}
                  </span>
                  <DeltaBadge delta={delta} />
                </div>
                <div className="text-2xl font-bold text-foreground">{score.toFixed(0)}</div>
                <div className="mt-1.5 h-1 rounded-full bg-muted/50 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: color }}
                    initial={{ width: 0 }}
                    animate={{ width: `${score}%` }}
                    transition={{ delay: i * 0.05 + 0.4, duration: 0.6, ease: 'easeOut' }}
                  />
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Tips — hidden in compact mode */}
      {!compact && data.tips && data.tips.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Target className="w-4 h-4 text-primary" />
            Top 3 growth areas
          </div>
          {data.tips.map((tip, i) => (
            <motion.div
              key={tip.skill}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 + 0.5 }}
              className="flex gap-3 rounded-xl p-3 border"
              style={{ background: 'var(--sn-bg-elevated)', borderColor: 'var(--sn-border)' }}
            >
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold"
                   style={{ background: 'var(--sn-red-soft)', color: 'var(--sn-red)' }}>
                {capSkillScore(tip.score).toFixed(0)}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">{tip.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{tip.tip}</p>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}

// ─── History trend chart ──────────────────────────────────────────────────────
export function SkillHistoryChart({
  history,
  activeSkills,
}: {
  history: Array<SkillSnapshot & { computed_at: string }>
  activeSkills?: string[]
}) {
  const visibleAxes = activeSkills?.length
    ? AXES.filter(a => activeSkills.includes(a.key))
    : AXES.slice(0, 4)

  const chartData = history.map((h, i) => ({
    call: `Call ${i + 1}`,
    ...Object.fromEntries(AXES.map(a => [a.key, (h as unknown as Record<string, number>)[a.key] ?? 0])),
  }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={chartData} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
        <XAxis dataKey="call" tick={{ fill: 'var(--sn-text-3)', fontSize: 10 }} />
        <YAxis domain={[0, 100]} tick={{ fill: 'var(--sn-text-3)', fontSize: 10 }} />
        <Tooltip content={<CustomTooltip />} />
        {visibleAxes.map(({ key, color, label }) => (
          <Line
            key={key}
            type="monotone"
            dataKey={key}
            stroke={color}
            strokeWidth={2}
            dot={{ r: 3, fill: color }}
            name={label}
            animationDuration={600}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  )
}
