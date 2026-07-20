'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Sparkles, Zap, ShieldCheck } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import { cn } from '@/lib/utils'

const PROOF = [
  { icon: Zap, label: 'Live in 48 hours' },
  { icon: ShieldCheck, label: 'No credit card' },
  { icon: Sparkles, label: 'No setup fee' },
] as const

export function CtaBlock() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0, 0.45], [0.97, 1])
  const glowY = useTransform(scrollYProgress, [0, 1], ['8%', '-6%'])

  return (
    <section
      ref={ref}
      id="cta"
      className="relative flex min-h-[min(100dvh,920px)] items-center justify-center overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(5rem,11vh,7.5rem)]"
    >
      {/* Atmosphere */}
      <motion.div
        style={{ y: glowY }}
        className="pointer-events-none absolute inset-0 z-[1]"
        aria-hidden
      >
        <div className="absolute left-1/2 top-[42%] h-[min(70vw,520px)] w-[min(110vw,900px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.28)_0%,rgba(79,142,247,0.1)_38%,transparent_70%)] blur-2xl" />
        <div className="absolute left-[18%] top-[28%] h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(79,142,247,0.16),transparent_68%)] blur-3xl" />
        <div className="absolute right-[14%] top-[58%] h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(111,163,255,0.12),transparent_70%)] blur-3xl" />
      </motion.div>

      <motion.div style={{ scale }} className="relative z-[2] mx-auto w-full max-w-[760px] text-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.div
            variants={fadeUp}
            className="mb-1 inline-flex items-center gap-2 rounded-full border border-[color:color-mix(in_oklab,var(--brand)_28%,var(--border))] bg-[color:color-mix(in_oklab,var(--brand)_10%,var(--bg2))] px-3.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.28em] text-[color:var(--brand-soft)]"
          >
            <span className="size-1.5 rounded-full bg-[color:var(--brand)] shadow-[0_0_12px_rgba(79,142,247,0.9)]" aria-hidden />
            Get started today
          </motion.div>

          <motion.h2
            variants={fadeUp}
            className="mt-5 font-display text-[clamp(2.1rem,5vw,3.5rem)] font-bold leading-[1.05] tracking-[-0.035em] text-[color:var(--text)]"
          >
            Your team&apos;s next top performer is{' '}
            <em className="not-italic bg-gradient-to-r from-[#6fa3ff] via-[#4f8ef7] to-[#3d7de0] bg-clip-text text-transparent [font-style:italic] [filter:drop-shadow(0_0_28px_rgba(79,142,247,0.35))]">
              one session away.
            </em>
          </motion.h2>

          <motion.p
            variants={fadeUp}
            className="mx-auto mt-5 max-w-lg text-[clamp(15px,1.55vw,18px)] leading-relaxed text-[color:var(--text-subhead)]"
          >
            Turn Company DNA into Hatch practice in days — not quarters. Book a demo or start your trial now.
          </motion.p>

          <motion.ul
            variants={fadeUp}
            className="mx-auto mt-7 flex max-w-xl flex-wrap items-center justify-center gap-2.5"
          >
            {PROOF.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-2 rounded-full border border-[color:var(--border)] bg-[color:var(--bg2)] px-3.5 py-2 text-sm font-medium text-[color:var(--text-subhead)]"
              >
                <Icon className="size-3.5 text-[color:var(--brand)]" aria-hidden />
                {label}
              </li>
            ))}
          </motion.ul>

          <motion.div variants={fadeUp} className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.97 }}>
              <BookDemoButton
                className={cn(
                  'inline-flex items-center gap-2 rounded-xl bg-[#4f8ef7] px-7 py-3.5 text-[15px] font-bold text-white',
                  'shadow-[0_0_0_1px_rgba(79,142,247,0.3),0_14px_44px_-10px_rgba(79,142,247,0.55)]',
                  'transition-[background,box-shadow] hover:bg-[#3d7de0]',
                  'hover:shadow-[0_0_0_1px_rgba(79,142,247,0.4),0_18px_52px_-8px_rgba(79,142,247,0.65)]',
                )}
              >
                Book a demo
                <ArrowRight size={16} aria-hidden />
              </BookDemoButton>
            </motion.div>

            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <Link
                href="/auth/login?tab=create"
                className={cn(
                  'inline-flex items-center justify-center rounded-xl border border-[color:var(--border-hover)]',
                  'bg-[color:color-mix(in_oklab,var(--bg2)_80%,transparent)] px-7 py-3.5 text-[15px] font-semibold',
                  'text-[color:var(--text)] no-underline backdrop-blur-sm',
                  'transition-[border-color,background,color] hover:border-[color:color-mix(in_oklab,var(--brand)_40%,var(--border))]',
                  'hover:bg-[color:color-mix(in_oklab,var(--brand)_8%,var(--bg2))]',
                )}
              >
                Start your trial
              </Link>
            </motion.div>
          </motion.div>

          <motion.p variants={fadeUp} className="mt-6 text-sm text-[color:var(--text-40)]">
            Already training with us?{' '}
            <Link
              href="/auth/login"
              className="font-semibold text-[color:var(--brand-soft)] no-underline transition-colors hover:text-[color:var(--brand)] hover:underline"
            >
              Log in
            </Link>
            {' · '}
            <a
              href="mailto:info@salesnest.org"
              className="font-semibold text-[color:var(--brand-soft)] no-underline transition-colors hover:text-[color:var(--brand)] hover:underline"
            >
              info@salesnest.org
            </a>
          </motion.p>
        </motion.div>
      </motion.div>
    </section>
  )
}
