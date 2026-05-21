'use client'

/**
 * CallLoadingModal — Human-parity voice call UI
 *
 * Flow:
 *  1. Modal opens → startRinging() (WS connects in background, isRinging=true)
 *  2. WS authenticates → backend sends {type:"ready"} → isWsReady=true
 *  3. 1.5 s ring animation plays → confirmPickup() → backend delivers opening greeting
 *  4. isConnected=true → active call UI
 *  5. User closes → stopRecording → disconnect → onClose(sessionId)
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { Mic, MicOff, PhoneOff } from 'lucide-react'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAudioRecorder } from '@/lib/audio/useAudioRecorder'
import { useAudioPlayback } from '@/lib/audio/useAudioPlayback'
import { useRingtone } from '@/lib/audio/useRingtone'
import { cn } from '@/lib/utils'

interface CallLoadingModalProps {
  isOpen: boolean
  sessionId: string
  token: string
  leadName: string
  leadRole: string
  leadCompany: string
  onClose: (sessionId?: string) => void
}

export function CallLoadingModal({
  isOpen,
  sessionId,
  token,
  leadName,
  leadRole,
  leadCompany,
  onClose,
}: CallLoadingModalProps) {
  const [callDuration, setCallDuration]   = useState(0)
  const [isMuted, setIsMuted]             = useState(false)
  const [micLevel, setMicLevel]           = useState(0)
  const micLevelSmoothRef                 = useRef(0)
  const pickupFiredRef                    = useRef(false)
  const playbackBargeInGuardUntilRef      = useRef(0)

  const {
    isConnected,
    isConnecting,
    isRinging,
    isWsReady,
    isAISpeaking,
    startRinging,
    confirmPickup,
    disconnect,
    endSession,
    sendAudio,
    sendInterrupt,
  } = useVoiceSessionStore()

  const { startRinging: playOutboundRingtone, stopRinging: stopOutboundRingtone } = useRingtone()

  const queueAudioRef = useRef<(b64: string) => void>(() => {})
  const clearQueueRef = useRef<() => void>(() => {})

  const { queueAudio, clearQueue, playbackBusyRef } = useAudioPlayback({
    sampleRate: 24000,
    onPlaybackStart: () => {
      playbackBargeInGuardUntilRef.current = Date.now() + 1300
    },
  })
  queueAudioRef.current = queueAudio
  clearQueueRef.current = clearQueue

  const initials = leadName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  // ── 1. Start ringing when modal opens ────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return
    pickupFiredRef.current = false

    if (sessionId && token) {
      startRinging(sessionId, token)
    }

    return () => {
      disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sessionId, token])

  // ── Mobile-style ring: from open until WS call is live (connecting + ringing) ──
  useEffect(() => {
    if (!isOpen) {
      stopOutboundRingtone()
      return
    }
    if (!isConnected) {
      void playOutboundRingtone()
    } else {
      stopOutboundRingtone()
    }
    return () => stopOutboundRingtone()
  }, [isOpen, isConnected, playOutboundRingtone, stopOutboundRingtone])

  // ── 2. Auto-pickup after 1.5 s once WS is ready ──────────────────────────
  useEffect(() => {
    if (!isWsReady || pickupFiredRef.current) return
    pickupFiredRef.current = true

    const t = setTimeout(() => {
      confirmPickup()
    }, 1500)
    return () => clearTimeout(t)
  }, [isWsReady, confirmPickup])

  // ── 3. Call duration timer (starts when connected) ───────────────────────
  useEffect(() => {
    if (!isConnected) { setCallDuration(0); return }
    const t = setInterval(() => setCallDuration(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [isConnected])

  useEffect(() => {
    if (!isConnected || isMuted) {
      micLevelSmoothRef.current = 0
      setMicLevel(0)
    }
  }, [isConnected, isMuted])

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60)
    return `${m.toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`
  }

  // ── Audio recording ───────────────────────────────────────────────────────
  const handleAudioData = useCallback(
    (base64Audio: string) => {
      if (!isMuted && isConnected) sendAudio(base64Audio)
    },
    [isMuted, isConnected, sendAudio],
  )

  const handleMicLevel = useCallback((raw: number) => {
    const s = micLevelSmoothRef.current * 0.62 + raw * 0.38
    micLevelSmoothRef.current = s
    setMicLevel(s)
  }, [])

  const { isRecording, startRecording, stopRecording } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.048,
    onAudioData: handleAudioData,
    onMicLevel: handleMicLevel,
    onSpeechStart: (maxAmplitude) => {
      if (isMuted) return
      if (Date.now() < playbackBargeInGuardUntilRef.current) return
      if (!isAISpeaking && !playbackBusyRef.current) return
      if (playbackBusyRef.current && maxAmplitude < 0.082) return
      sendInterrupt()
      clearQueue()
    },
  })

  // Single stable listener — avoids duplicate playback if queueAudio identity changes.
  useEffect(() => {
    const onAudio = (e: Event) => queueAudioRef.current((e as CustomEvent).detail.data)
    const onInterrupt = () => clearQueueRef.current()
    window.addEventListener('ai-audio', onAudio)
    window.addEventListener('ai-interrupt', onInterrupt)
    return () => {
      window.removeEventListener('ai-audio', onAudio)
      window.removeEventListener('ai-interrupt', onInterrupt)
    }
  }, [])

  // ── Start/stop recording with connection state ────────────────────────────
  useEffect(() => {
    if (isOpen && isConnected && !isRecording)  startRecording()
  }, [isOpen, isConnected, isRecording, startRecording])

  useEffect(() => {
    if ((!isOpen || !isConnected) && isRecording) stopRecording()
  }, [isOpen, isConnected, isRecording, stopRecording])

  // ── End call ─────────────────────────────────────────────────────────────
  const handleClose = async () => {
    if (isRecording) stopRecording()
    clearQueue()
    try {
      endSession()
    } catch {
      /* ignore */
    }
    await new Promise(r => setTimeout(r, 150))
    disconnect()
    await new Promise(r => setTimeout(r, 80))
    onClose(sessionId)
  }

  if (!isOpen) return null

  // ── Determine UI phase ────────────────────────────────────────────────────
  const phase: 'connecting' | 'ringing' | 'active' =
    isConnected ? 'active' : isRinging ? 'ringing' : 'connecting'

  const phaseLabel = {
    connecting: 'Connecting…',
    ringing:    'Ringing…',
    active:     'Call in progress',
  }[phase]

  const phaseDot = {
    connecting: 'bg-yellow-400 animate-pulse',
    ringing:    'bg-[color:var(--blue)] animate-ping',
    active:     'bg-green-400',
  }[phase]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative rounded-3xl shadow-2xl w-full max-w-md mx-4 overflow-hidden"
        style={{ background: 'var(--s1)', border: '1px solid var(--line2)' }}
      >
        {/* Avatar + name */}
        <div className="flex flex-col items-center pt-10 pb-6 px-8">
          {/* Avatar ring — pulses while ringing */}
          <div className={cn(
            'relative w-24 h-24 rounded-full flex items-center justify-center mb-4',
            'border-4',
            phase === 'ringing'
              ? 'border-[color:var(--blue)] shadow-[0_0_0_8px_color-mix(in_oklab,var(--blue)_18%,transparent)]'
              : phase === 'active'
              ? 'border-green-500/40'
              : 'border-[color:var(--line2)]',
          )}>
            <span
              className="text-3xl font-bold"
              style={{ color: 'hsl(var(--foreground))' }}
            >
              {initials}
            </span>

            {/* Animated ring for ringing phase */}
            {phase === 'ringing' && (
              <span className="absolute inset-0 rounded-full border-4 border-[color:color-mix(in_oklab,var(--blue)_38%,transparent)] animate-ping" />
            )}
          </div>

          <h2 className="text-xl font-bold" style={{ color: 'hsl(var(--foreground))' }}>
            {leadName}
          </h2>
          <p className="text-sm mt-0.5" style={{ color: 'hsl(var(--muted-foreground))' }}>
            {leadRole} at {leadCompany}
          </p>
        </div>

        {/* Status + timer */}
        <div className="text-center pb-4 px-8">
          <div className="flex items-center justify-center gap-2 mb-3">
            <span className={cn('w-2 h-2 rounded-full', phaseDot)} />
            <span className="text-sm font-medium" style={{ color: 'hsl(var(--muted-foreground))' }}>
              {phaseLabel}
            </span>
          </div>

          <p className="text-5xl font-black tabular-nums" style={{ color: 'hsl(var(--foreground))' }}>
            {formatTime(callDuration)}
          </p>
        </div>

        {/* Waveform: AI speaking (primary) vs live mic (green) vs idle */}
        <div className="flex items-center justify-center gap-[3px] h-20 px-8 mb-2">
          {Array.from({ length: 36 }).map((_, i) => {
            const userListening =
              phase === 'active' && isConnected && !isMuted && !isAISpeaking && !isRinging
            const barPhase = (i * 0.42) % (Math.PI * 2)
            const spectrum = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(barPhase))
            const userH =
              userListening ? `${6 + micLevel * 48 * spectrum}px` : undefined
            const greenAlpha = userListening ? 0.18 + Math.min(1, micLevel * 1.15) * 0.82 : 0
            return (
              <div
                key={i}
                className="w-1.5 rounded-full transition-[height] duration-75 ease-out"
                style={{
                  background: isAISpeaking
                    ? `var(--blue)`
                    : userListening
                      ? `rgb(34 197 94 / ${greenAlpha})`
                      : isConnected
                        ? 'hsl(var(--muted-foreground) / 0.35)'
                        : 'hsl(var(--muted-foreground) / 0.15)',
                  animation: (isAISpeaking || isRinging)
                    ? `callWave 1.2s ease-in-out ${i * 0.04}s infinite`
                    : 'none',
                  height:
                    isAISpeaking || isRinging
                      ? undefined
                      : userListening
                        ? userH
                        : '8px',
                }}
              />
            )
          })}
        </div>

        {/* Hint text */}
        <p className="text-center text-xs pb-2" style={{ color: 'hsl(var(--muted-foreground))' }}>
          {phase === 'connecting' && 'Setting up secure channel…'}
          {phase === 'ringing'    && 'Waiting for prospect to answer…'}
          {phase === 'active'     && (isMuted ? 'Microphone muted' : 'Speak naturally — Hatch is listening')}
        </p>

        {/* Action buttons */}
        <div className="flex items-center justify-center gap-6 py-6 px-8 border-t" style={{ borderColor: 'var(--line2)' }}>
          {/* Mute button — only show when active */}
          {isConnected && (
            <button
              onClick={() => setIsMuted(v => !v)}
              className={cn(
                'w-14 h-14 rounded-full flex items-center justify-center transition-all',
                isMuted
                  ? 'bg-yellow-500/20 border-2 border-yellow-500/50'
                  : 'border-2 border-[color:var(--line2)] hover:bg-[color:var(--s2)]',
              )}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted
                ? <MicOff className="w-6 h-6 text-yellow-400" />
                : <Mic    className="w-6 h-6" style={{ color: 'hsl(var(--muted-foreground))' }} />
              }
            </button>
          )}

          {/* End call button */}
          <button
            onClick={handleClose}
            className="w-16 h-16 rounded-full flex items-center justify-center transition-all shadow-lg"
            style={{ background: 'var(--blue)' }}
            aria-label="End call"
          >
            <PhoneOff className="w-7 h-7 text-white" />
          </button>
        </div>
      </div>

      <style jsx global>{`
        @keyframes callWave {
          0%, 100% { height: 6px;  }
          50%       { height: 52px; }
        }
      `}</style>
    </div>
  )
}
