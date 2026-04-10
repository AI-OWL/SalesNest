'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Target, Shield, Zap, TrendingUp, RefreshCw, BarChart2,
  ChevronRight, Clock, Bell, X,
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { DASHBOARD_CARD_HEADER_CLASS } from '@/lib/dashboardCardChrome'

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
    authFetch<NBAData>(endpoint, { method }).then(r => {
      if (r.data) setNba(r.data)
      setLoading(false)
    })
  }, [sessionId, propNba, dismissed])

  if (dismissed || (!loading && !nba)) return null

  if (loading) {
    return (
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
        <div className={`${DASHBOARD_CARD_HEADER_CLASS} px-5 py-3`}>
          <span className="section-label text-muted-foreground">Your next action</span>
        </div>
        <div className="sn-skeleton h-[100px] w-full p-5" />
      </div>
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
    <div className="nba-card-enter relative overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div
        className={`${DASHBOARD_CARD_HEADER_CLASS} flex items-center justify-between gap-2 px-5 py-3 pr-11`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="section-label text-muted-foreground">Your next action</span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${urgency.badge}`}>
            {urgency.label}
          </span>
        </div>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg opacity-50 hover:opacity-100 transition-opacity"
        aria-label="Dismiss"
      >
        <X className="w-3.5 h-3.5 text-muted-foreground" />
      </button>

      {/* Body */}
      <div className="flex items-start gap-4 p-5 pt-4">
        {/* Icon */}
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-muted"
          style={{ color: urgency.btn }}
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
      <div className="flex items-center gap-2 px-5 pb-5">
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
          className="flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <Bell className="w-3.5 h-3.5" />
          Later
        </button>
      </div>
    </div>
  )
}
