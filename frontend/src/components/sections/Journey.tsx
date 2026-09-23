'use client'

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
    label: 'Hatch roleplay',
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
    label: 'Company DNA',
    title: 'Keep training specific to your product and buyers',
    problem: 'Generic enablement content does not match your ICP, objections, or proof.',
    how: ['Ingest URLs and documents', 'Connect CRM context', 'Generate a reusable report card'],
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
    body: 'Add your playbooks, products, processes, buyer profiles, and real sales conversations.',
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

/** Duplicated for seamless CSS loop (translateX -50%). */
const marqueeUseCases = [...useCases, ...useCases]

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
          <motion.p
            variants={fadeUp}
            className="font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.32em] text-[#4f8ef7]"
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

        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className={styles.marqueeViewport}
          aria-label="SalesNest use cases"
        >
          <div className={styles.marqueeTrack}>
            {marqueeUseCases.map(({ icon: Icon, label, title, problem, how, outcome }, index) => (
              <article key={`${label}-${index}`} className={styles.card}>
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
        </motion.div>
      </div>
    </section>
  )
}
