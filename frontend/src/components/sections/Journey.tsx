'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  BookOpenCheck,
  BrainCircuit,
  Building2,
  Headphones,
  Mic2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import styles from './Journey.module.css'

const STEPS = [
  {
    icon: BrainCircuit,
    title: 'Capture your playbook',
    line: 'Products, buyers, talk tracks, and real conversations become your source of truth.',
    tone: 'blue' as const,
  },
  {
    icon: BookOpenCheck,
    title: 'Build the training',
    line: 'Hatch turns that knowledge into role ready modules, drills, and scenarios.',
    tone: 'sky' as const,
  },
  {
    icon: Mic2,
    title: 'Practice the hard calls',
    line: 'Reps rehearse discovery, objections, and close before revenue is on the line.',
    tone: 'indigo' as const,
  },
  {
    icon: ShieldCheck,
    title: 'See who is ready',
    line: 'Managers get skill gaps, progress, and clear coaching priorities.',
    tone: 'teal' as const,
  },
] as const

const AUDIENCES = [
  {
    id: 'business',
    icon: Building2,
    title: 'For the business',
    color: '#4f8ef7',
    points: [
      'One selling standard across every rooftop and cohort',
      'Faster ramp without burning pipeline on practice',
      'Readiness you can see before forecast risk shows up',
    ],
  },
  {
    id: 'reps',
    icon: Headphones,
    title: 'For reps',
    color: '#6366f1',
    points: [
      'Realistic buyers matched to your industry and motion',
      'Scored practice with clear next drills, not vague notes',
      'Confidence before the live objection, not after',
    ],
  },
  {
    id: 'managers',
    icon: Users,
    title: 'For managers',
    color: '#0d9488',
    points: [
      'See who is ready and who needs the next coaching hour',
      'One coaching system for every manager, not tribal knowledge',
      'Prioritize the skill gaps that actually move forecast',
    ],
  },
] as const

const TONE = {
  blue: {
    iconBg: 'rgba(79, 142, 247, 0.14)',
    icon: '#4f8ef7',
    glow: 'rgba(79, 142, 247, 0.18)',
    ring: 'rgba(79, 142, 247, 0.4)',
  },
  sky: {
    iconBg: 'rgba(56, 189, 248, 0.16)',
    icon: '#0ea5e9',
    glow: 'rgba(14, 165, 233, 0.16)',
    ring: 'rgba(14, 165, 233, 0.35)',
  },
  indigo: {
    iconBg: 'rgba(99, 102, 241, 0.14)',
    icon: '#6366f1',
    glow: 'rgba(99, 102, 241, 0.16)',
    ring: 'rgba(99, 102, 241, 0.35)',
  },
  teal: {
    iconBg: 'rgba(45, 212, 191, 0.16)',
    icon: '#0d9488',
    glow: 'rgba(13, 148, 136, 0.16)',
    ring: 'rgba(13, 148, 136, 0.35)',
  },
} as const

const CYCLE_MS = 3400

export function Journey() {
  const reduceMotion = useReducedMotion() ?? false
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = document.getElementById('journey')
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.3 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (reduceMotion || paused || !inView) return
    const t = window.setTimeout(() => setActive((i) => (i + 1) % STEPS.length), CYCLE_MS)
    return () => window.clearTimeout(t)
  }, [active, paused, reduceMotion, inView])

  return (
    <section className={styles.section} id="journey">
      <div className={styles.container}>
        <motion.header
          className={styles.header}
          initial={reduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className={styles.eyebrow}>How SalesNest works</p>
          <h2 className={styles.h2}>From your playbook to ready reps</h2>
          <p className={styles.sub}>
            Capture how you sell, train to that standard, practice before live deals, and coach with
            visibility for the business, the floor, and every manager in between.
          </p>
        </motion.header>

        <div
          className={styles.flowWrap}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <ol className={styles.flow} aria-label="How SalesNest works">
            {STEPS.map(({ icon: Icon, title, line, tone }, index) => {
              const t = TONE[tone]
              const isActive = active === index
              return (
                <motion.li
                  key={title}
                  className={styles.step}
                  initial={reduceMotion ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{
                    duration: 0.4,
                    delay: reduceMotion ? 0 : 0.1 + index * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {index > 0 ? (
                    <span className={styles.bridge} aria-hidden>
                      <span className={styles.bridgeLine} />
                    </span>
                  ) : null}
                  <button
                    type="button"
                    className={cn(styles.card, isActive && styles.cardActive)}
                    style={
                      {
                        '--step-glow': t.glow,
                        '--step-ring': t.ring,
                        '--step-icon-bg': t.iconBg,
                        '--step-icon': t.icon,
                      } as CSSProperties
                    }
                    onClick={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    aria-current={isActive ? 'step' : undefined}
                  >
                    <span className={styles.stepNum} aria-hidden>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className={styles.iconWrap}>
                      <Icon size={22} strokeWidth={1.75} aria-hidden />
                    </span>
                    <h3 className={styles.stepTitle}>{title}</h3>
                    <p className={styles.stepLine}>{line}</p>
                    {!reduceMotion && isActive ? (
                      <span key={active} className={styles.cardProgress} aria-hidden />
                    ) : null}
                  </button>
                </motion.li>
              )
            })}
          </ol>
        </div>

        <motion.div
          className={styles.audienceBlock}
          initial={reduceMotion ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className={styles.audienceEyebrow}>Who it helps</p>
          <div className={styles.audienceGrid}>
            {AUDIENCES.map(({ id, icon: Icon, title, color, points }) => (
              <article
                key={id}
                className={styles.audienceCard}
                style={{ '--aud-accent': color } as CSSProperties}
              >
                <span className={styles.audienceIcon}>
                  <Icon size={18} strokeWidth={1.75} aria-hidden />
                </span>
                <h3 className={styles.audienceTitle}>{title}</h3>
                <ul className={styles.audienceList}>
                  {points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  )
}
