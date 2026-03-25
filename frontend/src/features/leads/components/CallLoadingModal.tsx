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
  const pickupFiredRef                    = useRef(false)
  const ringIntervalRef                  = useRef<number | null>(null)
  const audioCtxRef                      = useRef<AudioContext | null>(null)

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

  const queueAudioRef = useRef<(b64: string) => void>(() => {})
  const clearQueueRef = useRef<() => void>(() => {})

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

  const { isRecording, startRecording, stopRecording } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 100,
    onAudioData: handleAudioData,
    onSpeechStart: () => {
      if (isMuted || !isAISpeaking) return
      sendInterrupt()
      clearQueue()
    },
  })

  const { queueAudio, clearQueue } = useAudioPlayback({ sampleRate: 24000 })
  queueAudioRef.current = queueAudio
  clearQueueRef.current = clearQueue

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

  // ── Determine UI phase ────────────────────────────────────────────────────
  const phase: 'connecting' | 'ringing' | 'active' =
    isConnected ? 'active' : isRinging ? 'ringing' : 'connecting'
  const shouldRingSound = !isConnected && (isConnecting || isRinging)

  const stopRingSound = () => {
    if (ringIntervalRef.current) {
      window.clearInterval(ringIntervalRef.current)
      ringIntervalRef.current = null
    }
    // Closing the context stops any pending oscillators.
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }

  const startRingSound = async () => {
    if (ringIntervalRef.current) return
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return

      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContextCtor()
      }
      await audioCtxRef.current.resume()

      const playBeep = () => {
        const ctx = audioCtxRef.current
        if (!ctx) return

        const osc = ctx.createOscillator()
        osc.type = 'sine'

        // Two-note ring: 440Hz then 660Hz.
        const baseFreq = Math.random() > 0.5 ? 440 : 660
        osc.frequency.value = baseFreq

        const gain = ctx.createGain()
        gain.gain.value = 0.02
        osc.connect(gain)
        gain.connect(ctx.destination)

        const now = ctx.currentTime
        osc.start(now)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14)
        osc.stop(now + 0.16)
      }

      playBeep()
      ringIntervalRef.current = window.setInterval(playBeep, 2000)
    } catch {
      // Browsers may block audio until user gesture; failing silently is ok.
    }
  }

  // Ringing sound while connecting/ringing (not during active call).
  useEffect(() => {
    if (!isOpen || !shouldRingSound) {
      stopRingSound()
      return
    }
    startRingSound()
    return () => stopRingSound()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, shouldRingSound])

  if (!isOpen) return null

  const phaseLabel = {
    connecting: 'Connecting…',
    ringing:    'Ringing…',
    active:     'Call in progress',
  }[phase]

  const phaseDot = {
    connecting: 'bg-yellow-400 animate-pulse',
    ringing:    'bg-blue-400 animate-ping',
    active:     'bg-green-400',
  }[phase]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Modal */}
      <div
        className="relative rounded-3xl shadow-2xl w-full max-w-md mx-4 overflow-hidden"
        style={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}
      >
        {/* Avatar + name */}
        <div className="flex flex-col items-center pt-10 pb-6 px-8">
          {/* Avatar ring — pulses while ringing */}
          <div className={cn(
            'relative w-24 h-24 rounded-full flex items-center justify-center mb-4',
            'border-4',
            phase === 'ringing'
              ? 'border-blue-500/60 shadow-[0_0_0_8px_rgba(59,130,246,0.15)]'
              : phase === 'active'
              ? 'border-green-500/40'
              : 'border-border',
          )}>
            <span
              className="text-3xl font-bold"
              style={{ color: 'hsl(var(--foreground))' }}
            >
              {initials}
            </span>

            {/* Animated ring for ringing phase */}
            {phase === 'ringing' && (
              <span className="absolute inset-0 rounded-full border-4 border-blue-500/30 animate-ping" />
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

        {/* Waveform */}
        <div className="flex items-center justify-center gap-[3px] h-20 px-8 mb-2">
          {Array.from({ length: 36 }).map((_, i) => (
            <div
              key={i}
              className="w-1.5 rounded-full"
              style={{
                background: isAISpeaking
                  ? `hsl(var(--primary))`
                  : isConnected
                  ? 'rgba(255,255,255,0.25)'
                  : 'rgba(255,255,255,0.10)',
                animation: (isAISpeaking || isRinging)
                  ? `callWave 1.2s ease-in-out ${i * 0.04}s infinite`
                  : 'none',
                height: (isAISpeaking || isRinging) ? undefined : '8px',
              }}
            />
          ))}
        </div>

        {/* Hint text */}
        <p className="text-center text-xs pb-2" style={{ color: 'hsl(var(--muted-foreground))' }}>
          {phase === 'connecting' && 'Setting up secure channel…'}
          {phase === 'ringing'    && 'Waiting for prospect to answer…'}
          {phase === 'active'     && (isMuted ? 'Microphone muted' : 'Speak naturally — AI is listening')}
        </p>

        {/* Action buttons */}
        <div className="flex items-center justify-center gap-6 py-6 px-8 border-t" style={{ borderColor: 'hsl(var(--border))' }}>
          {/* Mute button — only show when active */}
          {isConnected && (
            <button
              onClick={() => setIsMuted(v => !v)}
              className={cn(
                'w-14 h-14 rounded-full flex items-center justify-center transition-all',
                isMuted
                  ? 'bg-yellow-500/20 border-2 border-yellow-500/50'
                  : 'border-2 border-border hover:bg-muted',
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
            style={{ background: 'hsl(var(--primary))' }}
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
