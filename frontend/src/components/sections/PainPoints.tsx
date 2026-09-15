'use client'

import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { EyeOff, GraduationCap, PhoneOff, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import styles from './PainPoints.module.css'

const PAIN_POINTS = [
  {
    id: 'training',
    icon: GraduationCap,
    title: 'Inconsistent Training',
    body: 'Every rep may receive a different version of what great performance looks like.',
    relate:
      'Same company. Same product. Four different “right” ways to sell — depending on who trained them that week.',
  },
  {
    id: 'visibility',
    icon: EyeOff,
    title: 'Limited Visibility',
    body: 'Skill gaps can be difficult to identify before they affect performance.',
    relate: 'You usually learn about the gap in the forecast — after the call that would have told you is already gone.',
  },
  {
    id: 'coaching',
    icon: Users,
    title: 'Limited Coaching Capacity',
    body: 'Managers need a scalable way to give every rep consistent practice and targeted development.',
    relate: 'You cannot sit on every call. Calendars fill. Coaching becomes a privilege, not a system.',
  },
  {
    id: 'revenue',
    icon: PhoneOff,
    title: 'Live-Revenue Risk',
    body: 'Reps often develop critical skills while real opportunities are already on the line.',
    relate:
      'Discovery, objections, qualification — practiced in the one place you cannot afford to practice: with the buyer.',
  },
] as const

function PainVisual({ id }: { id: (typeof PAIN_POINTS)[number]['id'] }) {
  if (id === 'training') {
    const cards = [
      { rot: -10, x: -92, y: -4, name: 'Alex', tag: 'Always discount' },
      { rot: 1, x: 0, y: 10, name: 'The standard?', tag: 'Discovery first', front: true },
      { rot: 12, x: 92, y: -8, name: 'Jordan', tag: 'Jump to demo' },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.scripts}>
          {cards.map((card) => (
            <div
              key={card.name}
              className={cn(styles.script, card.front && styles.scriptFront)}
              style={{
                transform: `translate(calc(-50% + ${card.x}px), calc(-50% + ${card.y}px)) rotate(${card.rot}deg)`,
              }}
            >
              <p className={styles.scriptName}>{card.name}</p>
              <p className={styles.scriptTag}>{card.tag}</p>
              <div className={styles.scriptLine} style={{ width: '78%' }} />
              <div className={styles.scriptLine} style={{ width: '54%' }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (id === 'visibility') {
    const bars = [
      { h: 48, label: 'Disc.', fog: false },
      { h: 74, label: 'Qual.', fog: false },
      { h: 36, label: 'Obj.', fog: true },
      { h: 60, label: 'Close', fog: true },
      { h: 26, label: 'Next', fog: true },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.forecastCard}>
          <div className={styles.forecastHead}>
            <p className={styles.forecastTitle}>Team skill view</p>
            <span className={styles.chip}>Blind spots</span>
          </div>
          <div className={styles.forecast}>
            {bars.map((bar) => (
              <div key={bar.label} className={styles.barWrap}>
                <div className={cn(styles.bar, bar.fog && styles.barFog)} style={{ height: `${bar.h}%` }} />
                <span className={styles.barLabel}>{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }

  if (id === 'coaching') {
    const nodes = [
      { x: -112, y: -40, on: true, label: 'A1' },
      { x: 108, y: -28, on: true, label: 'A2' },
      { x: -94, y: 52, on: false, label: 'B1' },
      { x: 10, y: 76, on: false, label: 'B2' },
      { x: 100, y: 48, on: false, label: 'B3' },
      { x: -8, y: -80, on: false, label: 'C1' },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.orbit}>
          {nodes.map((node) => {
            const len = Math.hypot(node.x, node.y)
            const deg = (Math.atan2(node.y, node.x) * 180) / Math.PI
            return (
              <span
                key={`spoke-${node.label}`}
                className={cn(styles.spoke, !node.on && styles.spokeOff)}
                style={{ width: len, transform: `rotate(${deg}deg)` }}
              />
            )
          })}
          <div className={styles.hub}>You</div>
          {nodes.map((node) => (
            <span
              key={node.label}
              className={cn(styles.node, node.on ? styles.nodeOn : styles.nodeOff)}
              style={{ transform: `translate(${node.x}px, ${node.y}px)` }}
            >
              {node.label}
            </span>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.stage} aria-hidden>
      <div className={styles.deal}>
        <div>
          <div className={styles.dealTop}>
            <p className={styles.live}>
              <span className={styles.liveDot} />
              Live opportunity
            </p>
            <p className={styles.dealValue}>$48k</p>
          </div>
          <p className={styles.dealTitle}>Skills still forming on the call</p>
          <p className={styles.dealMeta}>Discovery · first real objection</p>
        </div>
        <div>
          <div className={styles.meterLabel}>
            <span>Readiness</span>
            <span>At risk</span>
          </div>
          <div className={styles.meter}>
            <div className={styles.meterFill} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function PainPoints() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const active = PAIN_POINTS[activeIndex]

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PAIN_POINTS.length)
    }, 4800)
    return () => window.clearInterval(id)
  }, [paused])

  return (
    <section
      id="pain-points"
      className="relative overflow-x-clip px-[clamp(24px,5vw,48px)] py-[clamp(3.5rem,8vh,5.5rem)]"
    >
      <div className="relative z-[1] mx-auto w-full max-w-6xl">
        <div className="mb-8 max-w-xl">
          <p className="font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
            Sound familiar?
          </p>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-[clamp(28px,4vw,44px)] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--text)]">
            Great selling exists on your team.{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">It just does not repeat.</em>
          </h2>
          <p className="mt-3 font-[family-name:var(--font-body)] text-[15px] leading-relaxed text-[color:var(--text-40)]">
            Four frictions every sales leader already knows. Click through — this is the system problem, not a talent
            one.
          </p>
        </div>

        <div
          className={styles.panel}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <nav aria-label="Pain points" className={styles.rail}>
            {PAIN_POINTS.map((item, index) => {
              const TabIcon = item.icon
              const selected = index === activeIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className={cn(styles.tab, selected && styles.tabActive)}
                >
                  <span className={styles.tabIcon}>
                    <TabIcon className="size-[16px]" strokeWidth={1.75} />
                  </span>
                  <span className={styles.tabCopy}>
                    <span className={styles.tabIndex}>{String(index + 1).padStart(2, '0')}</span>
                    <span className={styles.tabTitle}>{item.title}</span>
                  </span>
                </button>
              )
            })}
          </nav>

          <div className={styles.stageWrap}>
            <div className={styles.glow} aria-hidden />
            <div className={styles.visualSlot}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full"
                >
                  <PainVisual id={active.id} />
                </motion.div>
              </AnimatePresence>
            </div>
            <div className={styles.caption}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${active.id}-copy`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.24 }}
                >
                  <p className={styles.captionBody}>{active.body}</p>
                  <p className={styles.captionRelate}>{active.relate}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
