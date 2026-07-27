'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'

export function CtaBlock() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.96, 1.0])
  const opacity = useTransform(scrollYProgress, [0, 0.3], [0.6, 1])

  return (
    <section
      ref={ref}
      id="cta"
      className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(5.5rem,12vh,8rem)] pb-[clamp(3.5rem,7vh,5.5rem)]"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-[38%] z-[1] h-[min(48vw,320px)] w-[min(92vw,720px)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.14)_0%,rgba(79,142,247,0.04)_42%,transparent_68%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(circle,rgba(79,142,247,0.1)_0%,transparent_55%)] blur-[48px]"
        aria-hidden
      />

      <motion.div style={{ scale, opacity }} className="relative z-[2] mx-auto max-w-[680px] text-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.div
            variants={fadeUp}
            className="mb-1 font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#505058]"
          >
            Get started today
          </motion.div>
          <motion.h2
            variants={fadeUp}
            className="mt-3.5 font-display text-[clamp(32px,4.5vw,54px)] font-bold leading-[1.06] tracking-[-0.035em] text-[color:var(--text)]"
          >
            Your team&apos;s next top performer is{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic] [text-shadow:0_0_72px_rgba(79,142,247,0.35)]">
              one session away.
            </em>
          </motion.h2>
          <motion.p
            variants={fadeUp}
            className="mt-4 text-[clamp(15px,1.5vw,17px)] font-normal text-[color:var(--text-40)]"
          >
            No setup fee. No credit card. Works in 48 hours.
          </motion.p>
          <motion.div variants={fadeUp} className="mt-7 flex flex-wrap justify-center gap-3">
            <motion.div
              whileHover={{ scale: 1.04, boxShadow: '0 0 48px rgba(79,142,247,0.45)' }}
              whileTap={{ scale: 0.96 }}
            >
              <Link
                href="/auth/login?tab=create"
                className="inline-flex items-center rounded-xl border-0 bg-[#4f8ef7] px-7 py-3.5 text-[15px] font-bold text-white no-underline shadow-[0_0_0_1px_rgba(79,142,247,0.25),0_12px_40px_-12px_rgba(79,142,247,0.35)] transition-[background,box-shadow] hover:bg-[#3d7de0] hover:shadow-[0_0_0_1px_rgba(79,142,247,0.35),0_16px_48px_-8px_rgba(79,142,247,0.45)]"
              >
                Start your trial
                <ArrowRight size={16} className="ml-2" aria-hidden />
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Link
                href="/auth/login"
                className="inline-flex items-center justify-center rounded-[10px] border border-[color:var(--border)] bg-transparent px-6 py-3.5 text-[15px] font-semibold text-[color:var(--text-60)] no-underline transition-[color,border-color] hover:border-[color:var(--border-hover)] hover:text-[color:var(--text)]"
              >
                Log in
              </Link>
            </motion.div>
          </motion.div>
          <motion.p variants={fadeUp} className="mt-5 text-[13px]">
            <a
              href="mailto:info@salesnest.org"
              className="font-semibold text-[#4f8ef7] no-underline hover:underline"
            >
              info@salesnest.org
            </a>
          </motion.p>
        </motion.div>
      </motion.div>
    </section>
  )
}
