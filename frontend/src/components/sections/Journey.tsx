'use client'

import { motion } from 'framer-motion'
import { Upload, Cpu, Mic, TrendingUp } from 'lucide-react'
import { fadeUp, staggerContainer, slideFromLeft, slideFromRight, viewportOnce } from '@/lib/animations'
import styles from './Journey.module.css'

const steps = [
  {
    num: '01',
    label: 'Foundation',
    icon: Upload,
    color: 'teal' as const,
    title: 'Upload Company DNA',
    desc: 'Drop in SOPs, call recordings, decks, and playbooks. Any format. We ingest everything and build your knowledge graph.',
  },
  {
    num: '02',
    label: 'Generate',
    icon: Cpu,
    color: 'purple' as const,
    title: 'AI Builds Your Modules',
    desc: 'Role-specific learning paths, objection libraries, and voice scenarios — generated automatically in under 60 minutes.',
  },
  {
    num: '03',
    label: 'Practice',
    icon: Mic,
    color: 'amber' as const,
    title: 'Reps Train on Voice AI',
    desc: 'Real-time scored practice sessions. AI coaches tone, pacing, and technique on every conversation.',
  },
  {
    num: '04',
    label: 'Reporting',
    icon: TrendingUp,
    color: 'blue' as const,
    title: 'Insights Flow to Managers',
    desc: 'Weekly objection maps, ramp velocity data, and skill gap reports — zero extra work required from anyone.',
  },
]

const iconColors: Record<string, string> = {
  teal: 'var(--teal)',
  purple: '#a5b4fc',
  amber: 'var(--amber)',
  blue: 'var(--blue)',
}

export function Journey() {
  return (
    <section className={styles.section} id="journey">
      <div className={styles.container}>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.header}
        >
          <motion.div variants={fadeUp} className="section-eyebrow">
            How it works
          </motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            From DNA to deals in four moves
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            A clear path for enablement: ingest, generate, practice, report — without another tool to babysit.
          </motion.p>
        </motion.div>

        <div className={styles.stack}>
          {steps.map((s, i) => {
            const Icon = s.icon
            const isEven = i % 2 === 0
            return (
              <motion.div
                key={s.num}
                variants={isEven ? slideFromLeft : slideFromRight}
                initial="hidden"
                whileInView="visible"
                viewport={viewportOnce}
                className={`${styles.step} ${styles[`rail-${s.color}`]}`}
                style={{ opacity: 1, transform: 'none' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
                  <motion.div
                    whileHover={{ scale: 1.1, rotate: 5 }}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 10,
                      background: 'rgba(255,255,255,0.04)',
                      border: '1px solid rgba(255,255,255,0.08)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={18} style={{ color: iconColors[s.color] }} />
                  </motion.div>
                  <span className={styles.stepIdx}>{s.num}</span>
                </div>
                <span className={styles.bgNum}>{s.num}</span>
                <div className={styles.stepBody}>
                  <h3 className={styles.title}>{s.title}</h3>
                  <p className={styles.desc}>{s.desc}</p>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
