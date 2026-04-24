'use client'

import { useEffect, useRef } from 'react'
import { Users, BarChart3, Shield } from 'lucide-react'
import styles from './ForTeams.module.css'

const teamCards = [
  {
    icon: Users,
    color: 'teal' as const,
    title: 'Team readiness dashboard',
    desc: 'See which reps are practicing, their streaks, skill progression, and completion rates. Coach with data, not guesswork.',
  },
  {
    icon: BarChart3,
    color: 'purple' as const,
    title: 'Skill & scenario analytics',
    desc: 'Break down performance by module, difficulty, and talk track — ideal for QBRs and enablement planning sessions.',
  },
  {
    icon: Shield,
    color: 'amber' as const,
    title: 'Governance you can stand behind',
    desc: 'Enterprise-grade controls and export-friendly summaries for RevOps, security reviews, and compliance teams.',
  },
]

export function ForTeams() {
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = refs.current.indexOf(e.target as HTMLDivElement)
            setTimeout(() => {
              ;(e.target as HTMLElement).classList.add(styles.cardIn)
            }, Math.max(0, idx) * 120)
            obs.unobserve(e.target)
          }
        })
      },
      { threshold: 0.12 },
    )
    refs.current.forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [])

  return (
    <section className={styles.section} id="teams">
      <div className={styles.container}>
        <div className={styles.header}>
          <div className="section-eyebrow reveal reveal-scale">For teams</div>
          <h2 className={`${styles.h2} reveal reveal-l reveal-d1`}>Built for managers who live in the forecast</h2>
          <p className={`${styles.sub} reveal reveal-r reveal-d2`}>
            Readiness signals, not vanity charts — so you know who is sharp before they hit the dialer.
          </p>
        </div>
        <div className={styles.grid}>
          {teamCards.map((c, i) => {
            const Icon = c.icon
            return (
              <div
                key={c.title}
                ref={(el) => {
                  refs.current[i] = el
                }}
                className={styles.card}
              >
                <div className={styles.cardLead}>
                  <span
                    className={`${styles.accentBar} ${
                      c.color === 'teal' ? styles.barTeal : c.color === 'purple' ? styles.barPurple : styles.barAmber
                    }`}
                    aria-hidden
                  />
                  <Icon className={styles.cardIcon} aria-hidden />
                </div>
                <h3 className={styles.title}>{c.title}</h3>
                <p className={styles.desc}>{c.desc}</p>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
