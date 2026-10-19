'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  BarChart3,
  MessageSquareQuote,
  PhoneCall,
} from 'lucide-react'
import {
  VoicePracticeBuyerPanel,
  VoicePracticeRightPlaceholder,
  type VoicePracticeCallStatus,
} from '@/components/sections/VoicePracticeRightPanels'
import { VP } from '@/components/sections/voicePracticeHeroTokens'
import type { CountryCode } from 'libphonenumber-js'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { cn } from '@/lib/utils'
import { playLandingTts, playLandingTtsResponse, stopLandingTts } from '@/lib/landingTts'
import {
  practiceHeaders,
  readApiError,
  type GateResult,
  type PracticeAnalysis,
  type PracticeDomain,
  type PracticeScenario,
  type ScenarioDraft,
} from '@/components/sections/voicePracticeApi'
import {
  countryOptions,
  phoneLooksValid,
  toE164,
} from '@/components/sections/practiceContact'
import {
  firebasePhoneConfigured,
  firebasePhoneMessage,
  logFirebaseError,
  sendFirebasePhoneCode,
} from '@/lib/firebasePhone'
import type { ConfirmationResult } from 'firebase/auth'

type CallStatus = VoicePracticeCallStatus
type Step = 'domain' | 'scenario' | 'contact' | 'verify' | 'call' | 'analysis'
type Line = { role: 'user' | 'assistant'; content: string }

const STEPS: { id: Exclude<Step, 'verify'>; label: string }[] = [
  { id: 'domain', label: 'Industry' },
  { id: 'scenario', label: 'Buyer' },
  { id: 'contact', label: 'Mobile' },
  { id: 'call', label: 'Call' },
  { id: 'analysis', label: 'Analysis' },
]

const SCORE_SKILLS: { key: keyof PracticeAnalysis['scores']; label: string }[] = [
  { key: 'tonality', label: 'Tonality' },
  { key: 'pacing', label: 'Pacing' },
  { key: 'objection_handling', label: 'Objections' },
  { key: 'talk_listen_ratio', label: 'Talk to listen' },
]

function scoreTier(score: number) {
  if (score >= 80) return { label: 'Crushing it', color: '#3dd68c' }
  if (score >= 65) return { label: 'Solid work', color: '#4f8ef7' }
  if (score >= 50) return { label: 'Getting there', color: '#e6b450' }
  return { label: 'Keep practicing', color: '#f07178' }
}

function repWordCount(lines: Line[]) {
  return lines
    .filter((line) => line.role === 'user')
    .reduce((count, line) => count + line.content.trim().split(/\s+/).filter(Boolean).length, 0)
}

const INDUSTRY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 &/'.,+-]{1,59}$/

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
  const [customDomain, setCustomDomain] = useState('')
  const [step, setStep] = useState<Step>('domain')
  const [domain, setDomain] = useState<PracticeDomain | null>(null)
  const [draft, setDraft] = useState<ScenarioDraft | null>(null)
  const [scenarioId, setScenarioId] = useState<string | null>(null)
  const [scenarioPreviewId, setScenarioPreviewId] = useState<string | null>(null)
  const [scenariosLoading, setScenariosLoading] = useState(false)
  const [scenarioError, setScenarioError] = useState<string | null>(null)
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('US')
  const [phone, setPhone] = useState('')
  const countries = useMemo(() => countryOptions(), [])
  const [phoneCode, setPhoneCode] = useState('')
  const [callQuotaUsed, setCallQuotaUsed] = useState(false)
  const [lead, setLead] = useState<GateResult | null>(null)
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [formBusy, setFormBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const [analysis, setAnalysis] = useState<PracticeAnalysis | null>(null)
  const [analysisBusy, setAnalysisBusy] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)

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
  const analysisReq = useRef(0)
  const lastLinesRef = useRef<Line[]>([])
  scenarioIdRef.current = scenarioId
  sessionRef.current = sessionToken

  const scenario = draft?.scenarios.find((item) => item.id === scenarioId) ?? null
  const activePersona =
    scenario ??
    draft?.scenarios.find((item) => item.id === scenarioPreviewId) ??
    draft?.scenarios[0] ??
    null
  const phoneConfirmRef = useRef<ConfirmationResult | null>(null)

  useEffect(() => {
    const firstId = draft?.scenarios[0]?.id
    if (firstId) setScenarioPreviewId(firstId)
  }, [draft?.draft_id, draft?.scenarios])

  const loadScenarios = async (name: string) => {
    const label = name.replace(/\s+/g, ' ').trim()
    if (label.length < 2) return
    setScenariosLoading(true)
    setScenarioError(null)
    setScenarioId(null)
    setDraft(null)
    setLead(null)
    setSessionToken(null)
    sessionRef.current = null
    setAnalysis(null)
    setAnalysisError(null)
    setAnalysisBusy(false)
    setDomain({ id: 'custom', label })
    setStep('scenario')
    try {
      const res = await fetch('/api/landing/voice-practice/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain_name: label }),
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

  const runAnalysis = useCallback(async (lines: Line[]) => {
    const token = sessionRef.current
    const id = scenarioIdRef.current
    lastLinesRef.current = lines
    setStep('analysis')
    setAnalysis(null)
    setAnalysisError(null)
    if (!token || !id || repWordCount(lines) < 6) {
      setAnalysisBusy(false)
      setAnalysisError('This call was too short to grade. Say a bit more next time.')
      return
    }
    const requestId = analysisReq.current + 1
    analysisReq.current = requestId
    setAnalysisBusy(true)
    try {
      const res = await fetch('/api/landing/voice-practice/analyze', {
        method: 'POST',
        headers: practiceHeaders(token),
        body: JSON.stringify({
          persona_id: id,
          history: lines,
          session_token: token,
        }),
      })
      if (analysisReq.current !== requestId) return
      if (!res.ok) throw new Error(await readApiError(res))
      setAnalysis((await res.json()) as PracticeAnalysis)
    } catch (err) {
      if (analysisReq.current !== requestId) return
      setAnalysisError(err instanceof Error ? err.message : 'Could not read this call.')
    } finally {
      if (analysisReq.current === requestId) setAnalysisBusy(false)
    }
  }, [])

  const finishCall = useCallback(
    (analyze: boolean) => {
      const token = sessionRef.current
      const wasLive = liveRef.current
      const lines = historyRef.current.map((line) => ({ ...line }))
      liveRef.current = false
      busyRef.current = false
      stopRec()
      stopLandingTts()
      setStatus('idle')
      historyRef.current = []
      if (wasLive && token) {
        setCallQuotaUsed(true)
        void fetch('/api/landing/voice-practice/session/end', {
          method: 'POST',
          headers: practiceHeaders(token),
        })
      }
      if (analyze && wasLive) void runAnalysis(lines)
    },
    [runAnalysis, stopRec],
  )

  const hangUp = useCallback(() => finishCall(false), [finishCall])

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
      setError('Verify your mobile number before continuing.')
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
      setError('Verify your mobile number before starting the call.')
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
        const detail = await readApiError(started)
        if (started.status === 403) setCallQuotaUsed(true)
        throw new Error(detail)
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
    if (!destination) {
      setFormError('Enter a valid mobile number before we text your code.')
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
          phone: destination,
          draft_id: draft.draft_id,
          scenario_id: scenario.id,
        }),
      })
      if (!res.ok) {
        const detail = await readApiError(res)
        console.error('[practiceVerify] gate request failed', { status: res.status, detail })
        if (res.status === 403) setCallQuotaUsed(true)
        throw new Error(detail)
      }
      const payload = (await res.json()) as GateResult
      console.info('[practiceVerify] lead captured, texting phone', {
        leadId: payload.lead_id,
        emailDelivered: payload.email_delivered,
        phoneChannel: payload.phone_channel,
      })
      setLead(payload)
      setPhoneCode('')
      setSessionToken(null)
      sessionRef.current = null
      await textPhoneCode(destination)
      setStep('verify')
      setResendIn(20)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send the text code.')
    } finally {
      setFormBusy(false)
    }
  }

  const confirmCodes = async () => {
    if (!lead) return
    const confirmation = phoneConfirmRef.current
    if (!confirmation) {
      setFormError('The text has not been sent yet. Tap resend text.')
      return
    }
    setFormBusy(true)
    setFormError(null)
    try {
      let credential
      try {
        credential = await confirmation.confirm(phoneCode)
      } catch (err) {
        logFirebaseError('confirm phone code', err)
        throw new Error(firebasePhoneMessage(err))
      }
      const firebaseIdToken = await credential.user.getIdToken()
      console.info('[practiceVerify] phone confirmed', {
        uid: credential.user.uid,
        phone: credential.user.phoneNumber,
        idTokenLength: firebaseIdToken.length,
      })
      const res = await fetch('/api/landing/voice-practice/gate/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lead_id: lead.lead_id,
          firebase_id_token: firebaseIdToken,
        }),
      })
      if (!res.ok) {
        const detail = await readApiError(res)
        console.error('[practiceVerify] server rejected Firebase token', { status: res.status, detail })
        if (res.status === 403) setCallQuotaUsed(true)
        throw new Error(detail)
      }
      const payload = (await res.json()) as { session_token?: string }
      console.info('[practiceVerify] verified', { hasSession: Boolean(payload.session_token) })
      if (!payload.session_token) throw new Error('The mobile code could not open the line. Try again.')
      setSessionToken(payload.session_token)
      sessionRef.current = payload.session_token
      setStep('call')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'That code could not be verified.')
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
    setAnalysis(null)
    setAnalysisError(null)
    setAnalysisBusy(false)
    setStep('scenario')
    setFormError(null)
    setError(null)
  }

  const inCall = status !== 'idle'
  const firstName = activePersona?.buyer_name.split(' ')[0] ?? 'Your buyer'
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
              ? `Ready to call ${firstName}.`
              : step === 'domain'
                ? ''
                : step === 'scenario'
                  ? 'Select a buyer.'
                  : step === 'contact' || step === 'verify'
                    ? 'Verify your mobile.'
                    : `${firstName} on the line`
  const gated = step === 'contact' || step === 'verify'

  const activeStep = stepIndex(step)

  const placeholderState = scenariosLoading ? 'loading' : 'idle'

  return (
    <section
      id="voice"
      className="relative flex h-full min-h-0 flex-col overflow-hidden px-[clamp(14px,3vw,40px)] pb-[clamp(0.5rem,1.5vh,1rem)] pt-[clamp(3.75rem,7vh,5rem)] max-md:overflow-y-auto"
      style={{ background: VP.bgPage }}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{ background: VP.border }}
        aria-hidden
      />
      <div className="relative z-[1] mx-auto flex h-full min-h-0 w-full max-w-[1200px] flex-1 flex-col">
        {step === 'analysis' ? (
          <AnalysisPane
            buyerName={scenario?.buyer_name ?? 'Your buyer'}
            analysis={analysis}
            busy={analysisBusy}
            error={analysisError}
            onRetry={() => void runAnalysis(lastLinesRef.current)}
          />
        ) : (
          <div className="grid h-full min-h-0 w-full flex-1 grid-cols-1 gap-3 sm:gap-4 md:grid-cols-2 md:gap-5 lg:grid-cols-[1.05fr_0.95fr] lg:gap-6">
            {/* Left column — copy + primary action first on mobile */}
            <div
              className="flex h-full min-h-0 flex-col overflow-hidden rounded-[1.15rem] border bg-white p-3.5 sm:p-4 lg:p-5"
              style={{
                borderColor: VP.border,
                boxShadow: VP.shadowCard,
              }}
            >
              <header className="shrink-0">
                <p
                  className="inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
                  style={{ background: VP.accentSoft, color: VP.accent }}
                >
                  Voice practice
                </p>
                <h2
                  className="mt-2 max-w-[18ch] text-balance font-sans text-[clamp(1.35rem,1.8vw+1.2vh,2.15rem)] font-bold leading-[1.08] tracking-[-0.02em]"
                  style={{ color: VP.text }}
                >
                  Practice that sounds like the{' '}
                  <span style={{ color: VP.accent }}>real call</span>
                </h2>
                <p
                  className="mt-1.5 max-w-[40ch] text-[13px] leading-snug sm:text-[14px]"
                  style={{ color: VP.textSecondary }}
                >
                  Rehearse against an AI buyer built for your industry before you&apos;re on the real
                  one.
                </p>
              </header>

              <PracticeStepPips activeStep={activeStep} className="mt-3 shrink-0" />

              <div className="mt-3 flex min-h-0 flex-1 flex-col">
                <SetupPane
                  step={step}
                  domain={domain}
                  scenario={scenario}
                  scenarios={draft?.scenarios ?? []}
                  customDomain={customDomain}
                  scenariosLoading={scenariosLoading}
                  scenarioError={scenarioError}
                  onCustomDomain={setCustomDomain}
                  onCustom={(name) => {
                    setCustomDomain(name)
                    void loadScenarios(name)
                  }}
                  onRetryScenarios={() => void loadScenarios(domain?.label || customDomain)}
                  phoneCountry={phoneCountry}
                  countries={countries}
                  phone={phone}
                  phoneCode={phoneCode}
                  lead={lead}
                  formError={formError}
                  formBusy={formBusy}
                  resendIn={resendIn}
                  locked={inCall}
                  callQuotaUsed={callQuotaUsed}
                  onPhoneCountry={setPhoneCountry}
                  onPhone={setPhone}
                  onPhoneCode={setPhoneCode}
                  scenarioPreviewId={scenarioPreviewId}
                  onPreviewScenario={setScenarioPreviewId}
                  onScenario={(id) => {
                    setScenarioId(id)
                    setScenarioPreviewId(id)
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
              </div>
            </div>

            {/* Right column — always stretch with left on md+ */}
            <div className="relative hidden h-full min-h-0 w-full md:flex">
              {activePersona ? (
                <VoicePracticeBuyerPanel
                  scenario={activePersona}
                  domainLabel={domain?.label}
                  statusLabel={statusLabel}
                  level={level}
                  sessionToken={sessionToken}
                  gated={gated}
                  inCall={inCall}
                  showOnSmallScreens
                  forceVisible
                  status={status}
                  callQuotaUsed={callQuotaUsed}
                  error={error}
                  onEndCall={() => finishCall(true)}
                  onStartCall={() => void startCall()}
                  onMic={() => {
                    if (status === 'speaking') stopLandingTts()
                    startListening()
                  }}
                />
              ) : (
                <VoicePracticeRightPlaceholder state={placeholderState} forceVisible />
              )}
            </div>
          </div>
        )}
      </div>
      <div id="practice-recaptcha" />
    </section>
  )
}

function PracticeStepPips({
  activeStep,
  className,
}: {
  activeStep: number
  className?: string
}) {
  return (
    <>
      {/* Compact on very small screens */}
      <p
        className={cn('text-[13px] font-medium sm:hidden', className)}
        style={{ color: VP.textSecondary }}
        aria-live="polite"
      >
        Step {Math.max(1, activeStep + 1)} of {STEPS.length}
      </p>
      <ol
        className={cn('hidden min-w-0 flex-wrap items-center gap-y-2 sm:flex', className)}
        aria-label="Practice steps"
      >
        {STEPS.map((item, index) => {
          const done = index < activeStep
          const current = index === activeStep
          return (
            <li
              key={item.id}
              className="flex min-w-0 items-center"
              aria-current={current ? 'step' : undefined}
            >
              <span className="flex items-center gap-1.5 whitespace-nowrap lg:gap-2">
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold transition-colors duration-200 lg:size-[22px] lg:text-[11px]',
                    current && 'text-white',
                    done && 'text-white',
                    !current && !done && 'bg-transparent',
                  )}
                  style={
                    current || done
                      ? { background: VP.accent }
                      : {
                          border: `1.5px solid ${VP.border}`,
                          color: VP.textFaint,
                        }
                  }
                >
                  {done ? <Check className="size-2.5 lg:size-3" strokeWidth={2.75} /> : index + 1}
                </span>
                <span
                  className={cn(
                    current ? 'text-[12px] font-semibold lg:text-[13px]' : 'text-[11px] font-medium lg:text-[12px]',
                  )}
                  style={{
                    color: current ? VP.text : done ? VP.textSecondary : VP.textFaint,
                  }}
                >
                  {item.label}
                </span>
              </span>
              {index < STEPS.length - 1 ? (
                <span
                  className="mx-2 h-[2px] w-4 shrink-0 rounded-full sm:mx-2.5 sm:w-5 lg:mx-3 lg:w-6"
                  style={{
                    background:
                      done || current
                        ? VP.accent
                        : 'color-mix(in oklab, #4f8ef7 35%, #cbd5e1)',
                  }}
                  aria-hidden
                />
              ) : null}
            </li>
          )
        })}
      </ol>
    </>
  )
}

function SetupPane({
  step,
  domain,
  scenario,
  scenarios,
  phoneCountry,
  countries,
  phone,
  phoneCode,
  lead,
  formError,
  formBusy,
  resendIn,
  locked,
  callQuotaUsed,
  customDomain,
  scenariosLoading,
  scenarioError,
  onCustomDomain,
  onPhoneCountry,
  onPhone,
  onPhoneCode,
  onCustom,
  onRetryScenarios,
  onScenario,
  onBack,
  onSend,
  onVerify,
  onResend,
  onChangeScenario,
  scenarioPreviewId,
  onPreviewScenario,
}: {
  step: Step
  domain: PracticeDomain | null
  scenario: PracticeScenario | null
  scenarios: PracticeScenario[]
  scenarioPreviewId: string | null
  onPreviewScenario: (id: string) => void
  phoneCountry: CountryCode
  countries: { iso: CountryCode; name: string; dial: string }[]
  phone: string
  phoneCode: string
  lead: GateResult | null
  formError: string | null
  formBusy: boolean
  resendIn: number
  locked: boolean
  callQuotaUsed: boolean
  customDomain: string
  scenariosLoading: boolean
  scenarioError: string | null
  onCustomDomain: (value: string) => void
  onPhoneCountry: (value: CountryCode) => void
  onPhone: (value: string) => void
  onPhoneCode: (value: string) => void
  onCustom: (name: string) => void
  onRetryScenarios: () => void
  onScenario: (id: string) => void
  onBack: () => void
  onSend: () => void
  onVerify: () => void
  onResend: () => void
  onChangeScenario: () => void
}) {
  const showBack = !locked && step !== 'domain' && step !== 'call'
  const phoneValid = phoneLooksValid(phone, phoneCountry)

  const heading = useMemo(() => {
    if (step === 'scenario') return scenariosLoading ? 'Writing your buyers' : 'Pick a buyer to call'
    if (step === 'contact') return 'Verify your mobile'
    if (step === 'verify') return 'Enter the text code'
    return scenario ? scenario.buyer_name : 'Ready'
  }, [scenario, scenariosLoading, step])

  const compactStep = step === 'contact' || step === 'verify'

  return (
    <div className={cn('flex min-h-0 flex-col', compactStep ? '' : 'h-full')}>
      {step !== 'domain' ? (
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-4 pt-0">
          <div className="min-w-0">
            <p className="text-base font-semibold tracking-[-0.01em] text-[color:var(--text)]">{heading}</p>
            {step === 'scenario' && domain ? (
              <p className="mt-1 truncate text-xs text-[color:var(--text-40)]">{domain.label}</p>
            ) : null}
          </div>
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#4f8ef7] hover:text-[#3d7de0]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {step === 'scenario' ? 'Change industry' : 'Back'}
            </button>
          ) : null}
        </div>
      ) : null}

      {step === 'domain' ? (
        <IndustryInput value={customDomain} onChange={onCustomDomain} onSubmit={onCustom} />
      ) : null}

      {step === 'scenario' && scenariosLoading ? (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden px-5 py-4" aria-busy="true">
          <p className="text-xs text-[color:var(--text-40)]" role="status">
            Loading buyers…
          </p>
          {[0, 1].map((key) => (
            <div
              key={key}
              className="flex flex-col gap-2.5 rounded-2xl border border-[color:var(--line2)] px-4 py-4"
            >
              <span className="h-3.5 w-36 animate-pulse rounded-full bg-[color:var(--line2)]" />
              <span className="h-3 w-52 animate-pulse rounded-full bg-[color:var(--line2)]" />
              <span className="h-3 w-full animate-pulse rounded-full bg-[color:var(--line2)]" />
              <span className="h-3 w-4/5 animate-pulse rounded-full bg-[color:var(--line2)]" />
            </div>
          ))}
        </div>
      ) : null}

      {step === 'scenario' && scenarioError ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-8 text-center">
          <p className="text-sm text-[#f07178]">{scenarioError}</p>
          <div className="mt-4 flex items-center gap-4">
            <button type="button" onClick={onRetryScenarios} className="text-sm font-semibold text-[#4f8ef7]">
              Try again
            </button>
            <button type="button" onClick={onBack} className="text-sm font-semibold text-[color:var(--text-60)]">
              Change industry
            </button>
          </div>
        </div>
      ) : null}

      {step === 'scenario' && !scenariosLoading && !scenarioError ? (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-5 py-2">
          {scenarios.map((item) => {
            const highlighted = item.id === scenarioPreviewId || item.id === scenario?.id
            return (
            <button
              key={item.id}
              type="button"
              disabled={locked}
              onMouseEnter={() => onPreviewScenario(item.id)}
              onFocus={() => onPreviewScenario(item.id)}
              onClick={() => onScenario(item.id)}
              className={cn(
                'group flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-left transition-colors',
                highlighted
                  ? 'border-[#4f8ef7]/45 bg-[#4f8ef7]/[0.06]'
                  : 'border-transparent bg-[color:var(--s2)]/50 hover:border-[color:var(--line2)] hover:bg-[color:var(--s2)]',
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold tracking-[-0.01em] text-[color:var(--text)]">{item.buyer_name}</span>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[color:var(--text-40)]">
                    {item.gender === 'male' ? 'Male' : 'Female'}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-[color:var(--text-40)]">
                  {item.label} · {item.buyer_title}
                </span>
                <span className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[color:var(--text-60)]">
                  {item.hook}
                </span>
              </span>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-[color:var(--text-40)] transition-transform group-hover:translate-x-0.5 group-hover:text-[#4f8ef7]" />
            </button>
            )
          })}
        </div>
      ) : null}

      {step === 'contact' ? (
        <form
          className="flex flex-col gap-4 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            onSend()
          }}
        >
          {scenario?.summary ? (
            <p className="text-sm leading-relaxed text-[color:var(--text-60)]">{scenario.summary}</p>
          ) : null}
          {callQuotaUsed ? (
            <div className="rounded-xl border border-[#f07178]/30 bg-[#f07178]/10 px-3 py-2.5 text-xs leading-relaxed text-[color:var(--text-60)]">
              This number already had a free call.{' '}
              <BookDemoButton className="font-semibold text-[#4f8ef7] underline-offset-2 hover:underline">
                Book a demo
              </BookDemoButton>{' '}
              to keep practicing.
            </div>
          ) : null}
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
          {formError ? <p className="text-xs text-[#f07178]">{formError}</p> : null}
          <button
            type="submit"
            disabled={formBusy || callQuotaUsed || !phoneValid}
            className="inline-flex w-full items-center justify-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0] disabled:opacity-50"
          >
            {formBusy ? 'Sending text…' : 'Text verification code'}
          </button>
        </form>
      ) : null}

      {step === 'verify' && lead ? (
        <form
          className="flex flex-col gap-4 px-5 py-5"
          onSubmit={(event) => {
            event.preventDefault()
            onVerify()
          }}
        >
          <p className="text-sm leading-relaxed text-[color:var(--text-60)]">
            Enter the code we texted to {lead.phone_e164} to open {scenario?.buyer_name.split(' ')[0]}&apos;s line.
          </p>
          <label className="block text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-40)]">
            Text code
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              disabled={formBusy || resendIn > 0}
              onClick={onResend}
              className="text-xs font-semibold text-[#4f8ef7] disabled:opacity-40 sm:order-1"
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend text'}
            </button>
            <button
              type="submit"
              disabled={formBusy || phoneCode.length < 6}
              className="inline-flex w-full items-center justify-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0] disabled:opacity-50 sm:order-2 sm:w-auto"
            >
              {formBusy ? 'Checking…' : 'Verify and call'}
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

function AnalysisPane({
  buyerName,
  analysis,
  busy,
  error,
  onRetry,
}: {
  buyerName: string
  analysis: PracticeAnalysis | null
  busy: boolean
  error: string | null
  onRetry: () => void
}) {
  const overall = Math.round(analysis?.scores.overall ?? 0)
  const tier = scoreTier(overall)
  const tooShort = Boolean(error && !busy && error.toLowerCase().includes('too short'))

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-[1.75rem] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:col-span-2 dark:bg-[color:var(--s2)]/40 dark:shadow-none">
      <div className="shrink-0 border-b border-[color:var(--line2)] px-6 py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#4f8ef7]">Practice analysis</p>
        <p className="mt-1.5 text-base font-semibold tracking-[-0.01em] text-[color:var(--text)]">
          How you did with {buyerName}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {busy ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p className="text-sm text-[color:var(--text-60)]" role="status">
              Reading the call…
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[0, 1, 2, 3].map((key) => (
                <span key={key} className="h-16 animate-pulse rounded-2xl bg-[color:var(--line2)]" />
              ))}
            </div>
            <span className="h-3 w-4/5 animate-pulse rounded-full bg-[color:var(--line2)]" />
            <span className="h-3 w-3/5 animate-pulse rounded-full bg-[color:var(--line2)]" />
          </div>
        ) : null}

        {!busy && error ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <p className="max-w-md text-sm leading-relaxed text-[color:var(--text-60)]">{error}</p>
            <div className="mt-4 flex items-center gap-4">
              {tooShort ? null : (
                <button type="button" onClick={onRetry} className="text-sm font-semibold text-[#4f8ef7]">
                  Try the analysis again
                </button>
              )}
              <BookDemoButton className="text-sm font-semibold text-[#4f8ef7]">Book a demo</BookDemoButton>
            </div>
          </div>
        ) : null}

        {!busy && !error && analysis ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--text-40)]">Overall score</p>
                <p className="mt-1 text-4xl font-semibold tabular-nums leading-none" style={{ color: tier.color }}>
                  {overall}
                </p>
                <p className="mt-1.5 text-sm text-[color:var(--text-60)]">{tier.label}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SCORE_SKILLS.map(({ key, label }) => (
                <div key={key} className="rounded-2xl bg-[color:var(--s1)] px-3.5 py-3">
                  <p className="text-xs text-[color:var(--text-40)]">{label}</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums text-[color:var(--text)]">
                    {Math.round(analysis.scores[key] ?? 0)}
                  </p>
                </div>
              ))}
            </div>

            {analysis.what_happened ? (
              <p className="text-sm leading-relaxed text-[color:var(--text-60)]">{analysis.what_happened}</p>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#3dd68c]">What landed</p>
                <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[color:var(--text-60)]">
                  {(analysis.strengths.length ? analysis.strengths : ['Nothing stood out yet.']).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#e6b450]">Level up next</p>
                <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-[color:var(--text-60)]">
                  {(analysis.improvements.length ? analysis.improvements : ['Nothing flagged on this pass.']).map(
                    (item) => (
                      <li key={item}>{item}</li>
                    ),
                  )}
                </ul>
              </div>
            </div>

            {analysis.coaching ? (
              <div className="rounded-2xl bg-[color:var(--s1)] px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--text-40)]">
                  Say this instead
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[color:var(--text-60)]">
                  <span className="font-semibold text-[color:var(--text)]">Said. </span>
                  {analysis.coaching.user_said}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--text-60)]">
                  <span className="font-semibold text-[color:var(--text)]">Try. </span>
                  {analysis.coaching.better_approach}
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

const INDUSTRY_EXAMPLES = ['SaaS', 'Real Estate', 'Insurance'] as const

function IndustryInput({
  value,
  onChange,
  onSubmit,
}: {
  value: string
  onChange: (value: string) => void
  onSubmit: (name: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [touchedSubmit, setTouchedSubmit] = useState(false)
  const name = value.replace(/\s+/g, ' ').trim()
  const valid = INDUSTRY_PATTERN.test(name)
  const emptyError = touchedSubmit && name.length === 0
  const formatError = name.length >= 2 && !valid
  const showError = emptyError || formatError
  const filled = name.length > 0

  useEffect(() => {
    const t = window.setTimeout(() => inputRef.current?.focus(), 80)
    return () => window.clearTimeout(t)
  }, [])

  return (
    <form
      className="flex h-full min-h-0 w-full max-w-xl flex-col"
      onSubmit={(event) => {
        event.preventDefault()
        setTouchedSubmit(true)
        if (valid) onSubmit(name)
      }}
    >
      <label
        htmlFor="practice-industry"
        className="text-[13px] font-semibold"
        style={{ color: VP.textSecondary }}
      >
        Industry you sell into
      </label>

      <div className="relative mt-2 sm:mt-2.5">
        <input
          ref={inputRef}
          id="practice-industry"
          value={value}
          maxLength={60}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="go"
          onChange={(event) => {
            setTouchedSubmit(false)
            onChange(event.target.value)
          }}
          placeholder="e.g. Commercial insurance"
          aria-invalid={showError}
          aria-describedby={showError ? 'practice-industry-hint' : 'practice-industry-trust'}
          className={cn(
            'w-full rounded-xl border bg-white py-3 pl-3.5 pr-12 text-[15px] outline-none transition-[border-color,box-shadow] duration-150 ease-in-out sm:py-3.5 sm:pl-4 sm:pr-14 sm:text-base',
          )}
          style={{
            color: VP.text,
            borderColor: showError ? VP.error : filled ? VP.accent : VP.border,
            borderWidth: 1.5,
            boxShadow:
              showError
                ? `0 0 0 4px rgba(220, 38, 38, 0.12)`
                : filled
                  ? '0 0 0 4px rgba(79, 142, 247, 0.18)'
                  : '0 8px 24px -12px rgba(15, 23, 42, 0.08)',
          }}
          onFocus={(e) => {
            if (showError) return
            e.currentTarget.style.borderColor = VP.accent
            e.currentTarget.style.boxShadow = '0 0 0 4px rgba(79, 142, 247, 0.18)'
          }}
          onBlur={(e) => {
            if (showError) return
            if (!filled) {
              e.currentTarget.style.borderColor = VP.border
              e.currentTarget.style.boxShadow = 'none'
            }
          }}
        />
        <button
          type="submit"
          disabled={!valid}
          aria-label="Continue"
          className={cn(
            'absolute right-2 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full transition-all duration-150 ease-in-out',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
            valid ? 'text-white' : 'border bg-white',
          )}
          style={
            valid
              ? { background: VP.accent }
              : { borderColor: VP.border, color: VP.textFaint }
          }
        >
          <ArrowRight className="size-4" strokeWidth={2.25} />
        </button>
      </div>

      <p
        id="practice-industry-hint"
        className={cn('mt-2 min-h-[1rem] text-[12px]', !showError && 'invisible')}
        style={{ color: VP.error }}
        role={showError ? 'alert' : undefined}
      >
        {emptyError
          ? 'Enter an industry to continue.'
          : 'Use letters and numbers only, like Commercial insurance.'}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4">
        <span className="text-[12px] sm:text-[13px]" style={{ color: VP.textFaint }}>
          Try:
        </span>
        {INDUSTRY_EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => onSubmit(example)}
            className="rounded-full border bg-white px-3.5 py-1.5 text-[13px] font-medium transition-all duration-150 ease-in-out active:scale-[0.97]"
            style={{ borderColor: VP.border, color: VP.textSecondary }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = VP.accentSoft
              e.currentTarget.style.color = VP.accent
              e.currentTarget.style.borderColor = 'transparent'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = '#FFFFFF'
              e.currentTarget.style.color = VP.textSecondary
              e.currentTarget.style.borderColor = VP.border
            }}
          >
            {example}
          </button>
        ))}
      </div>

      <div
        className="mt-auto border-t pt-4"
        style={{ borderColor: VP.border }}
        id="practice-industry-trust"
      >
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.14em]"
          style={{ color: VP.textFaint }}
        >
          What you practice
        </p>
        <ul className="mt-3 space-y-2.5">
          {(
            [
              {
                icon: PhoneCall,
                title: 'Industry buyers',
                line: 'Roles and talk tracks matched to how you sell.',
                color: '#4f8ef7',
                soft: 'rgba(79, 142, 247, 0.14)',
              },
              {
                icon: MessageSquareQuote,
                title: 'Live objections',
                line: 'Price, timing, and risk pushback on a real call.',
                color: '#6366f1',
                soft: 'rgba(99, 102, 241, 0.14)',
              },
              {
                icon: BarChart3,
                title: 'Scored debrief',
                line: 'Clear coaching the moment you hang up.',
                color: '#0d9488',
                soft: 'rgba(13, 148, 136, 0.14)',
              },
            ] as const
          ).map(({ icon: Icon, title, line, color, soft }) => (
            <li key={title} className="flex items-start gap-2.5">
              <span
                className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md"
                style={{ background: soft, color }}
                aria-hidden
              >
                <Icon className="size-3.5" strokeWidth={1.85} />
              </span>
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold" style={{ color: VP.text }}>
                  {title}
                </span>
                <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: VP.textSecondary }}>
                  {line}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px] leading-relaxed" style={{ color: VP.textFaint }}>
          Free practice call · Verify mobile · No account required
        </p>
      </div>
    </form>
  )
}

function ValidMark() {
  return (
    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#3dd68c]" aria-label="Valid">
      <Check className="h-4 w-4" strokeWidth={2.5} />
    </span>
  )
}
