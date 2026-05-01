'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import { CtaStringWavesCanvas } from '@/components/ui/canvas'
import styles from './CtaBlock.module.css'

export function CtaBlock() {
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.96, 1.0])
  const opacity = useTransform(scrollYProgress, [0, 0.3], [0.6, 1])

  return (
    <section ref={ref} className={styles.section} id="cta">
      <CtaStringWavesCanvas className={styles.waves} trailScale={0.85} />
      <div className={styles.spotlight} aria-hidden />
      <div className={styles.orb} aria-hidden />

      <motion.div style={{ scale, opacity }} className={styles.inner}>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.div variants={fadeUp} className={styles.eyebrow}>
            Talk with us
          </motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            Your team&apos;s next top performer is{' '}
            <span className={styles.accentPhrase}>one session away.</span>
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            See your workflow in a guided walkthrough — no obligation.
          </motion.p>
          <motion.div variants={fadeUp} className={styles.actions}>
            <motion.div
              whileHover={{ scale: 1.04, boxShadow: '0 0 48px rgba(79,142,247,0.45)' }}
              whileTap={{ scale: 0.96 }}
            >
              <Link href="/lp/pricing" className={styles.btnPrimary}>
                Request pricing
                <ArrowRight size={16} style={{ marginLeft: 8 }} aria-hidden />
              </Link>
            </motion.div>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Link href="/auth/login" className={styles.btnGhost}>
                Log in
              </Link>
            </motion.div>
          </motion.div>
          <motion.p variants={fadeUp} className={styles.mail}>
            <a href="mailto:info@salesnest.org">info@salesnest.org</a>
          </motion.p>
        </motion.div>
      </motion.div>
    </section>
  )
}
