'use client'

import { Phone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { VP } from '@/components/sections/voicePracticeHeroTokens'
import styles from '@/components/sections/VoicePracticeWaitingCard.module.css'

export type BuyerPlaceholderState = 'idle' | 'loading' | 'ready'

/** Default / waiting right column — no buyer list, objection, or stats. */
export function VoicePracticeWaitingCard({
  className,
  forceVisible,
  state = 'idle',
}: {
  className?: string
  forceVisible?: boolean
  state?: BuyerPlaceholderState
}) {
  const title =
    state === 'loading'
      ? 'Finding buyers…'
      : state === 'ready'
        ? 'Your buyer is ready'
        : 'Buyers ready for your industry'
  const subtitle =
    state === 'loading'
      ? 'Matching personas for your industry.'
      : 'Type an industry on the left and we\'ll put one on the line.'

  return (
    <div
      className={cn(
        'flex h-full min-h-[280px] w-full flex-col items-center justify-center rounded-2xl border px-8 py-12 text-center shadow-sm',
        forceVisible ? 'flex' : 'hidden md:flex',
        className,
      )}
      style={{
        background: VP.bgSubtle,
        borderColor: 'rgba(37, 99, 235, 0.14)',
        boxShadow: VP.shadowCard,
      }}
    >
      <div
        className="relative mb-5 flex size-14 items-center justify-center rounded-[14px]"
        style={{ background: VP.accentSoft }}
      >
        <div
          className={cn('absolute inset-0 rounded-[14px]', styles.pulseRing)}
          style={{ background: VP.violetSoft }}
          aria-hidden
        />
        <Phone className="relative z-[1] size-6" style={{ color: VP.accent }} strokeWidth={1.75} aria-hidden />
      </div>
      <p className="m-0 text-base font-semibold" style={{ color: VP.text }}>
        {title}
      </p>
      <p className="mt-1.5 max-w-[220px] text-[13px] leading-snug" style={{ color: VP.textSecondary }}>
        {subtitle}
      </p>
    </div>
  )
}
