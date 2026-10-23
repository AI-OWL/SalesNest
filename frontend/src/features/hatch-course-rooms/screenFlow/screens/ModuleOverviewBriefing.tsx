'use client'

import { motion } from 'framer-motion'
import {
  ArrowLeft,
  BookOpen,
  Clock,
  Headphones,
  PencilLine,
  Play,
  Video,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { ThemeToggleButton } from '@/components/theme/ThemeToggleButton'
import { useManagerWorkspaceLightThemeOnly } from '@/components/theme/AdminWorkspaceLightTheme'
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore'
import { CoachPillToggle } from '../tutorShell/coach/CoachPillToggle'

export type ModuleOverviewStep = {
  num: string
  text: string
  tag: string
}

export type ModuleOverviewBriefingProps = {
  title: string
  titleAccent?: string
  learningObjectives: string[]
  steps: ModuleOverviewStep[]
  rewardTitle?: string
  estimatedMinutes?: number | null
  videoMinutes?: number | null
  moduleIndex?: number | null
  totalModules?: number | null
  progressPercent?: number
  onEnter: () => void
  onBack?: () => void
  backLabel?: string
  floorLabel?: string
}

const STEP_TAG_META: Record<string, { label: string; Icon: typeof BookOpen }> = {
  read: { label: 'Read', Icon: BookOpen },
  learn: { label: 'Learn', Icon: BookOpen },
  apply: { label: 'Practice', Icon: PencilLine },
  practice: { label: 'Practice', Icon: PencilLine },
  voice: { label: 'Assess', Icon: Headphones },
  quiz: { label: 'Practice', Icon: PencilLine },
  assess: { label: 'Assess', Icon: Headphones },
}

function stepMeta(tag: string) {
  const key = tag.trim().toLowerCase().split(/[\s+/]+/)[0] || 'read'
  return STEP_TAG_META[key] ?? { label: 'Learn', Icon: BookOpen }
}

function humanizeTitle(raw: string): string {
  const t = raw.trim()
  if (!t) return 'Module'
  if (t === t.toUpperCase() && /[A-Z]/.test(t) && t.length <= 48) {
    return t
      .toLowerCase()
      .split(/\s+/)
      .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
      .join(' ')
  }
  return t
}

const ease = [0.22, 1, 0.36, 1] as const

const PANEL =
  'flex h-full min-h-0 flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-6 sm:px-7 sm:py-7'

/**
 * Pre-module briefing — title-first, then CTA, then the learning plan.
 */
export function ModuleOverviewBriefing({
  title,
  titleAccent,
  learningObjectives,
  steps,
  rewardTitle = 'Finish this module to unlock the next one',
  estimatedMinutes,
  videoMinutes,
  moduleIndex,
  totalModules,
  progressPercent = 0,
  onEnter,
  onBack,
  backLabel = 'Back to course',
}: ModuleOverviewBriefingProps) {
  const managerLightOnly = useManagerWorkspaceLightThemeOnly()
  const displayTitle = humanizeTitle((() => {
    const primary = title.trim()
    const accent = (titleAccent ?? '').trim()
    if (!accent) return primary || 'Module'
    if (!primary) return accent
    if (primary.toLowerCase().includes(accent.toLowerCase())) return primary
    return `${primary} ${accent}`.trim()
  })())

  const objectives = learningObjectives.slice(0, 3)
  const pathSteps = steps.slice(0, 3)
  const pct = Math.min(100, Math.max(0, Math.round(progressPercent)))
  const moduleLabel =
    moduleIndex != null && totalModules != null && totalModules > 0
      ? `Module ${moduleIndex} of ${totalModules}`
      : moduleIndex != null
        ? `Module ${moduleIndex}`
        : null

  const totalMin =
    estimatedMinutes != null && estimatedMinutes > 0 ? estimatedMinutes : null
  const videoMin = videoMinutes != null && videoMinutes > 0 ? videoMinutes : null

  const coachEnabled = useHatchLearnerPreferencesStore((s) => s.narrationEnabled)
  const setCoachEnabled = useHatchLearnerPreferencesStore((s) => s.setNarrationEnabled)

  const metaBits = [
    moduleLabel,
    totalMin != null ? `About ${totalMin} min` : null,
    videoMin != null ? `${videoMin} min video` : null,
  ].filter(Boolean) as string[]

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[color:var(--bg)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: [
            'radial-gradient(ellipse 70% 45% at 18% -8%, color-mix(in oklab, var(--blue) 16%, transparent), transparent 62%)',
            'radial-gradient(ellipse 55% 40% at 92% 8%, color-mix(in oklab, var(--blue) 8%, transparent), transparent 58%)',
          ].join(', '),
        }}
      />

      <div className="relative z-[1] min-h-0 flex-1 overflow-y-auto overscroll-contain sn-v3-scrollbar">
        <header className="flex items-center justify-between gap-4 px-6 py-4 sm:px-10 lg:px-14">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sn-base font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
            >
              <ArrowLeft className="size-4 shrink-0" aria-hidden />
              <span>{backLabel}</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="flex items-center gap-2.5"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${pct}% through course`}
            >
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s4)] sm:w-36">
                <motion.div
                  className="h-full rounded-full bg-[color:var(--blue)]"
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.5, ease }}
                />
              </div>
              <span className="text-sn-sm font-medium tabular-nums text-[color:var(--t2)]">
                {pct}%
              </span>
            </div>
            {!managerLightOnly ? (
              <ThemeToggleButton
                className="size-9 rounded-full text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                iconClassName="size-4"
              />
            ) : null}
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1080px] flex-col px-6 pb-14 pt-4 sm:px-10 sm:pb-20 sm:pt-6 lg:px-14">
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease }}
            aria-labelledby="module-about-heading"
            className="max-w-3xl"
          >
            <p className="text-sn-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
              Before you start
            </p>
            <h1
              id="module-about-heading"
              className="mt-3 text-sn-2xl font-bold leading-[1.1] tracking-[-0.04em] text-[color:var(--t1)] hyphens-none sm:text-[44px] lg:text-[52px]"
            >
              {displayTitle.replace(/[—–]/g, ' ').replace(/\s+/g, ' ').trim()}
            </h1>

            {metaBits.length > 0 ? (
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {moduleLabel ? (
                  <span className="inline-flex items-center rounded-full bg-[color:var(--bt)] px-3 py-1.5 text-sn-sm font-semibold text-[color:var(--blue)]">
                    {moduleLabel}
                  </span>
                ) : null}
                {totalMin != null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1.5 text-sn-sm font-medium text-[color:var(--t2)]">
                    <Clock className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    About {totalMin} min
                  </span>
                ) : null}
                {videoMin != null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1.5 text-sn-sm font-medium text-[color:var(--t2)]">
                    <Video className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                    {videoMin} min video
                  </span>
                ) : null}
              </div>
            ) : null}
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease }}
            aria-labelledby="module-plan-heading"
            className="mt-10 sm:mt-12"
          >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
              <div>
                <h2
                  id="module-plan-heading"
                  className="text-sn-lg font-semibold tracking-tight text-[color:var(--t1)] sm:text-sn-xl"
                >
                  Your plan for this module
                </h2>
                <p className="mt-1.5 text-sn-base text-[color:var(--t3)]">
                  What you&apos;ll take away, and how you&apos;ll get there.
                </p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 items-stretch gap-4 md:mt-7 md:grid-cols-2 md:gap-5">
              <motion.article
                className={PANEL}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.12, ease }}
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--bt)] text-[color:var(--blue)]">
                    <BookOpen className="size-4" aria-hidden />
                  </span>
                  <h3 className="text-sn-md font-semibold text-[color:var(--t1)] sm:text-sn-md">
                    What you&apos;ll learn
                  </h3>
                </div>
                {objectives.length > 0 ? (
                  <ul className="mt-5 flex flex-1 flex-col gap-4">
                    {objectives.map((text, i) => (
                      <li
                        key={`${i}-${text.slice(0, 24)}`}
                        className="flex gap-3 text-sn-base leading-[1.5] text-[color:var(--t1)] sm:text-sn-md"
                      >
                        <span
                          aria-hidden
                          className="mt-2 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]"
                        />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 text-sn-base leading-relaxed text-[color:var(--t2)] sm:text-sn-md">
                    The key ideas for this topic, ready to use on your next call.
                  </p>
                )}
              </motion.article>

              <motion.article
                className={PANEL}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.18, ease }}
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[color:var(--bt)] text-[color:var(--blue)]">
                    <PencilLine className="size-4" aria-hidden />
                  </span>
                  <h3 className="text-sn-md font-semibold text-[color:var(--t1)] sm:text-sn-md">
                    How you&apos;ll learn it
                  </h3>
                </div>
                {pathSteps.length > 0 ? (
                  <ol className="mt-5 flex flex-1 flex-col gap-4">
                    {pathSteps.map((step, i) => {
                      const meta = stepMeta(step.tag)
                      const Icon = meta.Icon
                      return (
                        <li key={`${step.num}-${i}`} className="flex gap-3">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sn-sm font-bold tabular-nums text-[color:var(--t1)]">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1 pt-0.5">
                            <p className="text-sn-base font-medium leading-[1.45] text-[color:var(--t1)] sm:text-sn-md">
                              {step.text}
                            </p>
                            <p className="mt-1 inline-flex items-center gap-1.5 text-sn-sm font-semibold text-[color:var(--blue)]">
                              <Icon className="size-3.5" aria-hidden />
                              {meta.label}
                            </p>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <ol className="mt-5 space-y-3 text-sn-base text-[color:var(--t2)] sm:text-sn-md">
                    <li>1. Read the lesson</li>
                    <li>2. Practice the skill</li>
                    <li>3. Complete the voice check</li>
                  </ol>
                )}
              </motion.article>
            </div>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.22, ease }}
            className="mt-10 sm:mt-12"
            aria-label="Start module"
          >
            <div className="flex flex-col items-center gap-4">
              <div className="flex w-full flex-col items-center justify-center gap-4 sm:flex-row sm:gap-5">
                <motion.button
                  type="button"
                  onClick={onEnter}
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.985 }}
                  className={cn(
                    'inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-2xl px-7',
                    'text-sn-md font-semibold text-white',
                    'bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)]',
                    'shadow-[0_10px_28px_color-mix(in_oklab,var(--blue)_28%,transparent)]',
                    'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
                  )}
                >
                  <Play className="size-4 fill-current" aria-hidden />
                  Start module
                </motion.button>

                <div className="w-full max-w-[280px]">
                  <div className="rounded-2xl bg-[color:var(--s2)] px-4 py-3">
                    <CoachPillToggle
                      label="Hatch Coach"
                      checked={coachEnabled}
                      onChange={setCoachEnabled}
                    />
                    <p className="mt-1.5 text-sn-xs leading-snug text-[color:var(--t3)]">
                      {coachEnabled
                        ? 'Voice guidance stays on for this course.'
                        : 'Read on your own. Coach stays off.'}
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-center text-sn-sm text-[color:var(--t3)]">
                {rewardTitle.replace(/[—–]/g, ' ').replace(/\s+/g, ' ').trim()}
              </p>
            </div>
          </motion.section>
        </div>
      </div>
    </div>
  )
}
