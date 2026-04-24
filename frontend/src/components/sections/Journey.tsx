'use client'

import { useEffect, useRef } from 'react'
import styles from './Journey.module.css'

const steps = [
  {
    num: '1',
    color: 'teal' as const,
    title: 'Upload Company DNA',
    desc: 'Drop in SOPs, call recordings, decks, and playbooks. Any format. We ingest everything and build your knowledge graph.',
  },
  {
    num: '2',
    color: 'purple' as const,
    title: 'AI Builds Your Modules',
    desc: 'Role-specific learning paths, objection libraries, and voice scenarios — generated automatically in under 60 minutes.',
  },
  {
    num: '3',
    color: 'amber' as const,
    title: 'Reps Train on Voice AI',
    desc: 'Real-time scored practice sessions. AI coaches tone, pacing, and technique on every conversation.',
  },
  {
    num: '4',
    color: 'blue' as const,
    title: 'Insights Flow to Managers',
    desc: 'Weekly objection maps, ramp velocity data, and skill gap reports — zero extra work required from anyone.',
  },
]

export function Journey() {
  const refs = useRef<(HTMLDivElement | null)[]>([])

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            const idx = refs.current.indexOf(e.target as HTMLDivElement)
            setTimeout(() => {
              const el = e.target as HTMLElement
              el.style.opacity = '1'
              el.style.transform = 'translate3d(0, 0, 0)'
            }, Math.max(0, idx) * 100)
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
    <section className={styles.section} id="journey">
      <div className={styles.container}>
        <div className={styles.header}>
          <div className="section-eyebrow reveal reveal-r">How it works</div>
          <h2 className={`${styles.h2} reveal reveal-l reveal-d1`}>From DNA to deals in four moves</h2>
          <p className={`${styles.sub} reveal reveal-r reveal-d2`}>
            A clear path for enablement: ingest, generate, practice, report — without another tool to babysit.
          </p>
        </div>

        <div className={styles.stack}>
          {steps.map((s, i) => (
            <div
              key={s.num}
              ref={(el) => {
                refs.current[i] = el
              }}
              className={`${styles.step} ${styles[`rail-${s.color}`]}`}
            >
              <span className={styles.bgNum}>{s.num}</span>
              <div className={styles.stepMeta}>
                <span className={styles.stepIdx}>0{s.num}</span>
              </div>
              <div className={styles.stepBody}>
                <h3 className={styles.title}>{s.title}</h3>
                <p className={styles.desc}>{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
