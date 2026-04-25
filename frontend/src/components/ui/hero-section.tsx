'use client'

import React, { useCallback, useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ChevronLeft, ChevronRight, Play } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Warm neutrals (reference) + SalesNest teal */
const colors = {
  50: '#f8f7f5',
  100: '#e6e1d7',
  200: '#c8b4a0',
  300: '#a89080',
  400: '#8a7060',
  500: '#6b5545',
  600: '#544237',
  700: '#3c4237',
  800: '#2a2e26',
  900: '#1a1d18',
} as const

const TEAL = '#2DD4BF'

type HeroCarouselSlide = {
  lead: string
  accent: string
  sub: string
  mono: string
}

const HERO_CAROUSEL_SLIDES: HeroCarouselSlide[] = [
  {
    lead: 'Supercharge your team ramp with',
    accent: 'automated onboarding.',
    sub: 'Pre-training, go-live, and post-training — all in one calm, secure system.',
    mono: 'Real-time readiness, seamless handoffs, enterprise-grade control.',
  },
  {
    lead: 'Onboarding that runs itself —',
    accent: 'clarity before day one.',
    sub: 'Pre-training, go-live, post-training — one calm system your team can actually follow.',
    mono: 'Milestones tracked · exec-ready reports · calmer ops.',
  },
  {
    lead: 'De-risk ramp with',
    accent: 'one source of truth.',
    sub: 'Templates, checkpoints, and owners — so nothing slips through the cracks.',
    mono: 'Governance built in · fewer surprises · happier teams.',
  },
]

export type TemplateHeroProps = {
  footer?: React.ReactNode
  className?: string
}

/**
 * Reference-style editorial hero: three-band typography, blueprint grid,
 * L-brackets, chevron rails, floaters, word stagger, mouse bloom — SalesNest theme.
 */
export function Component({ footer, className }: TemplateHeroProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const gradientRef = useRef<HTMLDivElement>(null)
  const patternId = useId().replace(/:/g, 'g')
  const reduceCarouselMotion = useReducedMotion()
  const [carouselIndex, setCarouselIndex] = useState(0)
  const slideCount = HERO_CAROUSEL_SLIDES.length
  const activeSlide = HERO_CAROUSEL_SLIDES[carouselIndex]!

  const goPrev = useCallback(() => {
    setCarouselIndex((i) => (i - 1 + slideCount) % slideCount)
  }, [slideCount])

  const goNext = useCallback(() => {
    setCarouselIndex((i) => (i + 1) % slideCount)
  }, [slideCount])

  const slideMotion = reduceCarouselMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: { duration: 0.12 },
      }
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -12 },
        transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const },
      }

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const words = root.querySelectorAll<HTMLElement>('.word')

    if (reduce) {
      words.forEach((w) => {
        w.style.opacity = '1'
        w.style.transform = 'none'
        w.style.filter = 'none'
      })
      root.querySelectorAll<HTMLElement>('.floating-element').forEach((el) => {
        el.classList.add('floating-element--run')
      })
      return
    }

    const timers: number[] = []
    words.forEach((word) => {
      const delay = parseInt(word.getAttribute('data-delay') || '0', 10)
      timers.push(
        window.setTimeout(() => {
          word.style.animation = 'sn-ref-word-appear 0.8s ease-out forwards'
        }, delay),
      )
    })

    const gradient = gradientRef.current
    const onMouseMove = (e: MouseEvent) => {
      if (gradient) {
        gradient.style.left = `${e.clientX - 192}px`
        gradient.style.top = `${e.clientY - 192}px`
        gradient.style.opacity = '1'
      }
    }
    const onMouseLeave = () => {
      if (gradient) gradient.style.opacity = '0'
    }
    document.addEventListener('mousemove', onMouseMove, { passive: true })
    document.addEventListener('mouseleave', onMouseLeave)

    const onWordEnter = (e: Event) => {
      const el = e.currentTarget as HTMLElement
      el.style.textShadow = '0 0 22px rgba(45, 212, 191, 0.35), 0 0 18px rgba(200, 180, 160, 0.35)'
    }
    const onWordLeave = (e: Event) => {
      const el = e.currentTarget as HTMLElement
      el.style.textShadow = 'none'
    }
    words.forEach((word) => {
      word.addEventListener('mouseenter', onWordEnter)
      word.addEventListener('mouseleave', onWordLeave)
    })

    const onClick = (e: MouseEvent) => {
      if (!root.contains(e.target as Node)) return
      const ripple = document.createElement('div')
      ripple.className = 'sn-ref-ripple'
      ripple.style.left = `${e.clientX}px`
      ripple.style.top = `${e.clientY}px`
      document.body.appendChild(ripple)
      window.setTimeout(() => ripple.remove(), 1000)
    }
    document.addEventListener('click', onClick)

    let scrolled = false
    const onScroll = () => {
      if (scrolled) return
      scrolled = true
      root.querySelectorAll<HTMLElement>('.floating-element').forEach((el, index) => {
        window.setTimeout(() => el.classList.add('floating-element--run'), index * 200)
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()

    return () => {
      timers.forEach((t) => window.clearTimeout(t))
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseleave', onMouseLeave)
      document.removeEventListener('click', onClick)
      window.removeEventListener('scroll', onScroll)
      words.forEach((word) => {
        word.removeEventListener('mouseenter', onWordEnter)
        word.removeEventListener('mouseleave', onWordLeave)
      })
    }
  }, [])

  const gridStroke = 'rgba(200,180,160,0.07)'

  return (
    <div
      ref={rootRef}
      data-sn-hero-tpl
      className={cn(
        'relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-[#0D1117] via-[#080a0c] to-[#0f1419] font-sans text-[#e6e1d7]',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_50%_20%,rgba(45,212,191,0.06),transparent_55%)]"
        aria-hidden
      />

      <svg className="pointer-events-none absolute inset-0 h-full w-full" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <defs>
          <pattern id={patternId} width={60} height={60} patternUnits="userSpaceOnUse">
            <path d="M 60 0 L 0 0 0 60" fill="none" stroke={gridStroke} strokeWidth={0.5} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        <line x1="0" y1="20%" x2="100%" y2="20%" className="grid-line" style={{ animationDelay: '0.5s' }} stroke="rgba(200,180,160,0.1)" />
        <line x1="0" y1="80%" x2="100%" y2="80%" className="grid-line" style={{ animationDelay: '1s' }} stroke="rgba(200,180,160,0.1)" />
        <line x1="20%" y1="0" x2="20%" y2="100%" className="grid-line" style={{ animationDelay: '1.5s' }} stroke="rgba(200,180,160,0.1)" />
        <line x1="80%" y1="0" x2="80%" y2="100%" className="grid-line" style={{ animationDelay: '2s' }} stroke="rgba(200,180,160,0.1)" />
        <line x1="50%" y1="0" x2="50%" y2="100%" className="grid-line" style={{ animationDelay: '2.5s', opacity: 0.06 }} stroke="rgba(45,212,191,0.12)" />
        <line x1="0" y1="50%" x2="100%" y2="50%" className="grid-line" style={{ animationDelay: '3s', opacity: 0.06 }} stroke="rgba(45,212,191,0.12)" />
        <circle cx="20%" cy="20%" r={2} className="detail-dot" style={{ animationDelay: '3s' }} fill="rgba(200,180,160,0.35)" />
        <circle cx="80%" cy="20%" r={2} className="detail-dot" style={{ animationDelay: '3.2s' }} fill="rgba(200,180,160,0.35)" />
        <circle cx="20%" cy="80%" r={2} className="detail-dot" style={{ animationDelay: '3.4s' }} fill="rgba(200,180,160,0.35)" />
        <circle cx="80%" cy="80%" r={2} className="detail-dot" style={{ animationDelay: '3.6s' }} fill="rgba(200,180,160,0.35)" />
        <circle cx="50%" cy="50%" r={1.5} className="detail-dot" style={{ animationDelay: '4s' }} fill="rgba(45,212,191,0.35)" />
      </svg>

      {/* L-bracket corners (reference framing) */}
      <div className="corner-element pointer-events-none absolute left-6 top-24 md:left-10 md:top-28" style={{ animationDelay: '4s' }}>
        <div className="h-9 w-9 border-l border-t border-[#c8b4a0]/35" />
      </div>
      <div className="corner-element pointer-events-none absolute right-6 top-24 md:right-10 md:top-28" style={{ animationDelay: '4.2s' }}>
        <div className="ml-auto h-9 w-9 border-r border-t border-[#c8b4a0]/35" />
      </div>
      <div className="corner-element pointer-events-none absolute bottom-32 left-6 md:bottom-36 md:left-10" style={{ animationDelay: '4.4s' }}>
        <div className="h-9 w-9 border-b border-l border-[#c8b4a0]/35" />
      </div>
      <div className="corner-element pointer-events-none absolute bottom-32 right-6 md:bottom-36 md:right-10" style={{ animationDelay: '4.6s' }}>
        <div className="ml-auto h-9 w-9 border-b border-r border-[#c8b4a0]/35" />
      </div>

      <div className="floating-element pointer-events-none" style={{ top: '25%', left: '15%', animationDelay: '5s' }} />
      <div className="floating-element pointer-events-none" style={{ top: '60%', left: '85%', animationDelay: '5.5s' }} />
      <div className="floating-element floating-element--dot pointer-events-none" style={{ top: '40%', left: '10%', animationDelay: '6s' }} />
      <div className="floating-element pointer-events-none" style={{ top: '75%', left: '90%', animationDelay: '6.5s' }} />

      <div className="relative z-10 flex min-h-screen flex-col items-center justify-between px-8 py-12 md:px-16 md:py-20">
        {/* Top tagline — mono / reference */}
        <div className="w-full max-w-5xl text-center">
          <h2
            className="text-xs font-mono font-light uppercase tracking-[0.2em] opacity-90 md:text-sm"
            style={{ color: colors[200] }}
          >
            <span className="word inline-block" data-delay={0}>
              Welcome
            </span>{' '}
            <span className="word inline-block" data-delay={200}>
              to
            </span>{' '}
            <span className="word inline-block font-semibold" style={{ color: TEAL }} data-delay={400}>
              SalesNest
            </span>{' '}
            <span className="word inline-block" data-delay={600}>
              —
            </span>{' '}
            <span className="word inline-block" data-delay={800}>
              powering
            </span>{' '}
            <span className="word inline-block" data-delay={1000}>
              your
            </span>{' '}
            <span className="word inline-block" data-delay={1200}>
              automated
            </span>{' '}
            <span className="word inline-block" data-delay={1400}>
              onboarding.
            </span>
          </h2>
          <div
            className="mx-auto mt-4 h-px w-16 opacity-40"
            style={{ background: `linear-gradient(to right, transparent, ${colors[200]}, transparent)` }}
          />
        </div>

        {/* Main headline — chevron carousel */}
        <div className="relative mx-auto flex w-full max-w-5xl items-center justify-center gap-1 md:gap-4 lg:gap-6">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous hero message"
            className="group flex shrink-0 items-center justify-center rounded-lg border border-transparent p-1.5 text-[#c8b4a0]/45 transition hover:border-[#c8b4a0]/25 hover:bg-white/[0.03] hover:text-[#c8b4a0]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/40 sm:p-2"
          >
            <span className="flex items-center gap-0.5" aria-hidden>
              <span className="select-none text-[10px] font-extralight leading-none opacity-70 sm:text-[11px]">—</span>
              <ChevronLeft className="h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10 lg:h-12 lg:w-12" strokeWidth={1} />
            </span>
          </button>
          <div className="relative min-h-[220px] min-w-0 flex-1 md:min-h-[260px] lg:min-h-[280px]">
            <div
              className="pointer-events-none absolute -left-2 top-[42%] hidden h-px w-4 -translate-y-1/2 opacity-30 sm:block md:-left-1 lg:-left-6"
              style={{
                background: colors[200],
                animation: 'sn-ref-word-appear 1s ease-out forwards',
                animationDelay: '3.5s',
              }}
            />
            <div
              className="pointer-events-none absolute -right-2 top-[42%] hidden h-px w-4 -translate-y-1/2 opacity-30 sm:block md:-right-1 lg:-right-6"
              style={{
                background: colors[200],
                animation: 'sn-ref-word-appear 1s ease-out forwards',
                animationDelay: '3.7s',
              }}
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={carouselIndex}
                className="text-center"
                initial={slideMotion.initial}
                animate={slideMotion.animate}
                exit={slideMotion.exit}
                transition={slideMotion.transition}
              >
                <h1
                  className="text-3xl font-semibold leading-[1.08] tracking-tight md:text-5xl lg:text-6xl"
                  style={{ color: colors[50] }}
                >
                  <div className="mb-4 md:mb-6">{activeSlide.lead}</div>
                  <div
                    className="mb-5 text-3xl font-extralight leading-tight tracking-tight md:text-5xl lg:text-6xl"
                    style={{
                      color: TEAL,
                      textShadow: '0 0 48px rgba(45,212,191,0.25), 0 0 80px rgba(45,212,191,0.08)',
                    }}
                  >
                    {activeSlide.accent}
                  </div>
                  <p
                    className="mx-auto max-w-3xl text-xl font-thin leading-relaxed text-[#c8b4a0]/95 md:text-2xl lg:text-3xl"
                    style={{ color: colors[200] }}
                  >
                    {activeSlide.sub}
                  </p>
                </h1>
              </motion.div>
            </AnimatePresence>
          </div>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next hero message"
            className="group flex shrink-0 items-center justify-center rounded-lg border border-transparent p-1.5 text-[#c8b4a0]/45 transition hover:border-[#c8b4a0]/25 hover:bg-white/[0.03] hover:text-[#c8b4a0]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/40 sm:p-2"
          >
            <span className="flex items-center gap-0.5" aria-hidden>
              <ChevronRight className="h-7 w-7 sm:h-8 sm:w-8 md:h-10 md:w-10 lg:h-12 lg:w-12" strokeWidth={1} />
              <span className="select-none text-[10px] font-extralight leading-none opacity-70 sm:text-[11px]">—</span>
            </span>
          </button>
        </div>

        {/* Bottom tagline + dots + CTAs */}
        <div className="w-full max-w-5xl text-center">
          <div
            className="mx-auto mb-4 h-px w-16 opacity-40"
            style={{ background: `linear-gradient(to right, transparent, ${colors[200]}, transparent)` }}
          />
          <AnimatePresence mode="wait" initial={false}>
            <motion.h2
              key={carouselIndex}
              className="text-xs font-mono font-light uppercase tracking-[0.2em] opacity-90 md:text-sm"
              style={{ color: colors[200] }}
              initial={slideMotion.initial}
              animate={slideMotion.animate}
              exit={slideMotion.exit}
              transition={slideMotion.transition}
            >
              {activeSlide.mono}
            </motion.h2>
          </AnimatePresence>
          <div
            className="mt-6 flex justify-center gap-4 opacity-0"
            style={{
              animation: 'sn-ref-word-appear 1s ease-out forwards',
              animationDelay: '4.5s',
            }}
          >
            {HERO_CAROUSEL_SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Hero message ${i + 1} of ${slideCount}`}
                aria-current={i === carouselIndex ? 'step' : undefined}
                onClick={() => setCarouselIndex(i)}
                className={cn(
                  'h-1.5 w-1.5 rounded-full transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF]/50',
                  i === carouselIndex ? 'scale-125 opacity-100' : 'opacity-45 hover:opacity-80',
                )}
                style={{ background: i === carouselIndex ? TEAL : colors[200] }}
              />
            ))}
          </div>

          {footer ? (
            <div className="relative z-20 mt-10 flex flex-wrap items-center justify-center gap-4 md:mt-12 md:gap-5">
              {footer}
            </div>
          ) : null}
        </div>
      </div>

      <div
        ref={gradientRef}
        className="pointer-events-none fixed z-[5] h-96 w-96 rounded-full opacity-0 blur-3xl transition-all duration-500 ease-out"
        style={{
          background: `radial-gradient(circle, rgba(45,212,191,0.14) 0%, rgba(107,85,69,0.1) 35%, transparent 68%)`,
        }}
        aria-hidden
      />
    </div>
  )
}

export function SalesNestHeroFooter() {
  return (
    <>
      <Link
        href="/onboarding"
        className="inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold shadow-lg transition hover:brightness-110"
        style={{ background: TEAL, color: '#0D1117', boxShadow: '0 12px 40px rgba(45,212,191,0.2)' }}
      >
        Get started free
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <Link
        href="/lp/request-demo"
        className="inline-flex items-center gap-3 rounded-xl border px-5 py-3 text-sm transition hover:bg-white/[0.04]"
        style={{ borderColor: 'rgba(200,180,160,0.25)', color: colors[100] }}
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15">
          <Play className="ml-0.5 h-3.5 w-3.5" aria-hidden />
        </span>
        Watch demo
      </Link>
    </>
  )
}
