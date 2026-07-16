'use client'

import * as React from 'react'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useDemoBooking } from '@/components/landing/DemoBookingProvider'

export interface HeroSectionProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title: React.ReactNode
  /** Rotating accent line; omit or pass [] to hide (no blue typewriter line). */
  animatedTexts?: string[]
  subtitle: string
  /** Set to hide the stat pill above the CTA. */
  infoBadgeText?: string | null
  ctaButtonText: string
  /** Where the primary CTA navigates (defaults to request demo). */
  ctaHref?: string
  /** Open the calendar booking modal instead of navigating. */
  openBookingModal?: boolean
  socialProofText?: string
  proofPoints?: string[]
  avatars?: {
    src: string
    alt: string
    fallback: string
  }[]
  /** `logos` = reserved strip for future client marks (no avatars). */
  socialProofVariant?: 'avatars' | 'logos'
}

const HeroSection = React.forwardRef<HTMLDivElement, HeroSectionProps>(
  (
    {
      className,
      title,
      animatedTexts = [],
      subtitle,
      infoBadgeText,
      ctaButtonText,
      ctaHref = '/lp/request-demo',
      openBookingModal = false,
      socialProofText,
      proofPoints = [],
      avatars = [],
      socialProofVariant = 'avatars',
      ...props
    },
    ref,
  ) => {
    const { openDemoBooking } = useDemoBooking()
    const [textIndex, setTextIndex] = React.useState(0)
    const [displayText, setDisplayText] = React.useState('')
    const [isDeleting, setIsDeleting] = React.useState(false)

    const showAnimatedLine = animatedTexts.length > 0

    React.useEffect(() => {
      if (!animatedTexts.length) return
      const fullText = animatedTexts[textIndex] ?? ''
      const doneTyping = !isDeleting && displayText === fullText
      const doneDeleting = isDeleting && displayText === ''

      if (doneTyping) {
        const pauseTimeout = window.setTimeout(() => setIsDeleting(true), 1300)
        return () => window.clearTimeout(pauseTimeout)
      }

      if (doneDeleting) {
        setIsDeleting(false)
        setTextIndex((prev) => (prev + 1) % animatedTexts.length)
        return
      }

      const typingSpeed = isDeleting ? 52 : 88
      const stepTimeout = window.setTimeout(() => {
        setDisplayText((prev) =>
          isDeleting ? prev.substring(0, prev.length - 1) : fullText.substring(0, prev.length + 1),
        )
      }, typingSpeed)

      return () => window.clearTimeout(stepTimeout)
    }, [displayText, isDeleting, textIndex, animatedTexts])

    return (
      <section
        className={cn(
          'mx-auto flex w-full max-w-[min(100%,120rem)] flex-col items-center justify-center px-5 py-10 text-center md:px-8 md:py-14 lg:py-16',
          className,
        )}
        ref={ref}
        {...props}
      >
        <div className="max-w-[min(100%,126rem)]">
          <h1
            className={cn(
              'text-balance font-bold tracking-[-0.06em] text-[color:var(--text)]',
              showAnimatedLine
                ? 'text-[clamp(6.5rem,15vw,14.8rem)] leading-[0.89]'
                : 'mx-auto max-w-[17ch] text-[clamp(3.45rem,8.7vw,8.35rem)] leading-[0.95] sm:max-w-[18ch]',
            )}
          >
            {title}
            {showAnimatedLine ? (
              <span className="relative mx-auto mt-2 block w-fit">
                <span className="inline-block min-h-[2.05em] leading-[0.92] text-[color:var(--brand)]">
                  {displayText}
                  <span className="animate-pulse">|</span>
                </span>
              </span>
            ) : null}
          </h1>

          <p className="mx-auto mt-6 max-w-2xl text-[clamp(0.98rem,1.25vw,1.18rem)] leading-relaxed text-[color:var(--text-subhead)] md:mt-7">
            {subtitle}
          </p>

          {proofPoints.length > 0 ? (
            <div className="mx-auto mt-7 flex max-w-4xl flex-wrap items-center justify-center gap-3">
              {proofPoints.map((point) => (
                <span
                  key={point}
                  className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-[color:var(--bg2)] px-4 py-2 text-sm font-semibold text-[color:var(--text)]"
                >
                  <span className="size-2 rounded-full bg-[color:var(--brand)]" aria-hidden />
                  {point}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        <div className="mt-8 flex flex-col items-center gap-5 md:mt-10">
          {infoBadgeText ? (
            <div className="inline-flex items-center rounded-lg border border-[color:var(--border)] bg-[color:var(--bg2)] px-3.5 py-1 text-xs font-medium text-[color:var(--text-40)] md:text-sm">
              {infoBadgeText}
            </div>
          ) : null}

          {openBookingModal ? (
            <Button
              type="button"
              size="lg"
              onClick={() => openDemoBooking()}
              className="rounded-xl bg-[color:var(--brand)] px-9 py-5 text-base font-semibold text-white shadow-[0_10px_28px_rgba(79,142,247,0.22)] transition-transform hover:bg-[color:var(--brand-hover)] md:px-11 md:py-6 md:text-lg [animation:hero-cta-float_2.8s_ease-in-out_infinite]"
            >
              {ctaButtonText}
            </Button>
          ) : (
            <Button
              size="lg"
              asChild
              className="rounded-xl bg-[color:var(--brand)] px-9 py-5 text-base font-semibold text-white shadow-[0_10px_28px_rgba(79,142,247,0.22)] transition-transform hover:bg-[color:var(--brand-hover)] md:px-11 md:py-6 md:text-lg [animation:hero-cta-float_2.8s_ease-in-out_infinite]"
            >
              <Link href={ctaHref}>{ctaButtonText}</Link>
            </Button>
          )}

          {socialProofVariant === 'logos' ? (
            <div className="mt-4 flex w-full max-w-2xl flex-col items-center gap-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--text-40)]">Trusted by</p>
              <div className="flex w-full flex-wrap items-center justify-center gap-4 sm:gap-8">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-9 w-[5.5rem] rounded-lg border border-[color:var(--border)] bg-[color:var(--bg2)] sm:h-10 sm:w-28"
                    aria-hidden
                    title="Client logo"
                  />
                ))}
              </div>
              <p className="max-w-sm text-center text-xs leading-snug text-[color:var(--text-40)]">
                Partner marks will appear here — same layout, your customers&apos; brands.
              </p>
            </div>
          ) : avatars.length > 0 ? (
            <div className="mt-2 flex items-center justify-center">
              <div className="flex -space-x-3">
                {avatars.map((avatar) => (
                  <Avatar key={avatar.alt} className="border-2 border-[color:var(--cosmos-base)]">
                    <AvatarImage src={avatar.src} alt={avatar.alt} />
                    <AvatarFallback>{avatar.fallback}</AvatarFallback>
                  </Avatar>
                ))}
              </div>
              {socialProofText ? (
                <p className="ml-4 text-xs font-medium text-[color:var(--text-40)] md:text-sm">{socialProofText}</p>
              ) : null}
            </div>
          ) : null}
        </div>

        <style>{`
          @keyframes hero-cta-float {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-3px); }
          }
        `}</style>
      </section>
    )
  },
)

HeroSection.displayName = 'HeroSection'

export { HeroSection }
