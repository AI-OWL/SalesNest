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
    relate: 'Same company. Same product. Four different “right” ways to sell — depending on who trained them that week.',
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
    relate: 'Discovery, objections, qualification — practiced in the one place you cannot afford to practice: with the buyer.',
  },
] as const

function PainVisual({ id }: { id: (typeof PAIN_POINTS)[number]['id'] }) {
  if (id === 'training') {
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.scripts}>
          {[
            { rot: -12, x: -78, y: -8, name: 'Alex’s version' },
            { rot: 4, x: -8, y: 10, name: 'Sam’s version' },
            { rot: 14, x: 62, y: -16, name: 'Jordan’s version' },
          ].map((card) => (
            <div
              key={card.name}
              className={styles.script}
              style={{ transform: `translate(calc(-50% + ${card.x}px), calc(-50% + ${card.y}px)) rotate(${card.rot}deg)` }}
            >
              <p className={styles.scriptName}>{card.name}</p>
              <div className={styles.scriptLine} style={{ width: '78%' }} />
              <div className={styles.scriptLine} style={{ width: '52%' }} />
              <div className={styles.scriptLine} style={{ width: '64%' }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (id === 'visibility') {
    return (
      <div className={styles.stage} aria-hidden>
        <span className={styles.qMark}>?</span>
        <div className={styles.forecast}>
          {[42, 68, 31, 54, 22].map((h, i) => (
            <div
              key={i}
              className={cn(styles.bar, i > 1 && styles.barFog)}
              style={{ height: `${h}%` }}
            />
          ))}
        </div>
      </div>
    )
  }

  if (id === 'coaching') {
    const nodes = [
      { x: -110, y: -48, on: true },
      { x: 108, y: -36, on: true },
      { x: -96, y: 52, on: false },
      { x: 4, y: 78, on: false },
      { x: 102, y: 48, on: false },
      { x: -4, y: -82, on: false },
    ]
    return (
      <div className={styles.stage} aria-hidden>
        <div className={styles.orbit}>
          <div className={styles.hub}>Mgr</div>
          {nodes.map((node) => (
            <span
              key={`${node.x}-${node.y}`}
              className={cn(styles.node, node.on ? styles.nodeOn : styles.nodeOff)}
              style={{ transform: `translate(${node.x}px, ${node.y}px)` }}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.stage} aria-hidden>
      <div className={styles.deal}>
        <p className={styles.live}>
          <span className={styles.liveDot} />
          Live opportunity
        </p>
        <p className={styles.dealTitle}>Skills still forming on the call</p>
        <div className={styles.meter}>
          <div className={styles.meterFill} />
        </div>
      </div>
    </div>
  )
}

export function PainPoints() {
  const [activeIndex, setActiveIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const active = PAIN_POINTS[activeIndex]
  const ActiveIcon = active.icon

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % PAIN_POINTS.length)
    }, 4200)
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
            Four frictions every sales leader already knows. Click through — this is the system
            problem, not a talent one.
          </p>
        </div>

        <div
          className="grid overflow-hidden rounded-3xl border border-[color:var(--line2)] bg-[color:var(--s2)] md:h-[440px] md:grid-cols-[minmax(280px,0.38fr)_minmax(0,1fr)]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <nav aria-label="Pain points" className="relative min-h-0 border-b border-[color:var(--line2)] md:border-b-0 md:border-r">
            <div className="sn-scrollbar-none flex gap-1 overflow-x-auto p-2 md:h-[440px] md:flex-col md:overflow-y-auto md:p-0 md:py-2">
              {PAIN_POINTS.map((item, index) => {
                const TabIcon = item.icon
                const selected = index === activeIndex
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    className={cn(
                      'flex min-w-[210px] items-center gap-3.5 px-4 py-3 text-left font-[family-name:var(--font-body)] transition-colors md:min-w-0 md:w-full md:px-5',
                      selected
                        ? 'rounded-xl bg-[#4f8ef7]/[0.10] text-[color:var(--text)] shadow-[inset_3px_0_0_#4f8ef7] md:rounded-none'
                        : 'rounded-xl text-[color:var(--text-60)] hover:bg-white/[0.03] hover:text-[color:var(--text)] md:rounded-none',
                    )}
                  >
                    <TabIcon
                      className={cn(
                        'h-[18px] w-[18px] shrink-0',
                        selected ? 'text-[#4f8ef7]' : 'text-[color:var(--text-40)]',
                      )}
                    />
                    <span className="text-[16px] font-medium leading-snug tracking-[-0.01em]">
                      {item.title}
                    </span>
                  </button>
                )
              })}
            </div>
          </nav>

          <div className="grid min-h-[400px] grid-rows-[auto_minmax(0,1fr)_auto] px-6 pb-6 pt-5 sm:px-8 md:h-[440px] md:min-h-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-[family-name:var(--font-display)] text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--text)]">
                  <ActiveIcon className="size-4 shrink-0 text-[#4f8ef7]" strokeWidth={1.75} />
                  {active.title}
                </p>
                <p className="mt-1 font-[family-name:var(--font-mono)] text-[12px] text-[color:var(--text-40)]">
                  {String(activeIndex + 1).padStart(2, '0')} / 04
                </p>
              </div>
              <div className="flex gap-1.5" aria-hidden>
                {PAIN_POINTS.map((item, index) => (
                  <span
                    key={item.id}
                    className={cn(
                      'h-1 w-6 rounded-full transition-colors',
                      index === activeIndex ? 'bg-[#4f8ef7]' : 'bg-[color:var(--line2)]',
                    )}
                  />
                ))}
              </div>
            </div>

            <div className="grid min-h-0 place-items-center overflow-hidden py-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  className="w-full"
                >
                  <PainVisual id={active.id} />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="mx-auto max-w-md text-center font-[family-name:var(--font-body)]">
              <p className="text-[15px] font-medium leading-relaxed tracking-[-0.01em] text-[color:var(--text)]">
                {active.body}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--text-60)]">{active.relate}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
