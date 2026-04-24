'use client'

import Link from 'next/link'
import styles from './CtaBlock.module.css'

export function CtaBlock() {
  return (
    <section className={styles.section} id="cta">
      <div className={styles.orb} aria-hidden />
      <div className={styles.inner}>
        <div className="section-eyebrow reveal reveal-r">Get started today</div>
        <h2 className={`${styles.h2} reveal reveal-scale reveal-d1`}>
          Your team&apos;s next top performer is <em className={styles.em}>one session away.</em>
        </h2>
        <p className={`${styles.sub} reveal reveal-l reveal-d2`}>No setup fee. No credit card. Works in 48 hours.</p>
        <div className={`${styles.actions} reveal reveal-up reveal-d3`}>
          <Link href="/auth/login?tab=create" className={styles.btnPrimary}>
            Get SalesNest free
          </Link>
          <Link href="/auth/login" className={styles.btnGhost}>
            Log in
          </Link>
        </div>
        <p className={styles.mail}>
          <a href="mailto:info@salesnest.org">info@salesnest.org</a>
        </p>
      </div>
    </section>
  )
}
