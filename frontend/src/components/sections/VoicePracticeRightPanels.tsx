'use client'

import Image from 'next/image'
import { Lock, Mic, MicOff, Phone, PhoneOff } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { VoicePoweredOrb } from '@/components/ui/voice-powered-orb'
import { cn } from '@/lib/utils'
import type { PracticeScenario } from '@/components/sections/voicePracticeApi'
import { VP } from '@/components/sections/voicePracticeHeroTokens'

const PREVIEW_BUYERS = [
  {
    name: 'Marcus Chen',
    title: 'VP Operations',
    photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=96&h=96&fit=crop&q=80',
  },
  {
    name: 'Elena Ruiz',
    title: 'Director of Sales',
    photo: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=96&h=96&fit=crop&q=80',
  },
  {
    name: 'Priya Nair',
    title: 'Head of Procurement',
    photo: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&fit=crop&q=80',
  },
] as const

export type VoicePracticeCallStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking'

export const VOICE_PRACTICE_RIGHT_CARD =
  'flex min-h-0 flex-col overflow-hidden rounded-[1.15rem] border bg-white'

export type BuyerPlaceholderState = 'idle' | 'loading' | 'ready'

export const MOCK_VOICE_PRACTICE_SCENARIOS: PracticeScenario[] = [
  {
    id: 'mock-1',
    label: 'Price pushback',
    summary:
      'Fleet buyer comparing three vendors. Wants proof on downtime and total cost before a pilot.',
    buyer_name: 'Marcus Chen',
    buyer_title: 'VP Operations',
    gender: 'male',
    hook: '"Your quote is 12% higher. Convince me you are worth it."',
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

function BuyerIconBadge({ state }: { state: BuyerPlaceholderState }) {
  if (state === 'loading') {
    return (
      <div
        className="flex size-11 items-center justify-center rounded-xl sm:size-12"
        style={{ background: VP.accentSoft }}
        aria-hidden
      >
        <span className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 rounded-full motion-safe:animate-pulse"
              style={{
                background: VP.accent,
                animationDelay: `${i * 180}ms`,
                animationDuration: '1s',
              }}
            />
          ))}
        </span>
      </div>
    )
  }

  return (
    <div
      className="relative flex size-11 items-center justify-center rounded-xl sm:size-12"
      style={{ background: VP.accentSoft, color: VP.accent }}
      aria-hidden
    >
      <Phone className="size-5" strokeWidth={1.75} />
    </div>
  )
}

export function VoicePracticeRightPlaceholder({
  className,
  forceVisible,
  state = 'idle',
}: {
  className?: string
  forceVisible?: boolean
  state?: BuyerPlaceholderState
}) {
  const headline =
    state === 'loading'
      ? 'Preparing your buyers…'
      : state === 'ready'
        ? 'Your buyer is ready'
        : 'Buyers ready for your industry'

  return (
    <div
      className={cn(
        VOICE_PRACTICE_RIGHT_CARD,
        forceVisible ? 'flex' : 'hidden md:flex',
        'h-full w-full',
        className,
      )}
      style={{
        borderColor: VP.border,
        boxShadow: VP.shadowCard,
        background: VP.bgCard,
      }}
    >
      <div className="flex h-full min-h-0 flex-1 flex-col justify-between gap-3 p-4 sm:gap-4 sm:p-5">
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <BuyerIconBadge state={state} />
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold" style={{ color: VP.text }}>
                  {headline}
                </p>
                <p className="text-[12px]" style={{ color: VP.textSecondary }}>
                  {state === 'loading' ? 'Matching personas…' : 'On the line in seconds'}
                </p>
              </div>
            </div>
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
              style={{ background: VP.accentSoft, color: VP.accent }}
            >
              <span className="size-1.5 rounded-full bg-[#4f8ef7] motion-safe:animate-pulse" aria-hidden />
              Live practice
            </span>
          </div>

          <ul className="flex min-h-0 flex-1 flex-col justify-center gap-2">
            {PREVIEW_BUYERS.map((buyer, i) => (
              <li
                key={buyer.name}
                className="flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2.5 shadow-sm"
                style={{
                  borderColor: VP.border,
                  opacity: state === 'loading' ? 0.55 : 1,
                  transform: `translateX(${i === 1 ? 2 : 0}px)`,
                }}
              >
                <span className="relative size-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-slate-200">
                  <Image
                    src={buyer.photo}
                    alt={buyer.name}
                    width={40}
                    height={40}
                    className="size-full object-cover"
                  />
                </span>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-[13px] font-semibold" style={{ color: VP.text }}>
                    {buyer.name}
                  </p>
                  <p className="truncate text-[12px]" style={{ color: VP.textSecondary }}>
                    {buyer.title}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-slate-400">Waiting</span>
              </li>
            ))}
          </ul>

          <div
            className="shrink-0 rounded-xl border bg-slate-50 p-3.5 text-left"
            style={{ borderColor: VP.border }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Sample objection
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-slate-700">
              &ldquo;Your quote is 12% higher. Convince me you are worth it.&rdquo;
            </p>
            <p className="mt-1.5 text-[12px]" style={{ color: VP.accent }}>
              Practice this before it hits a live deal.
            </p>
          </div>
        </div>

        <div className="shrink-0 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: '8–12m', label: 'Typical call' },
                { value: 'Scored', label: 'On hang-up' },
                { value: '1 free', label: 'No account' },
              ] as const
            ).map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border bg-slate-50 px-2 py-2.5 text-center"
                style={{ borderColor: VP.border }}
              >
                <p className="text-[13px] font-semibold" style={{ color: VP.text }}>
                  {stat.value}
                </p>
                <p className="mt-0.5 text-[10px] leading-tight" style={{ color: VP.textFaint }}>
                  {stat.label}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t pt-3" style={{ borderColor: VP.border }}>
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.12em]"
              style={{ color: VP.textFaint }}
            >
              After you pick an industry
            </p>
            <ul className="space-y-2">
              {(
                [
                  {
                    step: '01',
                    title: 'Matched buyers appear',
                    line: 'Personas and hooks built for your motion.',
                  },
                  {
                    step: '02',
                    title: 'Verify mobile once',
                    line: 'Unlocks one free practice call. No account.',
                  },
                  {
                    step: '03',
                    title: 'Get scored coaching',
                    line: 'Tonality, discovery, and close feedback on hang-up.',
                  },
                ] as const
              ).map((item) => (
                <li key={item.step} className="flex items-start gap-2.5 text-left">
                  <span
                    className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold"
                    style={{ background: VP.accentSoft, color: VP.accent }}
                  >
                    {item.step}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold" style={{ color: VP.text }}>
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug" style={{ color: VP.textSecondary }}>
                      {item.line}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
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
        'h-full w-full p-5',
        forceVisible ? 'flex' : !showOnSmallScreens && 'max-md:hidden',
      )}
      style={{ borderColor: VP.border, boxShadow: VP.shadowCard }}
    >
      <div className="flex shrink-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#4f8ef7]/15 text-sm font-bold text-[#4f8ef7]"
            aria-hidden
          >
            {buyerInitials(scenario.buyer_name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold" style={{ color: VP.text }}>
              {scenario.buyer_name}
            </p>
            <p className="truncate text-xs" style={{ color: VP.textSecondary }}>
              {scenario.buyer_title}
              {domainLabel ? ` · ${domainLabel}` : ''}
            </p>
            <p className="mt-1 text-xs font-medium" style={{ color: VP.accent }}>
              {scenario.label}
            </p>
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

      <p className="mt-3 shrink-0 text-xs" style={{ color: VP.textSecondary }}>
        {statusLabel}
      </p>
      <p className="mt-2 line-clamp-3 shrink-0 text-sm leading-relaxed" style={{ color: VP.textSecondary }}>
        {scenario.summary}
      </p>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center py-3">
        <div
          className={cn(
            'relative h-[120px] w-[120px] transition-opacity duration-500 sm:h-[140px] sm:w-[140px]',
            !sessionToken && gated ? 'opacity-55' : 'opacity-100',
          )}
        >
          <VoicePoweredOrb
            hue={scenario.gender === 'male' ? 12 : -18}
            enableVoiceControl={false}
            externalLevel={inCall ? level : 0.06}
            className="rounded-full"
          />
          <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
            <span
              className={cn(
                'flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-black/35 text-base font-bold tracking-tight text-white shadow-lg backdrop-blur-sm',
                status === 'speaking' && 'scale-105 border-[#4f8ef7]/50',
              )}
            >
              {buyerInitials(scenario.buyer_name)}
            </span>
          </span>
        </div>
        <p className="mt-3 text-center text-sm font-semibold" style={{ color: VP.text }}>
          {scenario.buyer_name}
        </p>
        <p className="mt-0.5 line-clamp-2 max-w-[16rem] text-center text-xs" style={{ color: VP.textSecondary }}>
          {scenario.hook}
        </p>
        {!sessionToken && gated ? (
          <p className="mt-3 flex items-center gap-1.5 text-xs" style={{ color: VP.textSecondary }}>
            <Lock className="h-3.5 w-3.5" />
            Locked until {firstName}&apos;s line is verified on your phone
          </p>
        ) : null}
        {callQuotaUsed && !inCall ? (
          <p className="mt-3 max-w-xs text-center text-xs leading-relaxed" style={{ color: VP.textSecondary }}>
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
