'use client'

import { motion } from 'framer-motion'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import styles from './Features.module.css'

const features = [
  {
    tag: '01 · Foundation',
    title: 'Company DNA Engine',
    desc: 'Upload your SOPs, call transcripts, and playbooks. Our AI builds a living knowledge graph unique to your organization — then generates role-specific training modules automatically.',
    icon: '🧬',
    color: 'teal' as const,
    wide: true,
    checks: [
      'SOPs & company policies ingested',
      '48 call transcripts analyzed',
      'Product decks & pricing extracted',
      'Role-specific modules generated',
    ],
  },
  {
    tag: '02 · Practice',
    title: 'AI Voice Training',
    desc: 'Practice live calls with AI personas that know your product, vertical, and objections. Scored in real time on tone, pacing, and technique.',
    icon: '🎙️',
    color: 'purple' as const,
    bars: [
      { label: 'Tone & energy', pct: 91, color: 'var(--teal)' },
      { label: 'Objection handling', pct: 78, color: 'var(--purple)' },
      { label: 'Closing technique', pct: 85, color: 'var(--teal)' },
    ],
  },
  {
    tag: '03 · Intelligence',
    title: 'Pre · Live · Post Call',
    desc: 'Warm up before the call, get coached during, debrief after. The only platform that wraps every call in full AI intelligence.',
    icon: '⚡',
    color: 'amber' as const,
    checks: [
      'Pre-call: buyer research brief',
      'Live: real-time objection cues',
      'Post: talk-time & next steps analysis',
    ],
  },
  {
    tag: '04 · Reporting',
    title: 'Zero-Work Manager Reports',
    desc: 'Objection maps, skill gap heatmaps, and rep progression velocity — delivered to managers automatically. No dashboards to build.',
    icon: '📊',
    color: 'blue' as const,
    checks: [
      'Weekly objection frequency map',
      'Rep-by-rep skill gap analysis',
      'Ramp velocity benchmarks',
    ],
  },
]

export function Features() {
  return (
    <section className={styles.section} id="features">
      <div className={styles.container}>
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.header}
        >
          <motion.div variants={fadeUp} className="section-eyebrow">
            What we build for you
          </motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            From chaos to a team that
            <br />
            <em className={styles.accent}>trains itself</em>
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            Upload your SOPs, call recordings, and playbooks. SalesNest builds the rest — automatically, for every
            role.
          </motion.p>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.grid}
        >
          {features.map((f) => (
            <motion.div
              key={f.title}
              variants={fadeUp}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className={`${styles.card} ${f.wide ? styles.cardWide : ''} ${styles[`accent-${f.color}`]}`}
              style={{ opacity: 1, transform: 'none' }}
            >
              <div className={styles.cardLead}>
                <span className={styles.cardEmoji} aria-hidden>
                  {f.icon}
                </span>
                <span className={styles.cardTag}>{f.tag}</span>
              </div>
              <h3 className={styles.cardTitle}>{f.title}</h3>
              <p className={styles.cardDesc}>{f.desc}</p>

              {f.checks && (
                <div className={styles.cardVisual}>
                  <div className={styles.checkList}>
                    {f.checks.map((c) => (
                      <div key={c} className={styles.checkItem}>
                        {c}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {f.bars && (
                <div className={styles.cardVisual}>
                  {f.bars.map((b) => (
                    <div key={b.label} className={styles.barRow}>
                      <span className={styles.barLabel}>{b.label}</span>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} style={{ width: `${b.pct}%`, background: b.color }} />
                      </div>
                      <span className={styles.barNum}>{b.pct}</span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
