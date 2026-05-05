'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, BookOpenCheck, BrainCircuit, FileText, Mic2, Rocket, ShieldCheck, Users } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import styles from './Journey.module.css'

const useCases = [
  {
    icon: Rocket,
    label: 'New hire ramp',
    title: 'Get reps ready before they touch pipeline',
    problem: 'New hires learn from scattered decks, shadowing, and manager memory.',
    how: ['Build modules from Company DNA', 'Assign ramp paths by role', 'Track readiness before live calls'],
    outcome: 'Ramp faster',
  },
  {
    icon: Mic2,
    label: 'AI roleplay',
    title: 'Let reps practice the moments that lose deals',
    problem: 'Discovery, pricing, and objection handling get practiced on real buyers.',
    how: ['Simulate buyer personas', 'Score voice practice', 'Retry weak moments until confident'],
    outcome: 'Train with clarity',
  },
  {
    icon: FileText,
    label: 'Tactical feedback',
    title: 'Turn every practice session into clear next steps',
    problem: 'Feedback is too generic, too late, or buried in long call notes.',
    how: ['Summarize what happened', 'Flag talk-track gaps', 'Recommend the next drill'],
    outcome: 'Improve faster',
  },
  {
    icon: BarChart3,
    label: 'Performance management',
    title: 'Know who is ready and who needs coaching',
    problem: 'Managers cannot see readiness until a rep is already struggling.',
    how: ['Track score movement', 'Surface skill gaps', 'Prioritize manager follow-up'],
    outcome: 'Close more',
  },
  {
    icon: BrainCircuit,
    label: 'Company DNA',
    title: 'Keep training specific to your product and buyers',
    problem: 'Generic enablement content does not match your ICP, objections, or proof.',
    how: ['Ingest URLs and documents', 'Connect CRM context', 'Generate a reusable report card'],
    outcome: 'Stay on-brand',
  },
  {
    icon: Users,
    label: 'Team coaching',
    title: 'Give every manager the same coaching system',
    problem: 'Coaching quality depends on which manager a rep happens to get.',
    how: ['Standardize coaching prompts', 'Assign focused modules', 'Measure follow-through'],
    outcome: 'Coach consistently',
  },
]

const flow = [
  { icon: BrainCircuit, title: 'Ingest', body: 'Upload docs, URLs, call notes, and CRM context into Company DNA.' },
  { icon: BookOpenCheck, title: 'Generate', body: 'Create role-specific onboarding, drills, quizzes, and roleplays.' },
  { icon: Mic2, title: 'Practice', body: 'Reps rehearse with AI buyers and get scored on real skills.' },
  { icon: ShieldCheck, title: 'Prove', body: 'Managers see readiness, gaps, and what to coach next.' },
]

export function Journey() {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [isPaused, setIsPaused] = useState(false)
  const marqueeUseCases = [...useCases, ...useCases]

  useEffect(() => {
    const scroller = scrollerRef.current
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!scroller || reduceMotion || isPaused) return

    let frameId = 0
    let lastTime = performance.now()

    const tick = (time: number) => {
      const elapsed = time - lastTime
      lastTime = time

      const midpoint = scroller.scrollWidth / 2
      scroller.scrollLeft += elapsed * 0.035
      if (scroller.scrollLeft >= midpoint) {
        scroller.scrollLeft -= midpoint
      }

      frameId = window.requestAnimationFrame(tick)
    }

    frameId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frameId)
  }, [isPaused])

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
            Use cases
          </motion.div>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            What SalesNest helps your team solve
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            SalesNest connects Company DNA, AI modules, voice roleplay, tactical feedback, and manager reporting into
            one training system.
          </motion.p>
        </motion.div>

        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.flow}
          aria-label="How SalesNest works"
        >
          {flow.map(({ icon: Icon, title, body }, index) => (
            <motion.div key={title} variants={fadeUp} className={styles.flowItem}>
              <span className={styles.flowNumber}>{String(index + 1).padStart(2, '0')}</span>
              <span className={styles.flowIcon}>
                <Icon size={17} aria-hidden />
              </span>
              <span>
                <strong>{title}</strong>
                <small>{body}</small>
              </span>
            </motion.div>
          ))}
        </motion.div>

        <div
          ref={scrollerRef}
          className={styles.marqueeShell}
          aria-label="SalesNest use cases"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocusCapture={() => setIsPaused(true)}
          onBlurCapture={() => setIsPaused(false)}
          onPointerDown={() => setIsPaused(true)}
          onPointerUp={() => setIsPaused(false)}
          onTouchStart={() => setIsPaused(true)}
          onTouchEnd={() => setIsPaused(false)}
        >
          <motion.div
            variants={staggerContainer}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            className={styles.cards}
          >
            {marqueeUseCases.map(({ icon: Icon, label, title, problem, how, outcome }, index) => (
              <motion.article key={`${label}-${index}`} variants={fadeUp} className={styles.card}>
                <div className={styles.cardTop}>
                  <span className={styles.cardIcon}>
                    <Icon size={18} aria-hidden />
                  </span>
                  <span className={styles.badge}>{outcome}</span>
                </div>
                <p className={styles.label}>{label}</p>
                <h3 className={styles.title}>{title}</h3>
                <p className={styles.problem}>{problem}</p>
                <div className={styles.how}>
                  <p>How SalesNest solves it</p>
                  {how.map((item) => (
                    <span key={item}>{item}</span>
                  ))}
                </div>
              </motion.article>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  )
}
