'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './VoiceShowcase.module.css'

const BAR_COUNT = 16

export function VoiceShowcase() {
  const panelRef = useRef<HTMLDivElement>(null)
  const [panelIn, setPanelIn] = useState(false)
  const [heights, setHeights] = useState(() => Array.from({ length: BAR_COUNT }, () => 20 + Math.random() * 80))

  useEffect(() => {
    const el = panelRef.current
    if (!el) return
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setPanelIn(true)
            obs.unobserve(e.target)
          }
        })
      },
      { threshold: 0.15 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => {
      setHeights(Array.from({ length: BAR_COUNT }, () => 18 + Math.random() * 82))
    }, 800)
    return () => clearInterval(id)
  }, [])

  return (
    <section className={styles.section} id="voice">
      <div className={styles.row}>
        <div className={styles.left}>
          <div className="section-eyebrow reveal reveal-l">Voice intelligence</div>
          <h2 className={`${styles.h2} reveal reveal-l reveal-d1`}>Practice that sounds like the real call</h2>
          <p className={`${styles.sub} reveal reveal-r reveal-d2`}>
            Live-scored sessions with objection personas, pacing feedback, and transcripts your managers can skim in
            seconds.
          </p>
          <div className={`${styles.bullets} reveal reveal-up reveal-d3`}>
            {[
              'Buyer personas tuned to your ICP and talk tracks',
              'Instant scoring on tone, clarity, and objection handling',
              'Session replay + coach notes without building a dashboard',
            ].map((t) => (
              <div key={t} className={styles.bullet}>
                <span className={styles.dot} />
                {t}
              </div>
            ))}
          </div>
        </div>

        <div ref={panelRef} className={`${styles.panel} ${panelIn ? styles.in : ''}`}>
          <div className={styles.wave} aria-hidden>
            {heights.map((h, i) => (
              <div
                key={i}
                className={styles.bar}
                style={{
                  height: `${h}%`,
                  animationDelay: `${i * 0.06}s`,
                }}
              />
            ))}
          </div>

          <div className={styles.transcript}>
            <div className={styles.line}>
              <span className={styles.label}>AI</span>
              “Price is too high compared to X.” — try reframing to outcomes before you concede.
            </div>
            <div className={styles.line}>
              <span className={styles.label}>Rep</span>
              Anchored ROI, asked one more discovery question, then validated their timeline.
            </div>
            <div className={styles.line}>
              <span className={styles.label}>AI</span>
              Strong — tighten the bridge to your proof point in the next pass.
            </div>
          </div>

          <div className={styles.scores}>
            {[
              { label: 'Objection reframe', pct: 88, c: 'var(--teal)' },
              { label: 'Tone confidence', pct: 94, c: 'var(--purple)' },
              { label: 'Discovery quality', pct: 72, c: 'var(--amber)' },
            ].map((s) => (
              <div key={s.label} className={styles.scoreRow}>
                <span className={styles.scoreLabel}>{s.label}</span>
                <div className={styles.scoreTrack}>
                  <div className={styles.scoreFill} style={{ width: `${s.pct}%`, background: s.c }} />
                </div>
                <span className={styles.scorePct}>{s.pct}%</span>
              </div>
            ))}
          </div>

          <div className={styles.chips}>
            <span className={`${styles.chip} ${styles.chipTeal}`}>✓ Strong reframe</span>
            <span className={`${styles.chip} ${styles.chipTeal}`}>✓ Good pacing</span>
            <span className={`${styles.chip} ${styles.chipAmber}`}>↗ Deepen discovery</span>
            <span className={`${styles.chip} ${styles.chipPurple}`}>Try: social proof close</span>
          </div>
        </div>
      </div>
    </section>
  )
}
