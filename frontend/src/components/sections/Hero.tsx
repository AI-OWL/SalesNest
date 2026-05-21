'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import styles from './Hero.module.css'

const ease = [0.19, 1, 0.22, 1] as const

export function Hero() {
  const parallaxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = parallaxRef.current
    if (!el) return
    const scroller = document.querySelector<HTMLElement>('.cosmos-viewport-scroller')
    const scrollTop = () => (scroller ? scroller.scrollTop : window.scrollY)
    const onScroll = () => {
      const s = scrollTop()
      const rotX = Math.max(0, 6 - s * 0.006)
      const transY = s * 0.15
      el.style.transform = `perspective(1200px) rotateX(${rotX}deg) translateY(${transY}px)`
    }
    const target: HTMLElement | Window = scroller ?? window
    target.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => target.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <section className={styles.hero} id="hero">
      <div className={`${styles.orb} ${styles.orb1}`} />
      <div className={`${styles.orb} ${styles.orb2}`} />
      <div className={`${styles.orb} ${styles.orb3}`} />

      <div className={styles.content}>
        <motion.div
          className={styles.badge}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.9, ease }}
        >
          <span className={styles.badgeDot} />
          Hatch-powered sales training · Built for 2026
        </motion.div>

        <motion.h1
          className={styles.h1}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.38, duration: 0.9, ease }}
        >
          Train smarter.
        </motion.h1>
        <motion.span
          className={styles.h1Accent}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.52, duration: 0.9, ease }}
        >
          Close more.
        </motion.span>

        <motion.p
          className={styles.sub}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.68, duration: 0.9, ease }}
        >
          Hatch roleplay, real-time scoring, and gamified practice — so your team is always getting better. Upload your
          company DNA and we build the rest.
        </motion.p>

        <motion.div
          className={styles.ctas}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.82, duration: 0.9, ease }}
        >
          <Link href="/auth/login" className={styles.btnPrimary}>
            Get Started Free
          </Link>
          <Link href="/lp/request-demo" className={styles.btnSecondary}>
            Watch 90-second demo
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
              <path
                d="M3 7H11M11 7L7.5 3.5M11 7L7.5 10.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
        </motion.div>

        <motion.div
          className={styles.mockupOuter}
          initial={{ opacity: 0, rotateX: 16, y: 40 }}
          animate={{ opacity: 1, rotateX: 6, y: 0 }}
          transition={{ delay: 1.0, duration: 1.3, ease }}
          style={{ perspective: 1200, transformOrigin: '50% 0%' }}
        >
          <div ref={parallaxRef} style={{ transformStyle: 'preserve-3d' }}>
            <div className={styles.mockupShell}>
              <div className={styles.mockupBar}>
                <div className={`${styles.dot} ${styles.dotR}`} />
                <div className={`${styles.dot} ${styles.dotY}`} />
                <div className={`${styles.dot} ${styles.dotG}`} />
                <div className={styles.mockupUrl}>app.salesnest.io · Training Hub</div>
              </div>

              <div className={styles.mockupInner}>
                <div className={styles.sidebar}>
                  <div className={styles.sidebarLogo}>
                    <div className={styles.sidebarLogoDot} />
                    Sales<span>Nest</span>
                  </div>
                  {['Dashboard', 'Training Hub', 'Sessions', 'Leaderboard', 'CRM Integrations'].map((item, i) => (
                    <div key={item} className={`${styles.sidebarItem} ${i === 1 ? styles.sidebarItemActive : ''}`}>
                      <div className={styles.sidebarItemIcon} />
                      {item}
                    </div>
                  ))}
                </div>

                <div className={styles.mainPanel}>
                  <div className={styles.panelHeader}>
                    <div>
                      <div className={styles.panelTitle}>Welcome back, Alex</div>
                      <div className={styles.panelSub}>Every conversation makes you better.</div>
                    </div>
                    <div className={styles.liveBadge}>
                      <span className={styles.liveDot} />
                      Hatch Live
                    </div>
                  </div>

                  <div className={styles.statsRow}>
                    {[
                      { label: 'Week Score', val: '87%', delta: '↑ 12% vs last week' },
                      { label: 'Sessions', val: '24', delta: '3 pending today' },
                      { label: 'Team Rank', val: '#3', delta: '↑ Up 2 spots', gold: true },
                    ].map((s) => (
                      <div key={s.label} className={styles.statCard}>
                        <div className={styles.statLabel}>{s.label}</div>
                        <div className={styles.statVal}>{s.val}</div>
                        <div
                          className={styles.statDelta}
                          style={s.gold ? { color: 'var(--amber)' } : undefined}
                        >
                          {s.delta}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className={styles.progressSection}>
                    <div className={styles.progressTitle}>Module completion</div>
                    {[
                      { label: 'Company DNA', pct: 100, color: 'linear-gradient(90deg,#3dffc0,#2ee8a8)' },
                      { label: 'Objection handling', pct: 74, color: 'linear-gradient(90deg,#6366f1,#818cf8)' },
                      { label: 'Voice coaching', pct: 52, color: 'linear-gradient(90deg,#fbbf24,#f59e0b)' },
                      { label: 'Pre-call warmup', pct: 88, color: 'linear-gradient(90deg,#60a5fa,#3b82f6)' },
                    ].map((p) => (
                      <div key={p.label} className={styles.progressRow}>
                        <span className={styles.progressLabel}>{p.label}</span>
                        <div className={styles.progressTrack}>
                          <div className={styles.progressFill} style={{ width: `${p.pct}%`, background: p.color }} />
                        </div>
                        <span className={styles.progressPct}>{p.pct}%</span>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className={styles.chatLabel}>Live Hatch Coach</div>
                    <div className={styles.chatMsg}>
                      <div className={`${styles.avatar} ${styles.avatarAi}`}>H</div>
                      <div className={styles.bubble}>
                        Great pacing! Try anchoring the value prop before your discovery question.
                      </div>
                    </div>
                    <div className={styles.chatMsg}>
                      <div className={`${styles.avatar} ${styles.avatarUser}`}>JD</div>
                      <div className={`${styles.bubble} ${styles.bubbleUser}`}>
                        Got it — lead with the outcome, then probe?
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
