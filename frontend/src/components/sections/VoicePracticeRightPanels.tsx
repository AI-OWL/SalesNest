'use client'

import { Lock, Mic, MicOff, Phone, PhoneOff } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import { cn } from '@/lib/utils'
import type { PracticeScenario } from '@/components/sections/voicePracticeApi'

export type VoicePracticeCallStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

export const VOICE_PRACTICE_RIGHT_CARD =
  'flex h-full min-h-0 flex-col overflow-hidden rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_24px_80px_-32px_rgba(0,0,0,0.55)]'

export const MOCK_VOICE_PRACTICE_SCENARIOS: PracticeScenario[] = [
  {
    id: 'mock-1',
    label: 'Price pushback',
    summary:
      'Fleet buyer comparing three vendors. Wants proof on downtime and total cost before a pilot.',
    buyer_name: 'Marcus Chen',
    buyer_title: 'VP Operations',
    gender: 'male',
    hook: '"Your quote is 12% higher—convince me you are worth it."',
  },
  {
    id: 'mock-2',
    label: 'Timing objection',
    summary: 'New CFO inherited the stack. Open to training but not until Q3 budget unlocks.',
    buyer_name: 'Elena Ruiz',
    buyer_title: 'Director of Sales',
    gender: 'female',
    hook: '"We are not buying anything until after the audit."',
  },
]

function buyerInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase()
}

export function VoicePracticeRightPlaceholder({
  className,
  forceVisible,
}: {
  className?: string
  /** Show on all breakpoints (mock / dev previews). */
  forceVisible?: boolean
}) {
  return (
    <div
      className={cn(
        VOICE_PRACTICE_RIGHT_CARD,
        forceVisible ? 'flex' : 'hidden lg:flex',
        'flex-col items-center justify-center p-8 text-center',
        className,
      )}
    >
      <div
        className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#4f8ef7]/25 bg-[#4f8ef7]/10 text-[#4f8ef7]"
        aria-hidden
      >
        <Phone className="h-7 w-7" />
      </div>
      <p className="mt-5 text-sm font-semibold text-[color:var(--text)]">Your buyer waits here</p>
      <p className="mt-2 max-w-[16rem] text-xs leading-relaxed text-[color:var(--text-40)]">
        Enter an industry on the left and we&apos;ll put a prospect on this line.
      </p>
    </div>
  )
}

export function VoicePracticeBuyerPanel({
  scenario,
  domainLabel,
  statusLabel,
  level,
  sessionToken,
  gated,
  inCall,
  showOnSmallScreens = false,
  forceVisible,
  status,
  callQuotaUsed,
  error,
  onEndCall,
  onStartCall,
  onMic,
}: {
  scenario: PracticeScenario
  domainLabel?: string
  statusLabel: string
  level: number
  sessionToken: string | null
  gated: boolean
  inCall: boolean
  showOnSmallScreens?: boolean
  forceVisible?: boolean
  status: VoicePracticeCallStatus
  callQuotaUsed: boolean
  error: string | null
  onEndCall?: () => void
  onStartCall?: () => void
  onMic?: () => void
}) {
  const firstName = scenario.buyer_name.split(' ')[0]
  return (
    <div
      className={cn(
        VOICE_PRACTICE_RIGHT_CARD,
        'p-5',
        forceVisible ? 'flex' : !showOnSmallScreens && 'max-lg:hidden',
      )}
    >
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#4f8ef7]/15 text-sm font-bold text-[#93c5fd]"
            aria-hidden
          >
            {buyerInitials(scenario.buyer_name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[color:var(--text)]">{scenario.buyer_name}</p>
            <p className="truncate text-xs text-[color:var(--text-40)]">
              {scenario.buyer_title}
              {domainLabel ? ` · ${domainLabel}` : ''}
            </p>
            <p className="mt-1 text-xs font-medium text-[#4f8ef7]">{scenario.label}</p>
          </div>
        </div>
        {inCall ? (
          <button
            type="button"
            onClick={onEndCall}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#f07178]/15 px-3 py-1.5 text-xs font-semibold text-[#f07178]"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            End
          </button>
        ) : null}
      </div>

      <p className="mt-3 shrink-0 text-xs text-[color:var(--text-40)]">{statusLabel}</p>
      <p className="mt-2 line-clamp-4 shrink-0 text-sm leading-relaxed text-[color:var(--text-60)]">
        {scenario.summary}
      </p>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-3">
        <div
          className={cn(
            'relative h-[132px] w-[132px] transition-opacity duration-500 sm:h-[148px] sm:w-[148px]',
            !sessionToken && gated ? 'opacity-55' : 'opacity-100',
          )}
        >
          <VoicePoweredOrb
            hue={scenario.gender === 'male' ? 12 : -18}
            enableVoiceControl={false}
            externalLevel={inCall ? level : 0.06}
            className="rounded-full"
          />
          <span
            className="pointer-events-none absolute inset-0 grid place-items-center"
            aria-hidden
          >
            <span
              className={cn(
                'flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/35 text-base font-bold tracking-tight text-white shadow-lg backdrop-blur-sm sm:h-16 sm:w-16 sm:text-lg',
                status === 'speaking' && 'scale-105 border-[#4f8ef7]/50',
              )}
            >
              {buyerInitials(scenario.buyer_name)}
            </span>
          </span>
        </div>
        <p className="mt-3 text-center text-sm font-semibold text-[color:var(--text)]">{scenario.buyer_name}</p>
        <p className="mt-0.5 line-clamp-2 max-w-[16rem] text-center text-xs text-[color:var(--text-40)]">
          {scenario.hook}
        </p>
        {!sessionToken && gated ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs text-[color:var(--text-40)]">
            <Lock className="h-3.5 w-3.5" />
            Locked until {firstName}&apos;s line is verified on your phone
          </p>
        ) : null}
        {callQuotaUsed && !inCall ? (
          <p className="mt-3 max-w-xs text-center text-xs leading-relaxed text-[color:var(--text-40)]">
            You&apos;ve used your free practice call for this number. Book a demo for unlimited practice.
          </p>
        ) : null}
      </div>

      {error ? <p className="mb-2 text-center text-xs text-[#f07178]">{error}</p> : null}

      <div className="flex shrink-0 flex-col items-center gap-3">
        {callQuotaUsed && !inCall ? (
          <BookDemoButton className="inline-flex items-center rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#3d7de0]">
            Book a demo
          </BookDemoButton>
        ) : inCall ? (
          <button
            type="button"
            onClick={onMic}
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
            disabled={!sessionToken || callQuotaUsed}
            onClick={onStartCall}
            className="inline-flex items-center gap-2 rounded-xl bg-[#4f8ef7] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_40px_-12px_rgba(79,142,247,0.45)] hover:bg-[#3d7de0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Phone className="h-4 w-4" />
            Call {firstName}
          </button>
        )}
      </div>
    </div>
  )
}
