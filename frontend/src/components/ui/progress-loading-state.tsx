'use client'

import { useEffect, useState } from 'react'
import { Layers, Users, type LucideIcon } from 'lucide-react'
import { CourseBuildChecklist } from '@/components/ui/course-build-checklist'
import type { CourseBuildChecklistStep } from '@/lib/library/courseBuildChecklist'
import { cn } from '@/lib/utils'

/** Smooth 0–cap% progress for indeterminate waits (auth boot, Suspense, etc.). */
export function useSimulatedProgress(active: boolean, cap = 92) {
  const [pct, setPct] = useState(12)

  useEffect(() => {
    if (!active) return
    setPct(12)
    const id = window.setInterval(() => {
      setPct((p) => {
        if (p >= cap) return p
        const delta = p < 35 ? 5 : p < 65 ? 3 : 1
        return Math.min(cap, p + delta + Math.floor(Math.random() * 2))
      })
    }, 380)
    return () => window.clearInterval(id)
  }, [active, cap])

  return pct
}

export type ProgressLoadingStateProps = {
  title: string
  label: string
  pct: number
  className?: string
  /** Icon shown in the progress ring center. */
  centerIcon?: LucideIcon
  /** Optional step-by-step checklist shown below the progress bar. */
  checklistSteps?: CourseBuildChecklistStep[]
  activeChecklistIndex?: number
  /** Human ETA line, e.g. "About 45 seconds remaining". */
  etaLabel?: string | null
}

/** Honest ETA when backend progress is on the lesson-writing step (often several minutes). */
export function formatEtaFromJobProgress(pct: number, totalEstimateSec: number): string {
  if (pct >= 99) return 'Finishing up…'
  if (pct >= 60) {
    const remaining = Math.max(60, Math.round(((100 - pct) / 40) * 120))
    return formatEtaSeconds(remaining)
  }
  const elapsedBias = Math.round((pct / 100) * totalEstimateSec * 0.4)
  return formatEtaSeconds(Math.max(45, totalEstimateSec - elapsedBias))
}

/** Format remaining seconds for progress UIs. */
export function formatEtaSeconds(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds))
  if (s <= 5) return 'A few seconds left'
  if (s < 60) return `About ${s} seconds remaining`
  const m = Math.floor(s / 60)
  const r = s % 60
  if (r < 10) return `About ${m} min remaining`
  return `About ${m} min ${r} sec remaining`
}

/** Countdown ETA while `active`; starts at `estimateSec` and floors at 5. */
export function useEtaCountdown(active: boolean, estimateSec: number) {
  const [remaining, setRemaining] = useState(estimateSec)

  useEffect(() => {
    if (!active) return
    setRemaining(estimateSec)
    const id = window.setInterval(() => {
      setRemaining((r) => Math.max(5, r - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [active, estimateSec])

  return active ? remaining : 0
}

export function ProgressLoadingState({
  title,
  label,
  pct,
  className,
  centerIcon: CenterIcon = Layers,
  checklistSteps,
  activeChecklistIndex = 0,
  etaLabel,
}: ProgressLoadingStateProps) {
  const value = Math.max(0, Math.min(100, Math.round(pct)))
  const ring = 2 * Math.PI * 40

  return (
    <div
      className={cn('flex flex-col items-center justify-center gap-8 px-6 py-24', className)}
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={`${title} ${value}%`}
    >
      <div className="relative flex size-24 items-center justify-center">
        <svg className="absolute inset-0 -rotate-90" viewBox="0 0 96 96" aria-hidden>
          <circle cx="48" cy="48" r="40" fill="none" stroke="var(--line2)" strokeWidth="6" />
          <circle
            cx="48"
            cy="48"
            r="40"
            fill="none"
            stroke="var(--blue)"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={`${ring}`}
            strokeDashoffset={`${ring * (1 - value / 100)}`}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <CenterIcon className="size-9 text-[color:var(--blue)]" strokeWidth={1.5} aria-hidden />
      </div>
      <div className="text-center">
        <p className="text-sn-lg font-semibold tracking-tight text-[color:var(--t1)]">{title}</p>
        <p className="mt-1.5 text-sn-base text-[color:var(--t2)]">{label}</p>
        {etaLabel ? (
          <p className="mt-2 text-sn-sm tabular-nums text-[color:var(--t3)]">{etaLabel}</p>
        ) : null}
      </div>
      <div className="h-1.5 w-80 max-w-full overflow-hidden rounded-full bg-[color:var(--line2)]">
        <div
          className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-700 ease-out"
          style={{ width: `${value}%` }}
        />
      </div>
      <p className="text-sn-sm tabular-nums text-[color:var(--t3)]">{value}%</p>
      {checklistSteps && checklistSteps.length > 0 ? (
        <CourseBuildChecklist steps={checklistSteps} activeStepIndex={activeChecklistIndex} />
      ) : null}
    </div>
  )
}

/** Full-page loader for `/onboarding/team` (Suspense + initial boot). */
export function TeamOnboardingLoadingScreen() {
  const pct = useSimulatedProgress(true)
  const label =
    pct < 35 ? 'Verifying your session' : pct < 65 ? 'Loading saved progress' : 'Preparing team workspace'

  return (
    <ProgressLoadingState
      title="Loading team setup…"
      label={label}
      pct={pct}
      centerIcon={Users}
      className="min-h-[100dvh] bg-[color:var(--bg)]"
    />
  )
}
