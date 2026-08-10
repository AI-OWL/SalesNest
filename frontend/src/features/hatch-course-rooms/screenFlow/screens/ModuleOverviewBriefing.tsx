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
} from 'lucide-react'
import { cn } from '@/lib/utils'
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
  rewardSubtitle?: string
  estimatedMinutes?: number | null
  moduleIndex?: number | null
  totalModules?: number | null
  progressPercent?: number
  onEnter: () => void
  onBack?: () => void
  backLabel?: string
  floorLabel?: string
}

const STEP_TAG_META: Record<
  string,
  { label: string; Icon: typeof BookOpen }
> = {
  read: { label: 'Read', Icon: BookOpen },
  learn: { label: 'Read', Icon: BookOpen },
  apply: { label: 'Practice', Icon: PencilLine },
  practice: { label: 'Practice', Icon: PencilLine },
  voice: { label: 'Assess', Icon: Headphones },
  quiz: { label: 'Practice', Icon: PencilLine },
  assess: { label: 'Assess', Icon: Headphones },
}

function stepMeta(tag: string) {
  const key = tag.trim().toLowerCase().split(/[\s+/]+/)[0] || 'read'
  return STEP_TAG_META[key] ?? { label: 'Read', Icon: BookOpen }
}

/** Soften ALL-CAPS CMS titles like "COMPANY" → "Company". */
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

/** One short lead sentence — pinpointer, scannable. */
function formatAboutLead(body: string): string | null {
  const trimmed = body.trim().replace(/\s+/g, ' ')
  if (!trimmed) return null
  const match = trimmed.match(/^(.{40,220}[.!?])(?:\s|$)/)
  const lead = (match?.[1] ?? trimmed).trim()
  if (lead.length <= 200) return lead
  return `${lead.slice(0, 197).trim()}…`
}

const ease = [0.22, 1, 0.36, 1] as const

/**
 * Module start screen — one job: orient → show the path → start.
 * No split hero, no mission/reward chrome, no empty left column.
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
  moduleIndex,
  totalModules,
  progressPercent = 0,
  onEnter,
  onBack,
  backLabel = 'Back to course',
  floorLabel = 'Module overview',
}: ModuleOverviewBriefingProps) {
  const displayTitle = humanizeTitle(
    [title, titleAccent].filter(Boolean).join(' ').trim() || 'Module',
  )
  const aboutLead = useMemo(() => formatAboutLead(aboutBody ?? ''), [aboutBody])
  const summary = (tagline?.trim() || aboutLead || '').trim()
  const objectives = learningObjectives.slice(0, 3)
  const pathSteps = steps.slice(0, 3)
  const pct = Math.min(100, Math.max(0, Math.round(progressPercent)))
  const moduleLabel =
    moduleIndex != null && totalModules != null && totalModules > 0
      ? `Module ${moduleIndex} of ${totalModules}`
      : moduleIndex != null
        ? `Module ${moduleIndex}`
        : null

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[color:var(--bg)]">
      {/* Top bar — same density as in-lesson chrome */}
      <header className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-3 border-b border-[color:var(--line2)] px-4 py-2.5 sm:px-6">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex max-w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            <span className="truncate">{backLabel}</span>
          </button>
        ) : (
          <span />
        )}
        <div
          className="flex items-center gap-2.5"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={moduleLabel ? `${moduleLabel}, ${pct}% through course` : `${pct}% complete`}
        >
          {moduleLabel ? (
            <span className="text-[12px] font-medium tabular-nums text-[color:var(--t3)]">
              {moduleLabel}
            </span>
          ) : null}
          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--s4)] sm:w-28">
            <motion.div
              className="h-full rounded-full bg-[color:var(--blue)]"
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.55, ease }}
            />
          </div>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto sn-v3-scrollbar">
        <div className="mx-auto flex w-full max-w-[560px] flex-col px-5 pb-8 pt-10 sm:px-6 sm:pt-12">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--blue)]">
              {/^mission briefing$/i.test(floorLabel.trim()) ? 'Module overview' : floorLabel}
            </p>

            <h1 className="mt-3 text-[30px] font-bold leading-[1.1] tracking-[-0.035em] text-[color:var(--t1)] sm:text-[36px]">
              {displayTitle}
            </h1>

            {summary ? (
              <div className="mt-3 text-[15px] leading-[1.55] text-[color:var(--t2)]">
                {renderStyledBlock(summary, {
                  className: 'text-[15px] leading-[1.55] text-[color:var(--t2)]',
                })}
              </div>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[color:var(--t3)]">
              {estimatedMinutes != null && estimatedMinutes > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[color:var(--t2)]">
                  <Clock className="size-3.5" aria-hidden />
                  About {estimatedMinutes} min
                </span>
              ) : null}
              {pathSteps.length > 0 ? (
                <>
                  <span aria-hidden className="text-[color:var(--line2)]">
                    ·
                  </span>
                  <span>{pathSteps.length} steps</span>
                </>
              ) : null}
            </div>
          </motion.div>

          {pathSteps.length > 0 ? (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.06, ease }}
              aria-labelledby="module-path-heading"
              className="mt-9"
            >
              <h2
                id="module-path-heading"
                className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
              >
                Your path
              </h2>

              <ol className="mt-3 overflow-hidden rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
                {pathSteps.map((step, i) => {
                  const meta = stepMeta(step.tag)
                  const Icon = meta.Icon
                  const isLast = i === pathSteps.length - 1
                  return (
                    <li
                      key={`${step.num}-${meta.label}`}
                      className={cn(
                        'flex items-start gap-3.5 px-4 py-3.5 sm:px-5',
                        !isLast && 'border-b border-[color:var(--line2)]',
                      )}
                    >
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[12px] font-bold tabular-nums text-[color:var(--t1)]">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-medium leading-snug text-[color:var(--t1)]">
                          {step.text}
                        </p>
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)]">
                          <Icon className="size-3.5" aria-hidden />
                          {meta.label}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </motion.section>
          ) : null}

          {objectives.length > 0 ? (
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.1, ease }}
              aria-labelledby="module-outcomes-heading"
              className="mt-8"
            >
              <h2
                id="module-outcomes-heading"
                className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]"
              >
                Outcomes
              </h2>
              <ul className="mt-3 space-y-2">
                {objectives.map((text, i) => (
                  <li
                    key={`${i}-${text.slice(0, 28)}`}
                    className="flex gap-2.5 text-[14px] leading-snug text-[color:var(--t2)]"
                  >
                    <span
                      aria-hidden
                      className="mt-[7px] size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]"
                    />
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </motion.section>
          ) : null}

          {/* Spacer so sticky CTA doesn't cover content */}
          <div className="h-24 shrink-0" aria-hidden />
        </div>
      </div>

      {/* Sticky primary action — always visible, pinpoints next action */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.12, ease }}
        className="shrink-0 border-t border-[color:var(--line2)] bg-[color:var(--bg)] px-4 py-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6"
      >
        <div className="mx-auto w-full max-w-[560px]">
          <button
            type="button"
            onClick={onEnter}
            className={cn(
              'inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg px-5',
              'text-[14px] font-bold text-white',
              'bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)]',
              'shadow-[0_4px_14px_rgba(79,140,255,0.28)]',
              'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50',
            )}
          >
            <Play className="size-4 fill-current" aria-hidden />
            Start module
          </button>
          <p className="mt-2 text-center text-[12px] text-[color:var(--t3)]">{rewardTitle}</p>
        </div>
      </motion.div>
    </div>
  )
}
