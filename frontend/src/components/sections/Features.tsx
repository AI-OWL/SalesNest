'use client'

import { useEffect, useRef } from 'react'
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
  const cardRefs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = cardRefs.current.indexOf(e.target as HTMLDivElement)
            setTimeout(() => {
              const el = e.target as HTMLElement
              el.style.opacity = '1'
              el.style.transform = 'translate3d(0, 0, 0)'
            }, Math.max(0, idx) * 80)
            obs.unobserve(e.target)
          }
        })
      },
      { threshold: 0.1 },
    )
    cardRefs.current.forEach((el) => el && obs.observe(el))
    return () => obs.disconnect()
  }, [])

  return (
    <section className={styles.section} id="features">
      <div className={styles.container}>
        <div className={styles.header}>
          <div className="section-eyebrow reveal reveal-l">What we build for you</div>
          <h2 className={`${styles.h2} reveal reveal-r reveal-d1`}>
            From chaos to a team that
            <br />
            <em className={styles.accent}>trains itself</em>
          </h2>
          <p className={`${styles.sub} reveal reveal-l reveal-d2`}>
            Upload your SOPs, call recordings, and playbooks. SalesNest builds the rest — automatically, for every role.
          </p>
        </div>

        <div className={styles.grid}>
          {features.map((f, i) => (
            <div
              key={f.title}
              ref={(el) => {
                cardRefs.current[i] = el
              }}
              className={`${styles.card} ${f.wide ? styles.cardWide : ''} ${styles[`accent-${f.color}`]}`}
              style={{
                opacity: 0,
                transform: `translate3d(${i % 2 === 0 ? -48 : 48}px, 36px, 0)`,
                transition: 'opacity .85s var(--ease-expo), transform 1s var(--ease-expo)',
              }}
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
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
