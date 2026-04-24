'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import styles from './CtaBlock.module.css'

export function CtaBlock() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.96, 1.0])
  const opacity = useTransform(scrollYProgress, [0, 0.3], [0.6, 1])

  return (
    <section ref={ref} className={styles.section} id="cta">
      <div className={styles.orb} aria-hidden />
      <motion.div style={{ scale, opacity }} className={styles.inner}>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
        >
          <motion.div variants={fadeUp} className="section-eyebrow">
            Get started today
          </motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            Your team&apos;s next top performer is{' '}
            <em className={styles.em}>one session away.</em>
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            No setup fee. No credit card. Works in 48 hours.
          </motion.p>
          <motion.div variants={fadeUp} className={styles.actions}>
            <motion.div whileHover={{ scale: 1.04, boxShadow: '0 0 60px rgba(61,255,192,0.35)' }} whileTap={{ scale: 0.96 }}>
              <Link href="/auth/login?tab=create" className={styles.btnPrimary}>
                Get SalesNest free
                <ArrowRight size={16} style={{ marginLeft: 8 }} />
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
