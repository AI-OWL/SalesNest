'use client'

import { motion } from 'framer-motion'
import { Users, BarChart3, Shield } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import styles from './ForTeams.module.css'

const teamCards = [
  {
    icon: Users,
    title: 'Team readiness dashboard',
    desc: 'See which reps are practicing, their streaks, skill progression, and completion rates. Coach with data, not guesswork.',
    iconColor: 'var(--teal)',
  },
  {
    icon: BarChart3,
    title: 'Skill & scenario analytics',
    desc: 'Break down performance by module, difficulty, and talk track — ideal for QBRs and enablement planning sessions.',
    iconColor: '#a5b4fc',
  },
  {
    icon: Shield,
    title: 'Governance you can stand behind',
    desc: 'Enterprise-grade controls and export-friendly summaries for RevOps, security reviews, and compliance teams.',
    iconColor: 'var(--amber)',
  },
]

export function ForTeams() {
  return (
    <section className={styles.section} id="teams">
      <div className={styles.container}>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.header}
        >
          <motion.div variants={fadeUp} className="section-eyebrow">For teams</motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            Built for managers who live in the forecast
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            Readiness signals, not vanity charts — so you know who is sharp before they hit the dialer.
          </motion.p>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.grid}
        >
          {teamCards.map((c) => {
            const Icon = c.icon
            return (
              <motion.div
                key={c.title}
                variants={fadeUp}
                whileHover={{ y: -4 }}
                transition={{ duration: 0.2 }}
                className={styles.card}
                style={{ opacity: 1, transform: 'none' }}
              >
                <div className={styles.cardLead}>
                  <div
                    style={{
                      width: 40,
                      height: 40,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      borderRadius: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={18} style={{ color: c.iconColor }} aria-hidden />
                  </div>
                </div>
                <h3 className={styles.title}>{c.title}</h3>
                <p className={styles.desc}>{c.desc}</p>
              </motion.div>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}
