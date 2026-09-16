'use client'

import { useMemo } from 'react'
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
import { useHatchLearnerPreferencesStore } from '@/store/hatchLearnerPreferencesStore'
import { CoachPillToggle } from '../tutorShell/coach/CoachPillToggle'
import { renderStyledBlock } from '../renderInlineMarkup'

export type ModuleOverviewStep = {
  num: string
  text: string
  tag: string
}

export type ModuleOverviewBriefingProps = {
  title: string
  titleAccent?: string
  tagline?: string
  aboutBody?: string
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

function formatAboutBody(body: string): string | null {
  const trimmed = body.trim().replace(/\s+/g, ' ')
  if (!trimmed) return null
  if (trimmed.length <= 260) return trimmed
  const cut = trimmed.slice(0, 257)
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '))
  if (lastStop > 90) return cut.slice(0, lastStop + 1).trim()
  return `${cut.trim()}…`
}

const ease = [0.22, 1, 0.36, 1] as const

const PANEL =
  'flex h-full min-h-[280px] flex-col rounded-2xl bg-[color:var(--s2)] px-6 py-6 sm:min-h-[320px] sm:px-8 sm:py-7'

/**
 * Pre-module briefing — full-page scroll; Start sits beside time/video under the description.
 */
export function ModuleOverviewBriefing({
  title,
  titleAccent,
  tagline,
  aboutBody,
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
  const displayTitle = humanizeTitle(
    [title, titleAccent].filter(Boolean).join(' ').trim() || 'Module',
  )
  const overview = useMemo(() => {
    const fromBody = formatAboutBody(aboutBody ?? '')
    if (fromBody) return fromBody
    return tagline?.trim() || null
  }, [aboutBody, tagline])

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

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-[color:var(--bg)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 50% -5%, color-mix(in oklab, var(--blue) 14%, transparent), transparent 70%)',
        }}
      />

      {/* Single scroll surface — header scrolls with content */}
      <div className="relative z-[1] min-h-0 flex-1 overflow-y-auto overscroll-contain sn-v3-scrollbar">
        <header className="flex items-center justify-between gap-4 px-6 py-4 sm:px-10 lg:px-12">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-[14px] font-medium text-[color:var(--t3)] transition-colors hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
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
              <span className="text-[13px] font-medium tabular-nums text-[color:var(--t2)]">
                {pct}%
              </span>
            </div>
            <ThemeToggleButton
              className="size-9 rounded-full text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              iconClassName="size-4"
            />
          </div>
        </header>

        <div className="mx-auto flex w-full max-w-[1180px] flex-col px-6 pb-12 pt-1 sm:px-10 sm:pb-16 lg:px-12">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease }}
            aria-labelledby="module-about-heading"
          >
            <p className="text-[14px] font-medium text-[color:var(--t3)]">Before you start</p>
            <h1
              id="module-about-heading"
              className="mt-2 max-w-3xl text-[36px] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--t1)] sm:text-[44px] lg:text-[48px]"
            >
              {displayTitle}
            </h1>

            {overview ? (
              <div className="mt-4 max-w-3xl text-[17px] leading-[1.65] text-[color:var(--t2)] sm:text-[18px]">
                {renderStyledBlock(overview, {
                  className: 'text-[17px] leading-[1.65] text-[color:var(--t2)] sm:text-[18px]',
                })}
              </div>
            ) : (
              <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-[color:var(--t2)] sm:text-[18px]">
                Read a short lesson, practice what you learned, then finish with a quick voice
                check.
              </p>
            )}

            {/* Time / video on the left — Start module on the right */}
            <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
              <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 text-[15px] text-[color:var(--t2)] sm:text-[16px]">
                {moduleLabel ? <span>{moduleLabel}</span> : null}
                {totalMin != null ? (
                  <span className="inline-flex items-center gap-2">
                    <Clock className="size-4 text-[color:var(--blue)]" aria-hidden />
                    About {totalMin} min
                  </span>
                ) : null}
                {videoMin != null ? (
                  <span className="inline-flex items-center gap-2">
                    <Video className="size-4 text-[color:var(--blue)]" aria-hidden />
                    {videoMin} min of video
                  </span>
                ) : null}
              </div>

              <div className="flex shrink-0 flex-col items-stretch gap-3 sm:items-end">
                <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 sm:min-w-[200px]">
                  <CoachPillToggle
                    label="Hatch Coach"
                    checked={coachEnabled}
                    onChange={setCoachEnabled}
                  />
                  <p className="mt-1.5 text-[12px] leading-snug text-[color:var(--t3)]">
                    {coachEnabled
                      ? 'Voice and the coach mascot stay on for this course.'
                      : 'Read on your own — coach voice and mascot stay off.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onEnter}
                  className={cn(
                    'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-6',
                    'text-[15px] font-semibold text-white sm:min-w-[200px]',
                    'bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)]',
                    'transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
                  )}
                >
                  <Play className="size-4 fill-current" aria-hidden />
                  Start module
                </button>
                <p className="text-center text-[13px] text-[color:var(--t3)] sm:text-right">
                  {rewardTitle}
                </p>
              </div>
            </div>
          </motion.section>

          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05, ease }}
            aria-labelledby="module-plan-heading"
            className="mt-10 sm:mt-12"
          >
            <h2
              id="module-plan-heading"
              className="text-[18px] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[20px]"
            >
              Your plan for this module
            </h2>
            <p className="mt-1.5 text-[15px] text-[color:var(--t3)] sm:text-[16px]">
              Two parts: what you&apos;ll take away, and how you&apos;ll get there.
            </p>

            <div className="mt-6 grid grid-cols-1 items-stretch gap-5 md:mt-7 md:grid-cols-2 md:gap-6 lg:gap-8">
              <article className={PANEL}>
                <h3 className="shrink-0 text-[16px] font-semibold text-[color:var(--blue)] sm:text-[17px]">
                  1. What you&apos;ll learn
                </h3>
                {objectives.length > 0 ? (
                  <ul className="mt-5 flex flex-1 flex-col justify-start gap-5">
                    {objectives.map((text, i) => (
                      <li
                        key={`${i}-${text.slice(0, 24)}`}
                        className="flex gap-3.5 text-[16px] leading-[1.45] text-[color:var(--t1)] sm:text-[17px]"
                      >
                        <span
                          aria-hidden
                          className="mt-2.5 size-2 shrink-0 rounded-full bg-[color:var(--blue)]"
                        />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-5 text-[16px] leading-relaxed text-[color:var(--t2)] sm:text-[17px]">
                    The key ideas for this topic, ready to use on your next call.
                  </p>
                )}
              </article>

              <article className={PANEL}>
                <h3 className="shrink-0 text-[16px] font-semibold text-[color:var(--blue)] sm:text-[17px]">
                  2. How you&apos;ll learn it
                </h3>
                {pathSteps.length > 0 ? (
                  <ol className="mt-5 flex flex-1 flex-col justify-start gap-5">
                    {pathSteps.map((step, i) => {
                      const meta = stepMeta(step.tag)
                      const Icon = meta.Icon
                      return (
                        <li key={`${step.num}-${i}`} className="flex gap-3.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[14px] font-bold tabular-nums text-[color:var(--t1)]">
                            {i + 1}
                          </span>
                          <div className="min-w-0 flex-1 pt-1">
                            <p className="text-[16px] font-medium leading-[1.45] text-[color:var(--t1)] sm:text-[17px]">
                              {step.text}
                            </p>
                            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[14px] font-semibold text-[color:var(--blue)]">
                              <Icon className="size-4" aria-hidden />
                              {meta.label}
                            </p>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                ) : (
                  <ol className="mt-5 space-y-4 text-[16px] text-[color:var(--t2)] sm:text-[17px]">
                    <li>1. Read the lesson</li>
                    <li>2. Practice the skill</li>
                    <li>3. Complete the voice check</li>
                  </ol>
                )}
              </article>
            </div>
          </motion.section>
        </div>
      </div>
    </div>
  )
}
