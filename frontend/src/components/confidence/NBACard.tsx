'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Target, Shield, Zap, TrendingUp, RefreshCw, BarChart2,
  ChevronRight, Clock, Bell, X,
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'

interface NBAData {
  id: string
  action_type: string
  action_label: string
  action_url: string
  reason: string
  urgency: 'high' | 'medium' | 'low'
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  targeted_practice: <Target className="w-6 h-6" />,
  margin_training: <Shield className="w-6 h-6" />,
  objection_training: <Zap className="w-6 h-6" />,
  closing_training: <TrendingUp className="w-6 h-6" />,
  competitive_training: <Shield className="w-6 h-6" />,
  repeat_persona: <RefreshCw className="w-6 h-6" />,
  level_up: <TrendingUp className="w-6 h-6" />,
  skill_gap: <BarChart2 className="w-6 h-6" />,
  general_practice: <BarChart2 className="w-6 h-6" />,
}

const URGENCY_CONFIG = {
  high: {
    label: 'Do this now',
    badge: 'bg-red-500/15 text-red-400 border-red-500/30',
    btn: 'var(--sn-red)',
  },
  medium: {
    label: 'Recommended',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    btn: 'var(--sn-warning)',
  },
  low: {
    label: 'When ready',
    badge: 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30',
    btn: 'var(--sn-blue)',
  },
}

interface NBACardProps {
  /** If passed, we show this directly (post-call scorecard). Otherwise we fetch pending. */
  nba?: NBAData
  sessionId?: string
  onComplete?: () => void
}

export function NBACard({ nba: propNba, sessionId, onComplete }: NBACardProps) {
  const router = useRouter()
  const [nba, setNba] = useState<NBAData | null>(propNba || null)
  const [loading, setLoading] = useState(!propNba)
  const [dismissed, setDismissed] = useState(false)
  const hasFetchedRef = useRef(false)

  useEffect(() => {
    if (propNba || dismissed || hasFetchedRef.current) return
    hasFetchedRef.current = true
    setLoading(true)
    const endpoint = sessionId
      ? `/api/nba/sessions/${sessionId}/generate`
      : '/api/nba/me/pending'
    const method = sessionId ? 'POST' : 'GET'
    const ac = new AbortController()
    const t = window.setTimeout(() => ac.abort(), 10_000)
    authFetch<NBAData>(endpoint, { method, signal: ac.signal })
      .then((r) => {
        if (r.data) setNba(r.data)
      })
      .finally(() => {
        clearTimeout(t)
        setLoading(false)
      })
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [sessionId, propNba, dismissed])

  if (dismissed || (!loading && !nba)) return null

  if (loading) {
    return (
      <div
        className="rounded-2xl p-5 sn-skeleton"
        style={{ height: 140, background: 'var(--sn-bg-card)' }}
      />
    )
  }

  if (!nba) return null

  const urgency = URGENCY_CONFIG[nba.urgency] || URGENCY_CONFIG.medium
  const icon = ACTION_ICONS[nba.action_type] || <BarChart2 className="w-6 h-6" />

  const handleDo = async () => {
    if (nba.id) {
      authFetch(`/api/nba/${nba.id}/complete`, { method: 'POST' })
      onComplete?.()
    }
    router.push(nba.action_url)
  }

  const handleDismiss = () => {
    if (nba.id) authFetch(`/api/nba/${nba.id}/dismiss`, { method: 'POST' })
    setDismissed(true)
  }

  return (
    <div
      className="rounded-2xl p-5 nba-card-enter relative"
      style={{ background: 'var(--sn-bg-card)', border: '1px solid var(--sn-border)' }}
    >
      {/* Dismiss */}
      <button
        onClick={handleDismiss}
        className="absolute top-3 right-3 p-1 rounded-lg opacity-40 hover:opacity-100 transition-opacity"
      >
        <X className="w-3.5 h-3.5 text-muted-foreground" />
      </button>

      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Your Next Action
        </span>
        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${urgency.badge}`}>
          {urgency.label}
        </span>
      </div>

      {/* Body */}
      <div className="flex items-start gap-4">
        {/* Icon */}
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: 'var(--sn-bg-elevated)', color: urgency.btn }}
        >
          {icon}
        </div>

        {/* Text */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground leading-snug">
            {nba.action_label}
          </p>
          <p className="text-[12px] text-muted-foreground mt-1 line-clamp-2 leading-snug">
            {nba.reason}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 mt-4">
        <button
          onClick={handleDo}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:-translate-y-0.5 active:scale-95"
          style={{ background: urgency.btn }}
        >
          DO THIS NOW
          <ChevronRight className="w-4 h-4" />
        </button>
        <button
          onClick={handleDismiss}
          className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs text-muted-foreground hover:text-foreground transition-colors"
          style={{ background: 'var(--sn-bg-elevated)' }}
        >
          <Bell className="w-3.5 h-3.5" />
          Later
        </button>
      </div>
    </div>
  )
}
