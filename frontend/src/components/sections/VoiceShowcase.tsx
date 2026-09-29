'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Building2, Check, Lock, Mic, MicOff, Phone, PhoneOff } from 'lucide-react'
import type { CountryCode } from 'libphonenumber-js'
import { ActionSearchBar } from '@/components/ui/action-searchbar'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import { cn } from '@/lib/utils'
import { playLandingTts, playLandingTtsResponse, stopLandingTts } from '@/lib/landingTts'
import {
  practiceHeaders,
  readApiError,
  type GateResult,
  type PracticeCatalog,
  type PracticeDomain,
  type PracticeScenario,
  type ScenarioDraft,
} from '@/components/sections/voicePracticeApi'
import {
  countryOptions,
  isDeliverableEmail,
  phoneLooksValid,
  toE164,
} from '@/components/sections/practiceContact'
import {
  firebasePhoneConfigured,
  firebasePhoneMessage,
  sendFirebasePhoneCode,
} from '@/lib/firebasePhone'
import type { ConfirmationResult } from 'firebase/auth'

type CallStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'
type Step = 'domain' | 'scenario' | 'contact' | 'verify' | 'call'
type Line = { role: 'user' | 'assistant'; content: string }

const STEPS: { id: Step; label: string }[] = [
  { id: 'domain', label: 'Domain' },
  { id: 'scenario', label: 'Scenario' },
  { id: 'contact', label: 'Verify' },
  { id: 'call', label: 'Call' },
]

function stepIndex(step: Step) {
  if (step === 'verify') return 2
  return STEPS.findIndex((item) => item.id === step)
}

function getSpeechRecognition(): SpeechRecognition | null {
  const w = window as Window & {
    SpeechRecognition?: new () => SpeechRecognition
    webkitSpeechRecognition?: new () => SpeechRecognition
  }
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
  return Ctor ? new Ctor() : null
}

export function VoiceShowcase() {
  const [catalog, setCatalog] = useState<PracticeCatalog | null>(null)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [customDomain, setCustomDomain] = useState('')
  const [step, setStep] = useState<Step>('domain')
  const [domain, setDomain] = useState<PracticeDomain | null>(null)
  const [draft, setDraft] = useState<ScenarioDraft | null>(null)
  const [scenarioId, setScenarioId] = useState<string | null>(null)
  const [scenariosLoading, setScenariosLoading] = useState(false)
  const [scenarioError, setScenarioError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('US')
  const [phone, setPhone] = useState('')
  const countries = useMemo(() => countryOptions(), [])
  const [emailCode, setEmailCode] = useState('')
  const [phoneCode, setPhoneCode] = useState('')
  const [lead, setLead] = useState<GateResult | null>(null)
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [formBusy, setFormBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)

  const [status, setStatus] = useState<CallStatus>('idle')
  const [error, setError] = useState<string | null>(null)
  const [level, setLevel] = useState(0.06)
  const recRef = useRef<SpeechRecognition | null>(null)
  const liveRef = useRef(false)
  const busyRef = useRef(false)
  const historyRef = useRef<Line[]>([])
  const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const draftRef = useRef('')
  const scenarioIdRef = useRef<string | null>(scenarioId)
  const sessionRef = useRef<string | null>(sessionToken)
  scenarioIdRef.current = scenarioId
  sessionRef.current = sessionToken

  const scenario = draft?.scenarios.find((item) => item.id === scenarioId) ?? null
  const domains = catalog?.domains ?? []
  const phoneConfirmRef = useRef<ConfirmationResult | null>(null)

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError(null)
    try {
      const res = await fetch('/api/landing/voice-practice/catalog', { cache: 'no-store' })
      if (!res.ok) throw new Error(await readApiError(res))
      setCatalog((await res.json()) as PracticeCatalog)
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Could not load practice scenarios.')
    } finally {
      setCatalogLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadCatalog()
  }, [loadCatalog])

  const loadScenarios = async (choice: { domain_id?: string; domain_name?: string; label: string }) => {
    setScenariosLoading(true)
    setScenarioError(null)
    setScenarioId(null)
    setLead(null)
    setSessionToken(null)
    sessionRef.current = null
    setDomain({ id: choice.domain_id || 'custom', label: choice.label })
    setStep('scenario')
    try {
      const res = await fetch('/api/landing/voice-practice/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain_id: choice.domain_id || '',
          domain_name: choice.domain_name || '',
        }),
      })
      if (!res.ok) throw new Error(await readApiError(res))
      const payload = (await res.json()) as ScenarioDraft
      setDraft(payload)
      setDomain({ id: payload.domain_id, label: payload.domain_label })
    } catch (err) {
      setDraft(null)
      setScenarioError(err instanceof Error ? err.message : 'Could not write scenarios for that industry.')
    } finally {
      setScenariosLoading(false)
    }
  }

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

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
    const token = sessionRef.current
    const wasLive = liveRef.current
    liveRef.current = false
    busyRef.current = false
    stopRec()
    stopLandingTts()
    setStatus('idle')
    historyRef.current = []
    if (wasLive && token) {
      void fetch('/api/landing/voice-practice/session/end', {
        method: 'POST',
        headers: practiceHeaders(token),
      })
    }
  }, [stopRec])

  useEffect(() => () => hangUp(), [hangUp])

  const sendTurn = async (userText: string) => {
    if (!liveRef.current || busyRef.current) return
    const trimmed = userText.trim()
    if (!trimmed) {
      setStatus('listening')
      return
    }
    const token = sessionRef.current
    const id = scenarioIdRef.current
    if (!token || !id) {
      setError('Verify your email and mobile number before continuing.')
      hangUp()
      return
    }
    busyRef.current = true
    stopRec()
    const userLine: Line = { role: 'user', content: trimmed }
    historyRef.current = [...historyRef.current, userLine]
    setStatus('thinking')
    try {
      const res = await fetch('/api/landing/voice-practice/reply', {
        method: 'POST',
        headers: practiceHeaders(token),
        body: JSON.stringify({
          persona_id: id,
          user_text: trimmed,
          history: historyRef.current.slice(0, -1),
          session_token: token,
        }),
      })
      if (!res.ok) {
        throw new Error(await readApiError(res))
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
      setError(err instanceof Error ? err.message : 'The prospect dropped for a second. Tap the mic and try again.')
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
    const token = sessionRef.current
    const id = scenarioIdRef.current
    if (!token || !id || !scenario) {
      setError('Verify your email and mobile number before starting the call.')
      setStep(sessionToken ? 'call' : 'contact')
      return
    }
    liveRef.current = true
    busyRef.current = true
    historyRef.current = []
    setStatus('connecting')
    try {
      const started = await fetch('/api/landing/voice-practice/session/start', {
        method: 'POST',
        headers: practiceHeaders(token),
      })
      if (!started.ok) {
        throw new Error(await readApiError(started))
      }
      const audio = await playLandingTts(
        `/api/landing/voice-practice/opening/${encodeURIComponent(id)}?session=${encodeURIComponent(token)}`,
        { headers: { 'X-Practice-Session': token }, cache: 'no-store' },
      )
      await new Promise<void>((resolve) => {
        audio.addEventListener('ended', () => resolve(), { once: true })
      })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Could not connect the line. Check the API is running.')
        liveRef.current = false
        busyRef.current = false
        setStatus('idle')
        return
      }
    }
    busyRef.current = false
    if (liveRef.current) startListening()
  }

  const textPhoneCode = async (phoneE164: string) => {
    const container = document.getElementById('practice-recaptcha')
    if (!container) throw new Error('Refresh the page and try the text again.')
    phoneConfirmRef.current = await sendFirebasePhoneCode(phoneE164, container)
  }

  const sendCodes = async () => {
    if (!draft || !scenario) return
    const destination = toE164(phone, phoneCountry)
    if (!isDeliverableEmail(email) || !destination) {
      setFormError('Enter a valid email and mobile number before we send the codes.')
      return
    }
    if (!firebasePhoneConfigured()) {
      setFormError('Phone texts need the Firebase web config before they can be sent.')
      return
    }
    setFormBusy(true)
    setFormError(null)
    try {
      const res = await fetch('/api/landing/voice-practice/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          phone: destination,
          draft_id: draft.draft_id,
          scenario_id: scenario.id,
        }),
      })
      if (!res.ok) throw new Error(await readApiError(res))
      const payload = (await res.json()) as GateResult
      setLead(payload)
      setEmailCode('')
      setPhoneCode('')
      setSessionToken(null)
      sessionRef.current = null
      await textPhoneCode(destination)
      setStep('verify')
      setResendIn(20)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send the codes.')
    } finally {
      setFormBusy(false)
    }
  }

  const confirmCodes = async () => {
    if (!lead) return
    const confirmation = phoneConfirmRef.current
    if (!confirmation) {
      setFormError('The text has not been sent yet. Resend the codes.')
      return
    }
    setFormBusy(true)
    setFormError(null)
    try {
      const emailCheck = await fetch('/api/landing/voice-practice/gate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: lead.lead_id,
          email_code: emailCode,
        }),
      })
      if (!emailCheck.ok) throw new Error(await readApiError(emailCheck))
      let credential
      try {
        credential = await confirmation.confirm(phoneCode)
      } catch (err) {
        throw new Error(firebasePhoneMessage(err))
      }
      const firebaseIdToken = await credential.user.getIdToken()
      const res = await fetch('/api/landing/voice-practice/gate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: lead.lead_id,
          email_code: emailCode,
          firebase_id_token: firebaseIdToken,
        }),
      })
      if (!res.ok) throw new Error(await readApiError(res))
      const payload = (await res.json()) as { session_token?: string }
      if (!payload.session_token) throw new Error('The mobile code could not open the line. Try again.')
      setSessionToken(payload.session_token)
      sessionRef.current = payload.session_token
      setStep('call')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Those codes could not be verified.')
    } finally {
      setFormBusy(false)
    }
  }

  const resendCodes = async () => {
    if (!lead || resendIn > 0) return
    setFormBusy(true)
    setFormError(null)
    try {
      const res = await fetch('/api/landing/voice-practice/gate/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead_id: lead.lead_id }),
      })
      if (!res.ok) throw new Error(await readApiError(res))
      const payload = (await res.json()) as GateResult
      setLead(payload)
      setEmailCode('')
      setPhoneCode('')
      await textPhoneCode(payload.phone_e164)
      setResendIn(20)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not resend the codes.')
    } finally {
      setFormBusy(false)
    }
  }

  const resetScenario = () => {
    if (status !== 'idle') return
    setSessionToken(null)
    sessionRef.current = null
    setLead(null)
    setStep('scenario')
    setFormError(null)
    setError(null)
  }

  const inCall = status !== 'idle'
  const firstName = scenario?.buyer_name.split(' ')[0]
  const statusLabel =
    status === 'connecting'
      ? `${firstName} is picking up…`
      : status === 'thinking'
        ? `${firstName} is thinking…`
        : status === 'speaking'
          ? `${firstName} is speaking…`
          : status === 'listening'
            ? 'Your turn. Speak as the sales rep.'
            : sessionToken
              ? 'Verified. Start when you are ready.'
              : 'Verify email and mobile to open the line'

  const activeStep = stepIndex(step)

  return (
    <section id="voice" className="relative flex h-full min-h-0 flex-col overflow-hidden px-[clamp(16px,4vw,48px)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[4.75rem]">
      <div
        className="pointer-events-none absolute left-[12%] top-[18%] h-52 w-52 rounded-full bg-[#4f8ef7]/10 blur-3xl"
        aria-hidden
      />
      <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col">
        <div className="mb-3 shrink-0 max-w-2xl sm:mb-4">
          <p className="font-mono text-sn-xs font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
            Voice practice
          </p>
          <h2 className="mt-2 font-display text-[clamp(1.55rem,3vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[color:var(--text)]">
            Practice that sounds like the{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">real call</em>
          </h2>
          <p className="mt-2 hidden text-sn-sm leading-relaxed text-[color:var(--text-40)] sm:block">
            Pick an industry, or choose Other and type your own. We write two buyers for it, verify your
            email and mobile, then you take the call as the sales rep.
          </p>
        </div>

        <ol className="mb-3 flex shrink-0 flex-wrap gap-2">
          {STEPS.map((item, index) => {
            const done = index < activeStep
            const current = index === activeStep
            return (
              <li
                key={item.id}
                className={cn(
                  'rounded-full px-3 py-1 text-sn-xs font-semibold uppercase tracking-[0.14em]',
                  current && 'bg-[#4f8ef7] text-white',
                  done && 'bg-[#4f8ef7]/15 text-[#4f8ef7]',
                  !current && !done && 'bg-[color:var(--s2)] text-[color:var(--text-40)]',
                )}
              >
                {index + 1} {item.label}
              </li>
            )
          })}
        </ol>

        <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2 lg:items-stretch">
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]">
            {catalogLoading ? (
              <p className="px-5 py-8 text-sm text-[color:var(--text-40)]">Loading industries…</p>
            ) : catalogError ? (
              <div className="px-5 py-8">
                <p className="text-sm text-[#f07178]">{catalogError}</p>
                <button
                  type="button"
                  onClick={() => void loadCatalog()}
                  className="mt-3 text-sm font-semibold text-[#4f8ef7]"
                >
                  Try again
                </button>
              </div>
            ) : (
              <SetupPane
                step={step}
                domain={domain}
                scenario={scenario}
                scenarios={draft?.scenarios ?? []}
                customDomain={customDomain}
                domains={domains}
                scenariosLoading={scenariosLoading}
                scenarioError={scenarioError}
                onCustomDomain={setCustomDomain}
                onCustom={() =>
                  void loadScenarios({ domain_name: customDomain.trim(), label: customDomain.trim() })
                }
                onRetryScenarios={() =>
                  void loadScenarios(
                    domain && catalog?.domains.some((item) => item.id === domain.id)
                      ? { domain_id: domain.id, label: domain.label }
                      : { domain_name: domain?.label || customDomain, label: domain?.label || customDomain },
                  )
                }
                email={email}
                phoneCountry={phoneCountry}
                countries={countries}
                phone={phone}
                emailCode={emailCode}
                phoneCode={phoneCode}
                lead={lead}
                formError={formError}
                formBusy={formBusy}
                resendIn={resendIn}
                locked={inCall}
                onEmail={setEmail}
                onPhoneCountry={setPhoneCountry}
                onPhone={setPhone}
                onEmailCode={setEmailCode}
                onPhoneCode={setPhoneCode}
                onDomain={(item) => void loadScenarios({ domain_id: item.id, label: item.label })}
                onScenario={(id) => {
                  setScenarioId(id)
                  setLead(null)
                  setSessionToken(null)
                  setStep('contact')
                  setFormError(null)
                }}
                onBack={() => {
                  setFormError(null)
                  if (step === 'scenario') setStep('domain')
                  else if (step === 'contact') setStep('scenario')
                  else if (step === 'verify') setStep('contact')
                }}
                onSend={() => void sendCodes()}
                onVerify={() => void confirmCodes()}
                onResend={() => void resendCodes()}
                onChangeScenario={resetScenario}
              />
            )}
          </div>

          <div
            className={cn(
              'flex h-full min-h-0 flex-col rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]',
              step !== 'call' && 'max-lg:hidden',
            )}
          >
            <div className="flex shrink-0 items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[color:var(--text)]">
                  {scenario?.buyer_name ?? 'Practice line'}
                </p>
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
              <div className={cn('h-[148px] w-[148px] sm:h-[168px] sm:w-[168px]', !sessionToken && 'opacity-50')}>
                <VoicePoweredOrb
                  hue={-18}
                  enableVoiceControl={false}
                  externalLevel={level}
                  className="rounded-full"
                />
              </div>
              {!sessionToken ? (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-[color:var(--text-40)]">
                  <Lock className="h-3.5 w-3.5" />
                  Locked until both codes match
                </p>
              ) : null}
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
                  disabled={!sessionToken}
                  onClick={() => void startCall()}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_40px_-12px_rgba(79,142,247,0.45)] hover:bg-[#3d7de0] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Phone className="h-4 w-4" />
                  Start practice call
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div id="practice-recaptcha" />
    </section>
  )
}

function SetupPane({
  step,
  domain,
  scenario,
  scenarios,
  email,
  phoneCountry,
  countries,
  phone,
  emailCode,
  phoneCode,
  lead,
  formError,
  formBusy,
  resendIn,
  locked,
  customDomain,
  domains,
  scenariosLoading,
  scenarioError,
  onCustomDomain,
  onEmail,
  onPhoneCountry,
  onPhone,
  onEmailCode,
  onPhoneCode,
  onDomain,
  onCustom,
  onRetryScenarios,
  onScenario,
  onBack,
  onSend,
  onVerify,
  onResend,
  onChangeScenario,
}: {
  step: Step
  domain: PracticeDomain | null
  scenario: PracticeScenario | null
  scenarios: PracticeScenario[]
  email: string
  phoneCountry: CountryCode
  countries: { iso: CountryCode; name: string; dial: string }[]
  phone: string
  emailCode: string
  phoneCode: string
  lead: GateResult | null
  formError: string | null
  formBusy: boolean
  resendIn: number
  locked: boolean
  customDomain: string
  domains: PracticeDomain[]
  scenariosLoading: boolean
  scenarioError: string | null
  onCustomDomain: (value: string) => void
  onEmail: (value: string) => void
  onPhoneCountry: (value: CountryCode) => void
  onPhone: (value: string) => void
  onEmailCode: (value: string) => void
  onPhoneCode: (value: string) => void
  onDomain: (domain: PracticeDomain) => void
  onCustom: () => void
  onRetryScenarios: () => void
  onScenario: (id: string) => void
  onBack: () => void
  onSend: () => void
  onVerify: () => void
  onResend: () => void
  onChangeScenario: () => void
}) {
  const showBack = !locked && step !== 'domain' && step !== 'call'
  const emailValid = isDeliverableEmail(email)
  const phoneValid = phoneLooksValid(phone, phoneCountry)

  const heading = useMemo(() => {
    if (step === 'domain') return 'Choose an industry'
    if (step === 'scenario') return domain ? `${domain.label} scenarios` : 'Choose a scenario'
    if (step === 'contact') return 'Verify before the call'
    if (step === 'verify') return 'Enter both codes'
    return scenario ? scenario.buyer_name : 'Ready'
  }, [domain, scenario, step])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-[color:var(--line2)] px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-[color:var(--text)]">{heading}</p>
          {step === 'domain' ? (
            <p className="mt-0.5 text-xs text-[color:var(--text-40)]">Pick one. Choose Other if yours is not listed.</p>
          ) : null}
          {step === 'scenario' && domain ? (
            <p className="mt-0.5 text-xs text-[color:var(--text-40)]">{domain.label}</p>
          ) : null}
        </div>
        {showBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4f8ef7]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
        ) : null}
      </div>

      {step === 'domain' ? (
        <IndustrySelect
          domains={domains}
          customDomain={customDomain}
          onCustomDomain={onCustomDomain}
          onDomain={onDomain}
          onCustom={onCustom}
        />
      ) : null}

      {step === 'scenario' && scenariosLoading ? (
        <p className="px-5 py-8 text-sm text-[color:var(--text-40)]">
          Writing two scenarios for {domain?.label}…
        </p>
      ) : null}

      {step === 'scenario' && scenarioError ? (
        <div className="px-5 py-8">
          <p className="text-sm text-[#f07178]">{scenarioError}</p>
          <button type="button" onClick={onRetryScenarios} className="mt-3 text-sm font-semibold text-[#4f8ef7]">
            Try again
          </button>
        </div>
      ) : null}

      {step === 'scenario' && !scenariosLoading && !scenarioError
        ? scenarios.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={locked}
              onClick={() => onScenario(item.id)}
              className="flex flex-1 items-center gap-3.5 border-b border-[color:var(--line2)] px-5 py-4 text-left hover:bg-[#4f8ef7]/10"
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[color:var(--text)]">{item.buyer_name}</span>
                  <span className="text-sn-xs font-medium uppercase tracking-wider text-[color:var(--text-40)]">
                    {item.gender === 'male' ? 'Male voice' : 'Female voice'}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-[color:var(--text-40)]">
                  {item.label} · {item.buyer_title}
                </span>
                <span className="mt-1.5 block text-sm leading-relaxed text-[color:var(--text-60)]">{item.hook}</span>
              </span>
            </button>
          ))
        : null}

      {step === 'contact' ? (
        <form
          className="flex flex-1 flex-col gap-4 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            onSend()
          }}
        >
          <p className="text-sm leading-relaxed text-[color:var(--text-60)]">
            {scenario?.summary} We email a code and text a code. The practice line stays closed until both match.
            We keep the contact as a lead.
          </p>
          <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-40)]">
            Email
            <span className="relative mt-1.5 block">
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => onEmail(event.target.value)}
                placeholder="you@company.com"
                aria-invalid={email.length > 0 && !emailValid}
                className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 pr-10 text-sm font-normal normal-case tracking-normal text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
              />
              {emailValid ? <ValidMark /> : null}
            </span>
          </label>
          <div className="block text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-40)]">
            Mobile number
            <div className="mt-1.5 flex gap-2">
              <select
                aria-label="Country code"
                value={phoneCountry}
                onChange={(event) => onPhoneCountry(event.target.value as CountryCode)}
                className="w-[8.5rem] shrink-0 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-2 py-2.5 text-sm font-normal normal-case tracking-normal text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
              >
                {countries.map((item) => (
                  <option key={item.iso} value={item.iso}>
                    {item.iso} +{item.dial}
                  </option>
                ))}
              </select>
              <span className="relative min-w-0 flex-1">
                <input
                  required
                  type="tel"
                  autoComplete="tel-national"
                  value={phone}
                  onChange={(event) => onPhone(event.target.value)}
                  placeholder="415 555 2671"
                  aria-invalid={phone.length > 0 && !phoneValid}
                  className="w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 pr-10 text-sm font-normal normal-case tracking-normal text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
                />
                {phoneValid ? <ValidMark /> : null}
              </span>
            </div>
          </div>
          <p className="text-xs leading-relaxed text-[color:var(--text-40)]">
            Pick the country, then type the number. A green tick means we can send a code to it. We use this
            only to open the practice line and follow up about SalesNest.
          </p>
          {formError ? <p className="text-xs text-[#f07178]">{formError}</p> : null}
          <button
            type="submit"
            disabled={formBusy || !emailValid || !phoneValid}
            className="mt-auto inline-flex items-center justify-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0] disabled:opacity-50"
          >
            {formBusy ? 'Sending codes…' : 'Send verification codes'}
          </button>
        </form>
      ) : null}

      {step === 'verify' && lead ? (
        <form
          className="flex flex-1 flex-col gap-4 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            onVerify()
          }}
        >
          <p className="text-sm leading-relaxed text-[color:var(--text-60)]">
            Codes went to {lead.email} and {lead.phone_e164}. Enter both to open the line.
          </p>
          {lead.delivery_note ? <p className="text-xs text-[#f07178]">{lead.delivery_note}</p> : null}
          {lead.email_delivered && lead.sms_delivered ? (
            <p className="text-xs text-[#3dd68c]">Both codes are on the way. The line stays closed until they match.</p>
          ) : null}
          <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-40)]">
            Email code
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={emailCode}
              onChange={(event) => onEmailCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-1.5 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-sm font-normal tracking-[0.2em] text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
            />
          </label>
          <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-40)]">
            Mobile code
            <input
              required
              inputMode="numeric"
              maxLength={6}
              value={phoneCode}
              onChange={(event) => onPhoneCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              className="mt-1.5 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-sm font-normal tracking-[0.2em] text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
            />
          </label>
          {formError ? <p className="text-xs text-[#f07178]">{formError}</p> : null}
          <div className="mt-auto flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={formBusy || resendIn > 0}
              onClick={onResend}
              className="text-xs font-semibold text-[#4f8ef7] disabled:opacity-40"
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend codes'}
            </button>
            <button
              type="submit"
              disabled={formBusy || emailCode.length < 6 || phoneCode.length < 6}
              className="inline-flex items-center justify-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0] disabled:opacity-50"
            >
              {formBusy ? 'Checking…' : 'Verify and continue'}
            </button>
          </div>
        </form>
      ) : null}

      {step === 'call' && scenario ? (
        <div className="flex flex-1 flex-col justify-center px-5 py-5">
          <p className="flex items-center gap-2 text-sn-xs font-semibold uppercase tracking-[0.16em] text-[#4f8ef7]">
            <Building2 className="h-3.5 w-3.5" />
            {domain?.label} · {scenario.label}
          </p>
          <p className="mt-2 text-sm font-semibold text-[color:var(--text)]">{scenario.buyer_name}</p>
          <p className="mt-1 text-xs text-[color:var(--text-40)]">{scenario.buyer_title}</p>
          <p className="mt-3 text-sm leading-relaxed text-[color:var(--text-60)]">{scenario.summary}</p>
          {!locked ? (
            <button
              type="button"
              onClick={onChangeScenario}
              className="mt-4 self-start text-xs font-semibold text-[#4f8ef7]"
            >
              Choose a different scenario
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function IndustrySelect({
  domains,
  customDomain,
  onCustomDomain,
  onDomain,
  onCustom,
}: {
  domains: PracticeDomain[]
  customDomain: string
  onCustomDomain: (value: string) => void
  onDomain: (domain: PracticeDomain) => void
  onCustom: () => void
}) {
  const [otherOpen, setOtherOpen] = useState(false)
  const actions = useMemo(
    () => domains.map((item) => ({ id: item.id, label: item.label })),
    [domains],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 py-4">
      <ActionSearchBar
        actions={actions}
        alwaysOpen
        className="flex min-h-0 flex-1 flex-col"
        listClassName="flex min-h-0 flex-1 flex-col overflow-hidden"
        label="Search industries"
        placeholder="Search industries"
        onQueryChange={() => setOtherOpen(false)}
        onSelect={(action) => {
          const selected = domains.find((item) => item.id === action.id)
          if (selected) onDomain(selected)
        }}
        empty={(query) => (
          <div>
            <p className="text-sm text-[color:var(--text-40)]" role="status">
              No industry matches “{query}”.
            </p>
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setOtherOpen(true)}
              className="mt-1 text-sm font-semibold text-[#4f8ef7]"
            >
              Other
            </button>
            {otherOpen ? (
              <form
                className="mt-3 flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  if (customDomain.trim().length >= 2) onCustom()
                }}
              >
                <label className="sr-only" htmlFor="custom-industry">
                  Your industry
                </label>
                <input
                  id="custom-industry"
                  value={customDomain}
                  onChange={(event) => onCustomDomain(event.target.value)}
                  placeholder="Type your industry"
                  className="min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 text-sm text-[color:var(--text)] outline-none focus:border-[#4f8ef7]"
                />
                <button
                  type="submit"
                  disabled={customDomain.trim().length < 2}
                  className="rounded-lg bg-[#4f8ef7] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                >
                  Continue
                </button>
              </form>
            ) : null}
          </div>
        )}
      />
    </div>
  )
}

function ValidMark() {
  return (
    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#3dd68c]" aria-label="Valid">
      <Check className="h-4 w-4" strokeWidth={2.5} />
    </span>
  )
}
