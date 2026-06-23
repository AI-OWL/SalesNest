'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, Bot, CheckCircle2, Loader2 } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import {
  createLiveCallSession,
  detectMeetingProvider,
  finalizeCallFromRecall,
  scheduleCallCaptureBot,
  type CallCaptureProviderId,
} from '@/features/call-capture/api'
import { CALL_CAPTURE_LINK, CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

function normalizeMeetingUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

type PollPhase = 'waiting' | 'processing' | 'ready'

export function ScheduleMeetingBot({
  className,
  variant = 'default',
}: {
  className?: string
  variant?: 'default' | 'integrations'
}) {
  const { getToken } = useAuthStore()
  const [meetingUrl, setMeetingUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [pollPhase, setPollPhase] = useState<PollPhase | null>(null)
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = useCallback(() => {
    if (pollTimer.current) {
      clearInterval(pollTimer.current)
      pollTimer.current = null
    }
  }, [])

  const pollFinalize = useCallback(
    async (sessionId: string) => {
      const token = await getToken()
      if (!token) return

      try {
        const result = await finalizeCallFromRecall(sessionId, { token })
        if (result.status === 'ready' && result.session_state === 'PENDING_REP_REVIEW') {
          setPollPhase('ready')
          stopPolling()
          return
        }
        if (result.status === 'failed') {
          setError(result.error || 'Could not generate insights for this call.')
          stopPolling()
          return
        }
        if (result.session_state === 'PROCESSING') {
          setPollPhase('processing')
        }
      } catch (e) {
        console.error('[call-capture] finalize poll failed', e)
      }
    },
    [getToken, stopPolling],
  )

  useEffect(() => {
    if (!activeSessionId) return
    void pollFinalize(activeSessionId)
    pollTimer.current = setInterval(() => {
      void pollFinalize(activeSessionId)
    }, 15_000)
    return stopPolling
  }, [activeSessionId, pollFinalize, stopPolling])

  const resetForm = () => {
    stopPolling()
    setActiveSessionId(null)
    setPollPhase(null)
    setError(null)
    setMeetingUrl('')
  }

  const handleSchedule = async () => {
    const token = await getToken()
    if (!token) return

    const url = normalizeMeetingUrl(meetingUrl)
    if (!url) {
      setError('Paste a meeting link to continue.')
      return
    }

    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      setError('That does not look like a valid meeting link.')
      return
    }

    const provider = detectMeetingProvider(parsed.href) as CallCaptureProviderId | null
    if (!provider) {
      setError('Use a Google Meet, Zoom, or Webex link.')
      return
    }

    setBusy(true)
    setError(null)
    stopPolling()
    setActiveSessionId(null)
    setPollPhase(null)

    try {
      const session = await createLiveCallSession(
        { meeting_url: parsed.href, provider, channel: 'video' },
        { token },
      )
      const result = await scheduleCallCaptureBot(
        session.session_id,
        { meeting_url: parsed.href, provider },
        { token },
      )

      if (result.status === 'failed') {
        throw new Error(result.error || 'Could not schedule the bot for this meeting.')
      }
      if (result.status === 'skipped' && result.reason === 'recall_not_configured') {
        throw new Error('Bot scheduling is not configured on the server. Contact your admin.')
      }

      setMeetingUrl('')
      setActiveSessionId(session.session_id)
      setPollPhase('waiting')
    } catch (e) {
      console.error('[call-capture] schedule bot failed', e)
      setError(e instanceof Error ? e.message : 'Could not schedule the bot.')
    } finally {
      setBusy(false)
    }
  }

  const statusMessage =
    pollPhase === 'ready'
      ? CALL_CAPTURE_LINK.insightsReady
      : pollPhase === 'processing'
        ? CALL_CAPTURE_LINK.generatingInsights
        : CALL_CAPTURE_LINK.waitingForCallEnd

  return (
    <section
      className={cn(
        variant === 'integrations'
          ? 'rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 sm:p-6'
          : 'rounded-2xl border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line))] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] p-5 sm:p-6',
        className,
      )}
      aria-label={CALL_CAPTURE_LINK.scheduleTitle}
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_18%,var(--s3))] text-[color:var(--blue)]">
          <Bot className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-4">
          <div className="space-y-1.5">
            <h2 className="text-[16px] font-semibold text-[color:var(--t1)]">
              {CALL_CAPTURE_LINK.scheduleTitle}
            </h2>
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              {CALL_CAPTURE_LINK.scheduleSubtitle}
            </p>
          </div>

          {activeSessionId ? (
            <div
              className={cn(
                'rounded-xl border px-4 py-3',
                pollPhase === 'ready'
                  ? 'border-[color:color-mix(in_oklab,#30d158_35%,var(--line))] bg-[color:color-mix(in_oklab,#30d158_8%,var(--s2))]'
                  : 'border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]',
              )}
            >
              <div className="flex items-start gap-2.5">
                {pollPhase === 'ready' ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#30d158]" aria-hidden />
                ) : (
                  <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-[color:var(--blue)]" aria-hidden />
                )}
                <div className="space-y-2">
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">
                    {pollPhase === 'ready'
                      ? CALL_CAPTURE_LINK.scheduleSuccessTitle
                      : CALL_CAPTURE_LINK.scheduleSuccessTitle}
                  </p>
                  <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{statusMessage}</p>
                  <div className="flex flex-wrap gap-2">
                    {pollPhase === 'ready' ? (
                      <Button variant="secondary" size="sm" asChild>
                        <Link href={`/home/call-insights/${activeSessionId}`}>
                          {CALL_CAPTURE_LINK.viewInsights}
                          <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      </Button>
                    ) : (
                      <Button variant="secondary" size="sm" asChild>
                        <Link href="/home/call-insights">{CALL_CAPTURE_REVIEW.navLabel}</Link>
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={resetForm}>
                      Schedule another
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  type="text"
                  inputMode="url"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  data-1p-ignore
                  data-lpignore="true"
                  spellCheck={false}
                  placeholder={CALL_CAPTURE_LINK.meetingUrlPlaceholder}
                  value={meetingUrl}
                  onChange={(e) => {
                    setMeetingUrl(e.target.value)
                    if (error) setError(null)
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData('text').trim()
                    if (pasted) {
                      e.preventDefault()
                      setMeetingUrl(pasted)
                      if (error) setError(null)
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !busy) void handleSchedule()
                  }}
                  disabled={busy}
                  aria-label="Meeting link"
                  aria-invalid={Boolean(error)}
                  className="h-10 flex-1 border-[color:var(--line)] bg-[color:var(--s1)] text-[13px] placeholder:text-[color:var(--t3)]"
                />
                <Button
                  size="sm"
                  className="h-10 shrink-0 px-4 sm:min-w-[11rem]"
                  disabled={busy || !meetingUrl.trim()}
                  onClick={() => void handleSchedule()}
                >
                  {busy ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      {CALL_CAPTURE_LINK.scheduling}
                    </>
                  ) : (
                    CALL_CAPTURE_LINK.scheduleButton
                  )}
                </Button>
              </div>
              {error ? (
                <p className="text-[12px] text-red-400" role="alert">
                  {error}
                </p>
              ) : (
                <p className="text-[11px] text-[color:var(--t3)]">
                  Supports Google Meet, Zoom, and Webex links. After the call, check{' '}
                  <Link
                    href="/home/call-insights"
                    className="text-[color:var(--blue)] underline-offset-2 hover:underline"
                  >
                    {CALL_CAPTURE_REVIEW.navLabel}
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
