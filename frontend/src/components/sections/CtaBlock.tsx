'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Clock3, CreditCard, Zap } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'
import { LegalLinkTrigger } from '@/components/legal/AuthLegalLinks'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'

const TRUST = [
  { icon: CreditCard, label: 'No credit card' },
  { icon: Clock3, label: 'Live in 48 hours' },
  { icon: Zap, label: 'No setup fee' },
] as const

export function CtaBlock() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const glowY = useTransform(scrollYProgress, [0, 1], ['18%', '-8%'])
  const contentY = useTransform(scrollYProgress, [0, 1], [36, -12])

  return (
    <section
      ref={ref}
      id="cta"
      className="relative flex min-h-[100dvh] flex-col overflow-hidden bg-[color:var(--cosmos-base)]"
    >
      {/* Atmosphere — full-bleed visual plane */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_120%_70%_at_50%_-10%,color-mix(in_oklab,var(--brand)_22%,transparent)_0%,transparent_55%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_55%_at_50%_100%,color-mix(in_oklab,var(--brand)_14%,transparent)_0%,transparent_58%)]" />
        <div
          className="absolute inset-0 opacity-[0.35] dark:opacity-[0.45]"
          style={{
            backgroundImage:
              'linear-gradient(color-mix(in oklab, var(--text) 5%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in oklab, var(--text) 5%, transparent) 1px, transparent 1px)',
            backgroundSize: '56px 56px',
            maskImage: 'radial-gradient(ellipse 75% 60% at 50% 42%, #000 10%, transparent 72%)',
          }}
        />
        <motion.div
          style={{ y: glowY }}
          className="absolute left-1/2 top-[28%] h-[min(55vw,420px)] w-[min(110vw,900px)] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--brand)_28%,transparent)_0%,color-mix(in_oklab,var(--brand)_8%,transparent)_42%,transparent_70%)] blur-[2px]"
        />
        <motion.div
          className="absolute left-1/2 top-[36%] h-40 w-40 -translate-x-1/2 rounded-full bg-[color:var(--brand)]/25 blur-[64px]"
          animate={{ opacity: [0.35, 0.7, 0.35], scale: [1, 1.15, 1] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut' }}
        />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[color:var(--cosmos-base)] to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[color:var(--cosmos-base)] to-transparent" />
      </div>

      <motion.div
        style={{ y: contentY }}
        className="relative z-[2] mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center px-[clamp(24px,5vw,48px)] py-[clamp(5rem,11vh,7.5rem)] text-center"
      >
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="w-full"
        >
          <motion.div variants={fadeUp} className="flex justify-center">
            <SalesNestLogo
              variant="full"
              className="text-[clamp(1.65rem,3.4vw,2.35rem)] text-[color:var(--text)] drop-shadow-[0_0_40px_color-mix(in_oklab,var(--brand)_35%,transparent)] [&_.text-foreground]:text-[color:var(--text)]"
            />
          </motion.div>

          <motion.p
            variants={fadeUp}
            className="mt-5 font-mono text-[11px] font-medium uppercase tracking-[0.28em] text-[color:var(--brand-soft)]"
          >
            Ready when your team is
          </motion.p>

          <motion.h2
            variants={fadeUp}
            className="mt-4 font-display text-[clamp(1.85rem,4.2vw,3.15rem)] font-bold leading-[1.08] tracking-[-0.04em] text-[color:var(--text)]"
          >
            Your next top performer is{' '}
            <span className="bg-gradient-to-r from-[color:var(--brand-soft)] to-[color:var(--brand)] bg-clip-text text-transparent">
              one session away
            </span>
          </motion.h2>

          <motion.p
            variants={fadeUp}
            className="mx-auto mt-4 max-w-[38ch] text-[clamp(0.95rem,1.4vw,1.125rem)] leading-relaxed text-[color:var(--text-subhead)]"
          >
            Put Hatch coaching in front of your reps this week, no long setup, no busywork.
          </motion.p>

          <motion.div
            variants={fadeUp}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <motion.div whileHover={{ scale: 1.03, y: -1 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/auth/login?tab=create"
                className="inline-flex items-center rounded-xl border-0 bg-[color:var(--brand)] px-7 py-3.5 text-[15px] font-bold text-white no-underline shadow-[0_0_0_1px_color-mix(in_oklab,var(--brand)_40%,transparent),0_14px_44px_-10px_color-mix(in_oklab,var(--brand)_55%,transparent)] transition-[background,box-shadow] hover:bg-[color:var(--brand-hover)]"
              >
                Start your trial
                <ArrowRight size={16} className="ml-2" aria-hidden />
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02, y: -1 }} whileTap={{ scale: 0.98 }}>
              <BookDemoButton className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[color:color-mix(in_oklab,var(--brand)_35%,var(--border))] bg-[color:color-mix(in_oklab,var(--brand)_8%,transparent)] px-6 py-3.5 text-[15px] font-semibold text-[color:var(--text)] transition-[background,border-color,color] hover:border-[color:var(--brand)] hover:bg-[color:color-mix(in_oklab,var(--brand)_14%,transparent)]">
                Book a demo
              </BookDemoButton>
            </motion.div>
          </motion.div>

          <motion.ul
            variants={fadeUp}
            className="mt-9 flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5"
          >
            {TRUST.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-2 text-[13px] font-medium text-[color:var(--text-subhead)]"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--brand)_16%,transparent)] text-[color:var(--brand-soft)]">
                  <Icon className="size-3.5" strokeWidth={2.25} aria-hidden />
                </span>
                {label}
              </li>
            ))}
          </motion.ul>

          <motion.p variants={fadeUp} className="mt-7 text-[13px] text-[color:var(--text-40)]">
            Or write us at{' '}
            <a
              href="mailto:info@salesnest.org"
              className="font-semibold text-[color:var(--brand-soft)] no-underline transition-colors hover:text-[color:var(--brand)] hover:underline"
            >
              info@salesnest.org
            </a>
          </motion.p>
        </motion.div>
      </motion.div>

      <footer className="relative z-[2] border-t border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_72%,transparent)] px-[clamp(24px,5vw,48px)] py-5 backdrop-blur-md">
        <div className="mx-auto flex max-w-[980px] flex-col items-center justify-between gap-3 text-[12px] text-[color:var(--text-40)] sm:flex-row">
          <p className="font-medium text-[color:var(--text-subhead)]">
            © {new Date().getFullYear()} SalesNest
          </p>
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2" aria-label="Legal">
            <LegalLinkTrigger
              doc="privacy"
              className="transition-colors hover:text-[color:var(--text)]"
            >
              Privacy
            </LegalLinkTrigger>
            <LegalLinkTrigger
              doc="terms"
              className="transition-colors hover:text-[color:var(--text)]"
            >
              Terms
            </LegalLinkTrigger>
            <Link
              href="/auth/login"
              className="text-[color:var(--text-40)] no-underline transition-colors hover:text-[color:var(--text)]"
            >
              Log in
            </Link>
            <a
              href="mailto:info@salesnest.org"
              className="text-[color:var(--text-40)] no-underline transition-colors hover:text-[color:var(--text)]"
            >
              Contact
            </a>
          </nav>
        </div>
      </footer>
    </section>
  )
}
