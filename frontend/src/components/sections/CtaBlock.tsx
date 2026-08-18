'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'

export function CtaBlock() {
  return (
    <section
      id="cta"
      className="cosmos-landing-snap-section relative flex min-h-dvh items-center justify-center overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(5rem,10vh,7rem)]"
      data-landing-snap
    >
      {/* Atmosphere */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden>
        <div className="absolute left-1/2 top-[42%] h-[min(72vw,520px)] w-[min(110vw,820px)] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.18)_0%,rgba(79,142,247,0.05)_38%,transparent_68%)]" />
        <div className="absolute bottom-[-10%] left-1/2 h-[280px] w-[min(100vw,720px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.08)_0%,transparent_70%)] blur-2xl" />
        <motion.div
          className="absolute left-1/2 top-[46%] h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#4f8ef7]/20 blur-[90px]"
          animate={{ opacity: [0.35, 0.7, 0.35], scale: [0.92, 1.08, 0.92] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      <div className="relative z-[2] mx-auto w-full max-w-[720px] text-center">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.p
            variants={fadeUp}
            className="font-mono text-[10px] font-medium uppercase tracking-[0.36em] text-[#4f8ef7]"
          >
            SalesNest
          </motion.p>

          <motion.h2
            variants={fadeUp}
            className="mt-5 font-display text-[clamp(32px,5.2vw,56px)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--text)]"
          >
            Train like the deal is already on the line.
          </motion.h2>

          <motion.p
            variants={fadeUp}
            className="mx-auto mt-5 max-w-[28rem] text-[clamp(15px,1.5vw,17px)] leading-relaxed text-[color:var(--text-40)]"
          >
            Company DNA in. Hatch practice out. Book a demo and see how your team
            ramps with real buyer moments.
          </motion.p>

          <motion.div
            variants={fadeUp}
            className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4"
          >
            <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
              <BookDemoButton className="inline-flex items-center gap-2 rounded-xl border-0 bg-[#4f8ef7] px-7 py-3.5 text-[15px] font-bold text-white no-underline shadow-[0_0_0_1px_rgba(79,142,247,0.28),0_14px_44px_-10px_rgba(79,142,247,0.55)] transition-[background,box-shadow] hover:bg-[#3d7de0] hover:shadow-[0_0_0_1px_rgba(79,142,247,0.4),0_18px_52px_-8px_rgba(79,142,247,0.6)]">
                Book a demo
                <ArrowRight className="h-4 w-4" aria-hidden />
              </BookDemoButton>
            </motion.div>

            <Link
              href="/auth/login"
              className="inline-flex items-center rounded-xl border border-[color:var(--border)] bg-transparent px-6 py-3.5 text-[15px] font-semibold text-[color:var(--text-subhead)] no-underline transition-colors hover:border-[color:var(--border-hover)] hover:text-[color:var(--text)]"
            >
              Log in
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
