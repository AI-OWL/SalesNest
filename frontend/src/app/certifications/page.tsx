'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Award, CheckCircle, Lock, ChevronRight, ExternalLink,
  Zap, Clock, Share2, AlertCircle
} from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { AppShell } from '@/components/layout/AppShell'

interface Requirement {
  type: string; label: string; met: boolean; progress: number; target: number
}

interface Track {
  track_id: string; name: string; description: string; badge_color: string
  xp_reward: number; estimated_hours: number; progress_percent: number
  requirements_met: number; total_requirements: number
  requirements: Requirement[]; prerequisites: string[]; prerequisites_met: boolean
  completed: boolean; certificate_hash?: string; issued_at?: string
}

function ProgressRing({ percent, color, size = 60 }: { percent: number; color: string; size?: number }) {
  const r = (size - 8) / 2
  const circ = 2 * Math.PI * r
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r}
          fill="none" stroke={color} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={circ}
          initial={{ strokeDashoffset: circ }}
          animate={{ strokeDashoffset: circ - (percent / 100) * circ }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-xs font-bold text-foreground">{percent}%</span>
      </div>
    </div>
  )
}

function CertificateCard({ track, onClaim }: { track: Track; onClaim: (id: string) => void }) {
  const canClaim = track.requirements_met >= track.total_requirements && track.prerequisites_met && !track.completed
  const isLocked = !track.prerequisites_met

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border overflow-hidden transition-all hover:border-opacity-80"
      style={{
        background: 'var(--sn-bg-card)',
        borderColor: track.completed ? `${track.badge_color}40` : 'var(--sn-border)',
        opacity: isLocked ? 0.5 : 1,
      }}
    >
      {/* Top accent bar */}
      <div className="h-1" style={{ background: track.completed ? track.badge_color : 'var(--sn-border)' }} />

      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: `${track.badge_color}20` }}>
              {track.completed ? (
                <Award className="w-5 h-5" style={{ color: track.badge_color }} />
              ) : isLocked ? (
                <Lock className="w-5 h-5 text-muted-foreground" />
              ) : (
                <Award className="w-5 h-5 text-muted-foreground" />
              )}
            </div>
            <div>
              <h3 className="font-semibold text-sm text-foreground">{track.name}</h3>
              <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{track.description}</p>
            </div>
          </div>
          {!track.completed && (
            <ProgressRing percent={track.progress_percent} color={track.badge_color} size={52} />
          )}
          {track.completed && (
            <CheckCircle className="w-5 h-5 shrink-0" style={{ color: track.badge_color }} />
          )}
        </div>

        {/* Requirements */}
        <div className="space-y-1.5 mb-4">
          {track.requirements.map(req => (
            <div key={req.label} className="flex items-center gap-2 text-xs">
              <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${req.met ? 'bg-green-500/20' : 'bg-muted/50'}`}>
                {req.met ? <CheckCircle className="w-2.5 h-2.5 text-green-400" /> : <div className="w-1.5 h-1.5 rounded-full bg-muted-foreground" />}
              </div>
              <span className={req.met ? 'text-foreground' : 'text-muted-foreground'}>{req.label}</span>
              {!req.met && (
                <span className="ml-auto text-muted-foreground">{req.progress}/{req.target}</span>
              )}
            </div>
          ))}
        </div>

        {/* Prerequisites warning */}
        {isLocked && (
          <p className="text-xs text-amber-400 mb-3 flex items-center gap-1">
            <Lock className="w-3 h-3" />
            Requires: {track.prerequisites.join(', ')}
          </p>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Zap className="w-3 h-3 text-amber-400" />{track.xp_reward.toLocaleString()} XP</span>
            <span className="flex items-center gap-1"><Clock className="w-3 h-3" />~{track.estimated_hours}h</span>
          </div>

          {track.completed ? (
            <div className="flex items-center gap-2">
              <a
                href={`/cert/${track.certificate_hash}`}
                target="_blank"
                className="flex items-center gap-1 text-xs font-medium hover:opacity-80 transition-opacity"
                style={{ color: track.badge_color }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View cert
              </a>
              <button
                onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/cert/${track.certificate_hash}`)}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share
              </button>
            </div>
          ) : canClaim ? (
            <button
              onClick={() => onClaim(track.track_id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-90"
              style={{ background: track.badge_color }}
            >
              Claim Certificate
              <ChevronRight className="w-3 h-3" />
            </button>
          ) : (
            <div className="text-xs text-muted-foreground">
              {track.requirements_met}/{track.total_requirements} requirements
            </div>
          )}
        </div>
      </div>
    </motion.div>
  )
}

export default function CertificationsPage() {
  const qc = useQueryClient()
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data: tracks, isLoading } = useQuery<Track[]>({
    queryKey: ['cert-tracks'],
    queryFn: async () => { const r = await authFetch<Track[]>('/api/certifications/tracks'); if (r.error) throw new Error(r.error); return r.data! },
  })

  const claim = useMutation({
    mutationFn: (trackId: string) =>
      authFetch(`/api/certifications/claim/${trackId}`, { method: 'POST' }).then(r => {
        if (r.error) throw new Error(r.error); return r.data as { status: string; hash: string; xp_awarded: number }
      }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['cert-tracks'] })
      setToast({ type: 'success', text: `Certificate issued! +${data.xp_awarded} XP` })
      setTimeout(() => setToast(null), 4000)
    },
    onError: () => {
      setToast({ type: 'error', text: 'Requirements not met yet.' })
      setTimeout(() => setToast(null), 3000)
    },
  })

  const completed = tracks?.filter(t => t.completed) ?? []
  const inProgress = tracks?.filter(t => !t.completed) ?? []

  return (
    <AppShell>
      <div className="page-enter p-6 max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--sn-red-soft)' }}>
            <Award className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Certifications</h1>
            <p className="text-sm text-muted-foreground">Earn verifiable proof of your sales skills</p>
          </div>
          {completed.length > 0 && (
            <div className="ml-auto px-3 py-1.5 rounded-xl text-sm font-semibold" style={{ background: 'var(--sn-green-soft)', color: 'var(--sn-green)' }}>
              {completed.length} earned
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => <div key={i} className="sn-skeleton h-52 rounded-2xl" />)}
          </div>
        ) : (
          <>
            {completed.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-green-400" /> Earned Certificates
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {completed.map(track => (
                    <CertificateCard key={track.track_id} track={track} onClaim={id => claim.mutate(id)} />
                  ))}
                </div>
              </div>
            )}

            <div>
              <h2 className="text-sm font-semibold text-foreground mb-3">Available Tracks</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {inProgress.map(track => (
                  <CertificateCard key={track.track_id} track={track} onClaim={id => claim.mutate(id)} />
                ))}
              </div>
            </div>

            {!inProgress.length && !completed.length && (
              <div className="text-center py-16 text-muted-foreground">
                <Award className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>No certification tracks available yet.</p>
              </div>
            )}
          </>
        )}

        {/* Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl px-4 py-3 border text-sm font-medium shadow-xl"
              style={{
                background: toast.type === 'success' ? 'var(--sn-green-soft)' : 'var(--sn-red-soft)',
                borderColor: toast.type === 'success' ? 'rgba(34,197,94,0.3)' : 'var(--sn-red-border)',
                color: toast.type === 'success' ? 'var(--sn-green)' : 'var(--sn-red)',
              }}
            >
              {toast.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AppShell>
  )
}
