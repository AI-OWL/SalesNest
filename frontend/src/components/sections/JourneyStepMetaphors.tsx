'use client'

import { motion, useReducedMotion } from 'framer-motion'
import { Check } from 'lucide-react'

const EASE = [0.22, 1, 0.36, 1] as const
const SPRING = { type: 'spring' as const, stiffness: 420, damping: 30, mass: 0.85 }
/** Set by Journey on the detail panel — falls back to brand blue. */
const ACCENT = 'var(--journey-accent, var(--blue))'
const ACCENT_SOFT = 'color-mix(in oklab, var(--journey-accent, var(--blue)) 12%, var(--s1))'
const ACCENT_MID = 'color-mix(in oklab, var(--journey-accent, var(--blue)) 50%, var(--s3))'

export type JourneyMetaphorId =
  | 'capture'
  | 'train'
  | 'practice'
  | 'readiness'
  | 'coach'
  | 'prove'

function CaptureMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const docs = [
    { x: -48, y: -8, delay: 0 },
    { x: 0, y: -18, delay: 0.06 },
    { x: 48, y: -8, delay: 0.12 },
  ]
  return (
    <div className="relative mx-auto flex h-[7.5rem] w-full max-w-[16rem] items-end justify-center">
      {docs.map((d, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute bottom-10 h-14 w-11 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-sm"
          initial={reduceMotion ? false : { opacity: 0, x: d.x * 1.4, y: d.y - 20, scale: 0.9 }}
          animate={{ opacity: 1, x: d.x, y: d.y, scale: 1 }}
          transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: d.delay }}
        >
          <span className="mt-3 block px-2">
            <span className="mb-1.5 block h-1 w-6 rounded-full bg-[color:var(--s4)]" />
            <span className="mb-1 block h-1 w-full rounded-full bg-[color:var(--s3)]" />
            <span className="block h-1 w-[70%] rounded-full bg-[color:var(--s3)]" />
          </span>
        </motion.span>
      ))}
      <motion.span
        aria-hidden
        className="absolute bottom-1 flex size-10 items-center justify-center rounded-full text-white shadow-[0_10px_24px_-10px_rgba(15,23,42,0.25)]"
        style={{ background: ACCENT }}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.28 }}
      >
        <Check className="size-4" strokeWidth={2.5} />
      </motion.span>
    </div>
  )
}

function TrainMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const rows = [100, 72, 48]
  return (
    <div className="mx-auto flex w-full max-w-[14rem] flex-col gap-2.5">
      {rows.map((pct, i) => (
        <motion.div
          key={i}
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: i * 0.07 }}
          className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-sm"
        >
          <div className="mb-2 h-1.5 w-16 rounded-full bg-[color:var(--s3)]" />
          <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--s3)]">
            <motion.div
              className="h-full rounded-full"
              style={{ background: ACCENT }}
              initial={reduceMotion ? { width: `${pct}%` } : { width: '0%' }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: reduceMotion ? 0 : 0.7, ease: EASE, delay: 0.12 + i * 0.08 }}
            />
          </div>
        </motion.div>
      ))}
    </div>
  )
}

function PracticeMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const bars = [34, 58, 42, 72, 48, 66, 40, 70, 52, 62]
  return (
    <div
      className="mx-auto flex h-[5.5rem] w-full max-w-[14rem] items-end justify-center gap-1.5 rounded-[14px] px-4 py-3"
      style={{ background: ACCENT_SOFT }}
    >
      {bars.map((h, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="w-2 rounded-full"
          style={{ background: ACCENT, height: `${h}%` }}
          initial={reduceMotion ? { height: `${h}%` } : { height: '14%' }}
          animate={
            reduceMotion
              ? { height: `${h}%` }
              : { height: [`${h * 0.55}%`, `${h}%`, `${h * 0.72}%`] }
          }
          transition={
            reduceMotion
              ? { duration: 0 }
              : { duration: 1.5, repeat: Infinity, ease: 'easeInOut', delay: i * 0.05 }
          }
        />
      ))}
    </div>
  )
}

function ReadinessMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const score = 86
  const r = 36
  const c = 2 * Math.PI * r
  const offset = c * (1 - score / 100)
  return (
    <div className="relative mx-auto flex size-[6.5rem] items-center justify-center">
      <svg width="104" height="104" viewBox="0 0 104 104" className="-rotate-90" aria-hidden>
        <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke="color-mix(in oklab, var(--journey-accent, var(--blue)) 14%, var(--s3))"
          strokeWidth="8"
        />
        <motion.circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke={ACCENT}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={reduceMotion ? { strokeDashoffset: offset } : { strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: reduceMotion ? 0 : 0.9, ease: EASE }}
        />
      </svg>
      <motion.span
        className="absolute font-[family-name:var(--font-display)] text-[1.35rem] font-bold tabular-nums text-[color:var(--t1)]"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.15 }}
      >
        {score}
      </motion.span>
    </div>
  )
}

function CoachMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const nodes = [
    { x: 50, y: 18 },
    { x: 18, y: 58 },
    { x: 50, y: 72 },
    { x: 82, y: 58 },
  ]
  return (
    <div className="relative mx-auto h-[6.5rem] w-[11rem]">
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 90" aria-hidden>
        {nodes.slice(1).map((n, i) => (
          <motion.line
            key={i}
            x1={nodes[0]!.x}
            y1={nodes[0]!.y}
            x2={n.x}
            y2={n.y}
            stroke="color-mix(in oklab, var(--journey-accent, var(--blue)) 45%, var(--line2))"
            strokeWidth="1.5"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduceMotion ? 0 : 0.45, ease: EASE, delay: 0.1 + i * 0.06 }}
          />
        ))}
      </svg>
      {nodes.map((n, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--s1)]"
          style={{
            left: `${n.x}%`,
            top: `${n.y}%`,
            background: i === 0 ? ACCENT : 'color-mix(in oklab, var(--journey-accent, var(--blue)) 55%, white)',
          }}
          initial={reduceMotion ? false : { opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: i * 0.06 }}
        />
      ))}
    </div>
  )
}

function ProveMetaphor({ reduceMotion }: { reduceMotion: boolean }) {
  const bars = [36, 48, 44, 58, 66, 78]
  return (
    <div className="relative mx-auto flex h-[5.75rem] w-full max-w-[14rem] items-end gap-2 rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 shadow-sm">
      {bars.map((h, i) => (
        <motion.div
          key={i}
          aria-hidden
          className="flex-1 rounded-t-md"
          style={{ background: ACCENT_MID }}
          initial={reduceMotion ? { height: `${h}%` } : { height: '10%' }}
          animate={{ height: `${h}%` }}
          transition={{ duration: reduceMotion ? 0 : 0.55, ease: EASE, delay: reduceMotion ? 0 : i * 0.05 }}
        />
      ))}
      <motion.span
        aria-hidden
        className="absolute right-3 top-2.5 flex size-6 items-center justify-center rounded-full bg-[color-mix(in_oklab,var(--g)_18%,var(--s1))] text-[color:var(--g)]"
        initial={reduceMotion ? false : { opacity: 0, scale: 0.7 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={reduceMotion ? { duration: 0 } : { ...SPRING, delay: 0.35 }}
      >
        <Check className="size-3.5" strokeWidth={2.5} />
      </motion.span>
    </div>
  )
}

export function JourneyStepMetaphor({ id }: { id: JourneyMetaphorId }) {
  const reduceMotion = useReducedMotion() ?? false

  switch (id) {
    case 'capture':
      return <CaptureMetaphor reduceMotion={reduceMotion} />
    case 'train':
      return <TrainMetaphor reduceMotion={reduceMotion} />
    case 'practice':
      return <PracticeMetaphor reduceMotion={reduceMotion} />
    case 'readiness':
      return <ReadinessMetaphor reduceMotion={reduceMotion} />
    case 'coach':
      return <CoachMetaphor reduceMotion={reduceMotion} />
    case 'prove':
      return <ProveMetaphor reduceMotion={reduceMotion} />
    default:
      return null
  }
}
