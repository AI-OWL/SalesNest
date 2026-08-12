'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Building2, Cpu, HeartPulse, Mic, MicOff, Phone, PhoneOff } from 'lucide-react'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import { cn } from '@/lib/utils'
import { playLandingTts, playLandingTtsResponse, stopLandingTts } from '@/lib/landingTts'

type PersonaId = 'jordan' | 'maya'
type CallStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

type Persona = {
  id: PersonaId
  name: string
  title: string
  gender: 'male' | 'female'
  opening: string
  hook: string
  icon: typeof Cpu
}

type Line = { role: 'user' | 'assistant'; content: string }

const PERSONAS: Persona[] = [
  {
    id: 'jordan',
    name: 'Jordan Hale',
    title: 'VP Operations, Northline SaaS',
    gender: 'male',
    opening: 'Yeah, this is Jordan. Who is this, and what is this about?',
    hook: 'Skeptical buyer. Comparing you to the status quo.',
    icon: Cpu,
  },
  {
    id: 'maya',
    name: 'Maya Patel',
    title: 'Practice manager, Riverside Clinic',
    gender: 'female',
    opening: 'Hi, Maya Patel, Riverside Clinic. I only have a couple of minutes.',
    hook: 'Warm, rushed, protective of staff time.',
    icon: HeartPulse,
  },
]

function getSpeechRecognition(): SpeechRecognition | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognition
    webkitSpeechRecognition?: new () => SpeechRecognition
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

export function VoiceShowcase() {
  const [personaId, setPersonaId] = useState<PersonaId>('jordan')
  const [status, setStatus] = useState<CallStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [level, setLevel] = useState(0.06)
  const recRef = useRef<SpeechRecognition | null>(null)
  const liveRef = useRef(false)
  const busyRef = useRef(false)
  const historyRef = useRef<Line[]>([])
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const draftRef = useRef('')
  const personaIdRef = useRef<PersonaId>(personaId)
  personaIdRef.current = personaId
  const persona = PERSONAS.find((p) => p.id === personaId) ?? PERSONAS[0]

  const pulse = status === 'speaking' || status === 'listening' || status === 'thinking'
  useEffect(() => {
    if (!pulse) {
      setLevel(0.06)
      return
    }
    let raf = 0
    const tick = (t: number) => {
      const amp = status === 'speaking' ? 0.55 : status === 'thinking' ? 0.42 : 0.32
      setLevel(0.2 + amp * (0.5 + 0.5 * Math.sin(t / 130)))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [pulse, status])

  const clearCommit = useCallback(() => {
    if (commitTimerRef.current) {
      clearTimeout(commitTimerRef.current)
      commitTimerRef.current = null
    }
    draftRef.current = ''
  }, [])

  const stopRec = useCallback(() => {
    clearCommit()
    try {
      recRef.current?.stop()
    } catch {
      /* ignore */
    }
    recRef.current = null
  }, [clearCommit])

  const hangUp = useCallback(() => {
    liveRef.current = false
    busyRef.current = false
    stopRec()
    stopLandingTts()
    setStatus('idle')
    historyRef.current = []
  }, [stopRec])

  useEffect(() => () => hangUp(), [hangUp])

  const sendTurn = async (userText: string) => {
    if (!liveRef.current || busyRef.current) return
    const trimmed = userText.trim()
    if (!trimmed) {
      setStatus('listening')
      return
    }
    busyRef.current = true
    stopRec()
    const id = personaIdRef.current
    const userLine: Line = { role: 'user', content: trimmed }
    historyRef.current = [...historyRef.current, userLine]
    setStatus('thinking')
    try {
      const res = await fetch('/api/landing/voice-practice/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          persona_id: id,
          user_text: trimmed,
          history: historyRef.current.slice(0, -1),
        }),
      })
      if (!res.ok) {
        throw new Error('Turn failed')
      }
      const encoded = res.headers.get('X-Buyer-Reply') || ''
      const reply = encoded ? decodeURIComponent(encoded) : ''
      if (reply) {
        const assistant: Line = { role: 'assistant', content: reply }
        historyRef.current = [...historyRef.current, assistant]
      }
      if (!liveRef.current) return
      setStatus('speaking')
      const audio = await playLandingTtsResponse(res)
      await new Promise<void>((resolve) => {
        audio.addEventListener('ended', () => resolve(), { once: true })
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return
      setError('The buyer dropped for a second. Tap the mic and try again.')
    } finally {
      busyRef.current = false
      if (liveRef.current) startListening()
    }
  }

  const startListening = () => {
    if (!liveRef.current || busyRef.current) return
    setError(null)
    stopRec()
    const rec = getSpeechRecognition()
    if (!rec) {
      setError('Voice input needs Chrome or Edge. Tap the mic after switching.')
      return
    }
    rec.lang = 'en-US'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (event: SpeechRecognitionEvent) => {
      let finalText = ''
      let live = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || ''
        if (event.results[i].isFinal) finalText += piece
        else live += piece
      }
      const spoken = (finalText || live).trim()
      if (finalText.trim()) {
        clearCommit()
        void sendTurn(finalText)
        return
      }
      if (spoken) {
        draftRef.current = spoken
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current)
        commitTimerRef.current = setTimeout(() => {
          const ready = draftRef.current.trim()
          if (ready) void sendTurn(ready)
        }, 550)
      }
    }
    rec.onerror = () => {
      if (liveRef.current && !busyRef.current) setStatus('listening')
    }
    rec.onend = () => {
      if (recRef.current !== rec) return
      recRef.current = null
      if (liveRef.current && !busyRef.current) {
        window.setTimeout(() => {
          if (liveRef.current && !busyRef.current && !recRef.current) startListening()
        }, 80)
      }
    }
    recRef.current = rec
    setStatus('listening')
    try {
      rec.start()
    } catch {
      /* already started */
    }
  }

  const startCall = async () => {
    setError(null)
    stopLandingTts()
    const id = personaIdRef.current
    const selected = PERSONAS.find((p) => p.id === id) ?? PERSONAS[0]
    liveRef.current = true
    busyRef.current = true
    historyRef.current = [{ role: 'assistant', content: selected.opening }]
    setStatus('connecting')
    try {
      const audio = await playLandingTts(`/api/landing/voice-practice/opening/${id}`)
      await new Promise<void>((resolve) => {
        audio.addEventListener('ended', () => resolve(), { once: true })
      })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError('Could not connect the line. Check the API is running.')
        hangUp()
        return
      }
    }
    busyRef.current = false
    if (liveRef.current) startListening()
  }

  const inCall = status !== 'idle'
  const firstName = persona.name.split(' ')[0]
  const statusLabel =
    status === 'connecting'
      ? `${firstName} is picking up…`
      : status === 'thinking'
        ? `${firstName} is thinking…`
        : status === 'speaking'
          ? `${firstName} is speaking…`
          : status === 'listening'
            ? 'Your turn. Speak as the sales rep.'
            : 'Pick a buyer, then start the call'

  return (
    <section id="voice" className="relative overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(4rem,9vh,6.5rem)]">
      <div
        className="pointer-events-none absolute left-[12%] top-[18%] h-52 w-52 rounded-full bg-[#4f8ef7]/10 blur-3xl"
        aria-hidden
      />
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 max-w-2xl">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
            Voice practice
          </p>
          <h2 className="mt-3 font-display text-[clamp(28px,4vw,44px)] font-bold tracking-[-0.035em] text-[color:var(--text)]">
            Practice that sounds like the{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">real call</em>
          </h2>
          <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--text-40)]">
            You are the sales rep. They are the buyer. One discovery scenario. Qualify the need,
            handle an objection, ask for the next step.
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2 lg:items-stretch">
          <div className="flex h-full flex-col overflow-hidden rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]">
            {PERSONAS.map((p) => {
              const Icon = p.icon
              const active = p.id === personaId
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={inCall}
                  onClick={() => {
                    setPersonaId(p.id)
                    historyRef.current = []
                    setError(null)
                  }}
                  className={cn(
                    'flex min-h-0 flex-1 items-center gap-3.5 border-b border-[color:var(--line2)] px-5 py-4 text-left transition-colors',
                    active ? 'bg-[#4f8ef7]/10' : 'hover:bg-[color:var(--s1)]',
                    inCall && !active && 'opacity-50',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-[#4f8ef7]',
                      active
                        ? 'border-[#4f8ef7]/40 bg-[#4f8ef7]/15'
                        : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[color:var(--text)]">{p.name}</span>
                      <span className="text-[10px] font-medium uppercase tracking-wider text-[color:var(--text-40)]">
                        {p.gender === 'male' ? 'Male voice' : 'Female voice'}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-[color:var(--text-40)]">{p.title}</span>
                    <span className="mt-1.5 block text-sm leading-relaxed text-[color:var(--text-60)]">
                      {p.hook}
                    </span>
                  </span>
                </button>
              )
            })}

            <div className="flex flex-1 flex-col justify-center px-5 py-4">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#4f8ef7]">
                <Building2 className="h-3.5 w-3.5" />
                Scenario
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--text-60)]">
                Outbound discovery. You dialed. They picked up. Live buyer, real objections, no
                script on their side.
              </p>
            </div>
          </div>

          <div className="flex h-full flex-col rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]">
            <div className="flex shrink-0 items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[color:var(--text)]">{persona.name}</p>
                <p className="text-xs text-[color:var(--text-40)]">{statusLabel}</p>
              </div>
              {inCall ? (
                <button
                  type="button"
                  onClick={hangUp}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f07178]/15 px-3 py-1.5 text-xs font-semibold text-[#f07178]"
                >
                  <PhoneOff className="h-3.5 w-3.5" />
                  End
                </button>
              ) : null}
            </div>

            <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-3">
              <div className="h-[148px] w-[148px] sm:h-[168px] sm:w-[168px]">
                <VoicePoweredOrb
                  hue={-18}
                  enableVoiceControl={false}
                  externalLevel={level}
                  className="rounded-full"
                />
              </div>
            </div>

            {error ? <p className="mb-2 text-center text-xs text-[#f07178]">{error}</p> : null}

            <div className="flex shrink-0 justify-center">
              {inCall ? (
                <button
                  type="button"
                  onClick={() => {
                    if (status === 'speaking') stopLandingTts()
                    startListening()
                  }}
                  disabled={status === 'thinking' || status === 'connecting'}
                  className={cn(
                    'flex h-12 w-12 items-center justify-center rounded-full border-0 text-white transition-transform hover:scale-105 disabled:opacity-50',
                    status === 'listening'
                      ? 'bg-[#4f8ef7] shadow-[0_0_28px_rgba(79,142,247,0.45)]'
                      : 'bg-[#1c2230]',
                  )}
                  aria-label={status === 'listening' ? 'Listening' : 'Speak'}
                >
                  {status === 'listening' ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCall()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_40px_-12px_rgba(79,142,247,0.45)] hover:bg-[#3d7de0]"
                >
                  <Phone className="h-4 w-4" />
                  Start practice call
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
