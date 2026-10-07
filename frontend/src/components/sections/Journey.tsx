'use client'

import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { BarChart3, BookOpenCheck, BrainCircuit, ChevronLeft, ChevronRight, FileText, Mic2, Rocket, ShieldCheck, Users } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import styles from './Journey.module.css'

const useCases = [
  {
    icon: Rocket,
    label: 'New hire ramp',
    title: 'Get reps ready before they touch pipeline',
    problem: 'New hires learn from scattered decks, shadowing, and manager memory.',
    how: ['Build modules from Company Information', 'Assign ramp paths by role', 'Track readiness before live calls'],
    outcome: 'Ramp faster',
  },
  {
    icon: Mic2,
    label: 'Hatch practice',
    title: 'Let reps practice the moments that lose deals',
    problem: 'Discovery, pricing, and objection handling get practiced on real prospects.',
    how: ['Practice with prospect personas', 'Score voice practice', 'Retry weak moments until confident'],
    outcome: 'Train with clarity',
  },
  {
    icon: FileText,
    label: 'Tactical feedback',
    title: 'Turn every practice session into clear next steps',
    problem: 'Feedback is too generic, too late, or buried in long call notes.',
    how: ['Summarize what happened', 'Flag talk track gaps', 'Recommend the next drill'],
    outcome: 'Improve faster',
  },
  {
    icon: BarChart3,
    label: 'Performance management',
    title: 'Know who is ready and who needs coaching',
    problem: 'Managers cannot see readiness until a rep is already struggling.',
    how: ['Track score movement', 'Surface skill gaps', 'Prioritize manager follow up'],
    outcome: 'Close more',
  },
  {
    icon: BrainCircuit,
    label: 'Company Information',
    title: 'Keep training specific to your products and prospects',
    problem: 'Generic training does not match your ideal prospects, objections, or proof.',
    how: ['Add your website and documents', 'Connect your CRM', 'Build a company snapshot'],
    outcome: 'Stay on brand',
  },
  {
    icon: Users,
    label: 'Team coaching',
    title: 'Give every manager the same coaching system',
    problem: 'Coaching quality depends on which manager a rep happens to get.',
    how: ['Standardize coaching prompts', 'Assign focused modules', 'Measure follow through'],
    outcome: 'Coach consistently',
  },
]

const flow = [
  {
    icon: BrainCircuit,
    title: 'Build Your Standard',
    body: 'Add your playbooks, products, processes, prospect profiles, and real sales conversations.',
  },
  {
    icon: BookOpenCheck,
    title: 'Create the Training',
    body: 'Turn company knowledge into role specific modules, drills, assessments, and practice scenarios.',
  },
  {
    icon: Mic2,
    title: 'Develop the Skills',
    body: 'Reps rehearse realistic conversations and receive immediate, targeted feedback.',
  },
  {
    icon: ShieldCheck,
    title: 'Measure Readiness',
    body: 'Managers see progress, identify skill gaps, and know exactly where coaching is needed.',
  },
]

function cardsPerView(width: number) {
  if (width >= 1100) return 3
  if (width >= 700) return 2
  return 1
}

export function Journey() {
  const [page, setPage] = useState(0)
  const [perPage, setPerPage] = useState(3)

  useEffect(() => {
    const sync = () => setPerPage(cardsPerView(window.innerWidth))
    sync()
    window.addEventListener('resize', sync)
    return () => window.removeEventListener('resize', sync)
  }, [])

  const pageCount = Math.max(1, Math.ceil(useCases.length / perPage))
  const current = Math.min(page, pageCount - 1)
  const visible = useCases.slice(current * perPage, current * perPage + perPage)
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
          <motion.p
            variants={fadeUp}
            className="font-[family-name:var(--font-mono)] text-sn-xs font-medium uppercase tracking-[0.32em] text-[#4f8ef7]"
          >
            How SalesNest works
          </motion.p>
          <motion.h2 variants={fadeUp} className={styles.h2}>
            Turn Your Sales Playbook
            <br />
            Into Repeatable Performance.
          </motion.h2>
          <motion.p variants={fadeUp} className={styles.sub}>
            SalesNest transforms your company knowledge into structured training, realistic practice, and measurable
            readiness, so every rep learns and performs to the same standard.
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
              <span className={styles.flowNumber}>{index + 1}</span>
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

        <div className={styles.carousel} aria-label="SalesNest use cases" aria-live="polite">
          <div className={styles.stage}>
            {pageCount > 1 ? (
              <button
                type="button"
                className={`${styles.arrow} ${styles.arrowPrev}`}
                onClick={() => setPage(current - 1)}
                disabled={current === 0}
                aria-label="Previous use cases"
              >
                <ChevronLeft size={18} aria-hidden />
              </button>
            ) : null}
            <div
              className={styles.carouselTrack}
              style={{ gridTemplateColumns: `repeat(${perPage}, minmax(0, 1fr))` }}
            >
              {visible.map(({ icon: Icon, label, title, problem, how, outcome }) => (
                <article key={label} className={styles.card}>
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
                </article>
              ))}
            </div>
            {pageCount > 1 ? (
              <button
                type="button"
                className={`${styles.arrow} ${styles.arrowNext}`}
                onClick={() => setPage(current + 1)}
                disabled={current === pageCount - 1}
                aria-label="Next use cases"
              >
                <ChevronRight size={18} aria-hidden />
              </button>
            ) : null}
          </div>
          {pageCount > 1 ? (
            <nav className={styles.pager} aria-label="Use case pages">
              <div className={styles.dots}>
                {Array.from({ length: pageCount }, (_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setPage(index)}
                    aria-label={`Use cases page ${index + 1}`}
                    aria-current={index === current ? 'page' : undefined}
                    className={index === current ? styles.dotOn : styles.dot}
                  />
                ))}
              </div>
            </nav>
          ) : null}
        </div>
      </div>
    </section>
  )
}
