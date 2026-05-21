'use client'

import { use } from 'react'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { ArrowLeft, Clock, Star, User, BarChart2, ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { authFetch } from '@/lib/api/authFetch'
import { AppShell } from '@/components/layout/AppShell'
import { CoachChat } from '@/components/call/CoachChat'
import { EmotionHeatmap, OceanScore } from '@/components/call/EmotionHeatmap'

interface PageProps { params: Promise<{ sessionId: string }> }

function ScoreRing({ score, label }: { score: number; label: string }) {
  const color = score > 85 ? '#22C55E' : score > 70 ? '#3B82F6' : score > 55 ? '#F59E0B' : '#EF4444'
  const r = 30
  const circ = 2 * Math.PI * r
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-20 h-20 flex items-center justify-center">
        <svg width="80" height="80" className="-rotate-90">
          <circle cx="40" cy="40" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="5" />
          <motion.circle
            cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round"
            strokeDasharray={circ}
            initial={{ strokeDashoffset: circ }}
            animate={{ strokeDashoffset: circ - (score / 100) * circ }}
            transition={{ duration: 1.0, ease: 'easeOut', delay: 0.3 }}
          />
        </svg>
        <span className="absolute text-xl font-black" style={{ color }}>{score}</span>
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  )
}

export default function DebriefPage({ params }: PageProps) {
  const { sessionId } = use(params)

  const { data: session } = useQuery<Record<string, unknown>>({
    queryKey: ['session', sessionId],
    queryFn: async (): Promise<Record<string, unknown>> => {
      const r = await authFetch<Record<string, unknown>>(`/api/training/sessions/${sessionId}`)
      return (r.data as Record<string, unknown>) ?? {}
    },
  })

  const { data: scores } = useQuery<Record<string, unknown>>({
    queryKey: ['session-scores', sessionId],
    queryFn: async (): Promise<Record<string, unknown>> => {
      const r = await authFetch<Record<string, unknown>>(`/api/scoring/sessions/${sessionId}/scores`)
      return (r.data as Record<string, unknown>) ?? {}
    },
  })

  const { data: emotionData } = useQuery({
    queryKey: ['emotions', sessionId],
    queryFn: async () => { const r = await authFetch(`/api/calls/${sessionId}/emotions`); return r.data },
  })

  const { data: oceanScore } = useQuery<OceanScore | null>({
    queryKey: ['ocean-score', sessionId],
    queryFn: async (): Promise<OceanScore | null> => {
      const r = await authFetch<OceanScore>(`/api/calls/${sessionId}/ocean-score`)
      return r.data ?? null
    },
    retry: false,
  })

  const overallScore = (scores?.scores as Record<string, number> | undefined)?.overall_score ?? (scores?.overall_score as number | undefined) ?? 0
  const durationSecs = session?.duration_seconds as number | undefined
  const duration = durationSecs ? `${Math.floor(durationSecs / 60)}:${String(durationSecs % 60).padStart(2, '0')}` : '--:--'

  return (
    <AppShell>
      <div className="page-enter p-6 max-w-[1400px] mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Link href="/team" className="text-muted-foreground hover:text-foreground transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-foreground">Call Debrief</h1>
            <p className="text-sm text-muted-foreground">Hatch-powered coaching for your practice session</p>
          </div>
          <Link href={`/sessions/${sessionId}`} className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors">
            <ExternalLink className="w-3.5 h-3.5" />
            View full session
          </Link>
        </div>

        {/* Stats row */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="grid grid-cols-2 sm:grid-cols-4 gap-4"
        >
          <div className="rounded-2xl p-4 border flex items-center gap-3" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <Star className="w-5 h-5 text-primary shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Score</p>
              <p className="text-lg font-bold text-foreground">{overallScore ? `${overallScore}/100` : 'Pending'}</p>
            </div>
          </div>
          <div className="rounded-2xl p-4 border flex items-center gap-3" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <Clock className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Duration</p>
              <p className="text-lg font-bold text-foreground">{duration}</p>
            </div>
          </div>
          <div className="rounded-2xl p-4 border flex items-center gap-3" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <User className="w-5 h-5 text-primary shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">Persona</p>
              <p className="text-sm font-semibold text-foreground truncate">{(session?.persona as Record<string, string> | undefined)?.name ?? 'Unknown'}</p>
            </div>
          </div>
          <div className="rounded-2xl p-4 border flex items-center gap-3" style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border)' }}>
            <BarChart2 className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <p className="text-xs text-muted-foreground">OCEAN Match</p>
              <p className="text-lg font-bold text-foreground">{oceanScore?.score ?? '--'}/100</p>
            </div>
          </div>
        </motion.div>

        {/* Main content: emotion chart + coach */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Emotion heatmap */}
          <div className="space-y-4">
            <EmotionHeatmap
              callId={sessionId}
              mode="replay"
              oceanScore={oceanScore}
            />
          </div>

          {/* Right: Coach chat */}
          <CoachChat callId={sessionId} />
        </div>
      </div>
    </AppShell>
  )
}
