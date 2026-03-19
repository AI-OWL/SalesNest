'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { BarChart2, RefreshCw, ChevronDown } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { AppShell } from '@/components/layout/AppShell'
import { SkillRadar, SkillHistoryChart } from '@/components/analytics/SkillRadar'
import type { SkillRadarData } from '@/components/analytics/SkillRadar'

const SKILL_KEYS = [
  'empathy', 'confidence', 'objection_handling', 'clarity',
  'pacing', 'active_listening', 'closing', 'rapport',
]
const SKILL_LABELS: Record<string, string> = {
  empathy: 'Empathy', confidence: 'Confidence',
  objection_handling: 'Objections', clarity: 'Clarity',
  pacing: 'Pacing', active_listening: 'Listening',
  closing: 'Closing', rapport: 'Rapport',
}

export default function SkillsPage() {
  const [activeSkills, setActiveSkills] = useState(SKILL_KEYS.slice(0, 4))

  const { data, isLoading, error, refetch, isRefetching } = useQuery<SkillRadarData>({
    queryKey: ['skill-radar'],
    queryFn: async () => {
      const r = await authFetch<SkillRadarData>('/api/analytics/skill-radar')
      if (r.error || !r.data) throw new Error(r.error ?? 'Failed')
      return r.data
    },
    staleTime: 60_000,
  })

  const toggleSkill = (key: string) => {
    setActiveSkills(prev =>
      prev.includes(key)
        ? prev.length > 1 ? prev.filter(k => k !== key) : prev
        : [...prev, key]
    )
  }

  return (
    <AppShell>
      <div className="page-enter p-6 max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--sn-red-soft)' }}>
              <BarChart2 className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Skill Radar</h1>
              <p className="text-sm text-muted-foreground">Your 8-axis performance profile</p>
            </div>
          </div>
          <button
            onClick={() => refetch()}
            disabled={isRefetching}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-muted-foreground border hover:text-foreground transition-all"
            style={{ borderColor: 'var(--sn-border-md)', background: 'var(--sn-bg-elevated)' }}
          >
            <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="rounded-xl p-4 border text-sm text-red-400" style={{ background: 'var(--sn-red-soft)', borderColor: 'var(--sn-red-border)' }}>
            Failed to load skill data. <button onClick={() => refetch()} className="underline">Retry</button>
          </div>
        )}

        {/* Main layout: radar + tips */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          {/* Radar */}
          <div className="rounded-2xl p-6 border" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-foreground">Current Profile</h2>
              {data?.current?.calls_analyzed && (
                <span className="text-xs text-muted-foreground bg-muted/50 px-2 py-0.5 rounded-full">
                  Based on {data.current.calls_analyzed} calls
                </span>
              )}
            </div>
            <SkillRadar data={data} loading={isLoading} compact={false} />
          </div>

          {/* Right column: tips + history */}
          <div className="space-y-6">
            {/* Zero-state onboarding */}
            {!isLoading && data && !(data.current.calls_analyzed ?? 0) && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl p-8 border text-center space-y-4"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}
              >
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto"
                  style={{ background: 'var(--sn-red-soft)' }}>
                  <BarChart2 className="w-7 h-7" style={{ color: 'var(--sn-red)' }} />
                </div>
                <div>
                  <h3 className="font-bold text-foreground text-lg">Your Skill Profile is waiting</h3>
                  <p className="text-sm text-muted-foreground mt-2 max-w-xs mx-auto leading-relaxed">
                    Complete 3 calls to unlock your personalized 8-axis skill breakdown and track progress over time.
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <div className="flex gap-1.5">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs font-bold"
                        style={{ borderColor: 'var(--sn-border-md)', color: 'var(--sn-text-3)' }}>
                        {i}
                      </div>
                    ))}
                  </div>
                  <span>0 / 3 calls completed</span>
                </div>
                <a href="/training"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 hover:-translate-y-0.5"
                  style={{ background: 'var(--sn-red)' }}>
                  Start a Call →
                </a>
              </motion.div>
            )}

            {/* If data exists — show call count */}
            {!isLoading && data && (data.current.calls_analyzed ?? 0) > 0 && (
              <div className="rounded-2xl border p-4"
                style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">
                  Based on {data.current.calls_analyzed ?? 0} call{(data.current.calls_analyzed ?? 0) !== 1 ? 's' : ''}
                </p>
              </div>
            )}

            {/* Skill cards mini */}
            {!isLoading && data?.current && (
              <div className="rounded-2xl border overflow-hidden" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
                <div className="px-4 py-3 border-b font-semibold text-sm text-foreground" style={{ borderColor: 'var(--sn-border)' }}>
                  All Skills
                </div>
                {SKILL_KEYS.map((key, i) => {
                  const score = (data.current as unknown as Record<string, number>)[key] ?? 0
                  const prevScore = data.previous ? ((data.previous as unknown as Record<string, number>)[key] ?? 0) : null
                  const delta = prevScore != null ? score - prevScore : null
                  return (
                    <motion.div
                      key={key}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="flex items-center gap-3 px-4 py-3 border-b last:border-0"
                      style={{ borderColor: 'var(--sn-border)' }}
                    >
                      <span className="w-28 text-sm text-muted-foreground">{SKILL_LABELS[key]}</span>
                      <div className="flex-1 h-1.5 rounded-full bg-muted/50 overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-primary"
                          initial={{ width: 0 }}
                          animate={{ width: `${score}%` }}
                          transition={{ delay: i * 0.05 + 0.2, duration: 0.5 }}
                        />
                      </div>
                      {score > 0 ? (
                        <span className="w-10 text-right text-sm font-semibold text-foreground">{score.toFixed(0)}</span>
                      ) : (
                        <span className="w-10 text-right text-sm" style={{ color: 'var(--sn-text-3)' }}>—</span>
                      )}
                      {delta != null && delta !== 0 && (
                        <span className={`w-12 text-right text-xs`}
                          style={{ color: delta > 0 ? 'var(--sn-green)' : 'var(--sn-red)' }}>
                          {delta > 0 ? '+' : ''}{delta.toFixed(1)}
                        </span>
                      )}
                      {(delta === null || delta === 0) && (
                        <span className="w-12 text-right text-xs" style={{ color: 'var(--sn-text-3)' }}>
                          {delta === 0 ? '—' : ''}
                        </span>
                      )}
                    </motion.div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Trend chart */}
        {!isLoading && data?.history && data.history.length > 1 && (
          <div className="rounded-2xl p-6 border" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-foreground">Skill History</h2>
              <div className="flex flex-wrap gap-1">
                {SKILL_KEYS.map(key => (
                  <button
                    key={key}
                    onClick={() => toggleSkill(key)}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-all"
                    style={{
                      borderColor: activeSkills.includes(key) ? 'var(--sn-red)' : 'var(--sn-border)',
                      background: activeSkills.includes(key) ? 'var(--sn-red-soft)' : 'transparent',
                      color: activeSkills.includes(key) ? 'var(--sn-red)' : 'var(--sn-text-2)',
                    }}
                  >
                    {SKILL_LABELS[key]}
                  </button>
                ))}
              </div>
            </div>
            <SkillHistoryChart history={data.history} activeSkills={activeSkills} />
          </div>
        )}
      </div>
    </AppShell>
  )
}
