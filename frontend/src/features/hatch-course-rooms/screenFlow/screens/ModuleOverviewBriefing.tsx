'use client'

import { useMemo } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  ListOrdered,
  Lock,
  MessageSquare,
  PencilLine,
  Play,
  Target,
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
  /** 0–100 course/module progress for the slim header bar */
  progressPercent?: number
  onEnter: () => void
  onBack?: () => void
  backLabel?: string
  floorLabel?: string
}

const STEP_TAG_META: Record<string, { label: string; Icon: typeof BookOpen }> = {
  read: { label: 'read', Icon: BookOpen },
  learn: { label: 'read', Icon: BookOpen },
  apply: { label: 'apply', Icon: PencilLine },
  practice: { label: 'apply', Icon: PencilLine },
  voice: { label: 'voice', Icon: Headphones },
  quiz: { label: 'apply', Icon: PencilLine },
  assess: { label: 'voice', Icon: Headphones },
}

function stepMeta(tag: string) {
  const key = tag.trim().toLowerCase().split(/[\s+/]+/)[0] || 'read'
  return STEP_TAG_META[key] ?? { label: key || 'read', Icon: BookOpen }
}

/** Prefer 1–2 readable paragraphs; keep enough context without a wall of text. */
function formatAboutParagraphs(body: string): string[] {
  const trimmed = body.trim()
  if (!trimmed) return []
  const byBreak = trimmed
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  if (byBreak.length >= 2) {
    return byBreak.slice(0, 2).map((p) => (p.length > 320 ? `${p.slice(0, 317).trim()}…` : p))
  }
  const single = byBreak[0] ?? trimmed.replace(/\s+/g, ' ')
  if (single.length <= 360) return [single]
  const mid = Math.floor(single.length / 2)
  const breakAt = single.indexOf('. ', Math.min(mid, 200))
  if (breakAt > 100) {
    const a = single.slice(0, breakAt + 1).trim()
    let b = single.slice(breakAt + 2).trim()
    if (b.length > 280) b = `${b.slice(0, 277).trim()}…`
    return [a, b]
  }
  return [`${single.slice(0, 357).trim()}…`]
}

const OBJECTIVE_ICONS = [Target, MessageSquare, CheckCircle2, ListOrdered] as const

/**
 * Module overview — equal-height 40/60 columns, fewer boxes, clear hierarchy.
 */
export function ModuleOverviewBriefing({
  title,
  titleAccent,
  tagline,
  aboutBody,
  learningObjectives,
  steps,
  rewardTitle = 'Complete to unlock next module',
  rewardSubtitle = 'Finish all three steps to earn your reward and progress',
  estimatedMinutes,
  moduleIndex,
  totalModules,
  progressPercent = 0,
  onEnter,
  onBack,
  backLabel = 'Back to course',
  floorLabel = 'mission briefing',
}: ModuleOverviewBriefingProps) {
  const displayTitle = [title, titleAccent].filter(Boolean).join(' ').trim() || 'Module'
  const aboutParas = useMemo(() => formatAboutParagraphs(aboutBody ?? ''), [aboutBody])
  const objectives = learningObjectives.slice(0, 4)
  const pct = Math.min(100, Math.max(0, Math.round(progressPercent)))
  const moduleLabel =
    moduleIndex != null && totalModules != null && totalModules > 0
      ? `module ${moduleIndex} of ${totalModules}`
      : moduleIndex != null
        ? `module ${moduleIndex}`
        : null

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.34, 1.1, 0.64, 1] }}
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[color:var(--bg)]"
    >
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[color:var(--line2)] px-4 py-3 sm:px-6">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {backLabel}
          </button>
        ) : (
          <span />
        )}
        <div
          className="flex items-center gap-3"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={moduleLabel ? `${moduleLabel}, ${pct}% through course` : `${pct}% complete`}
        >
          <div className="h-1 w-[100px] overflow-hidden rounded-full bg-[color:var(--s4)] sm:w-[140px]">
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          {moduleLabel ? (
            <span className="text-[12px] font-medium tabular-nums text-[color:var(--t3)]">
              {moduleLabel}
            </span>
          ) : (
            <span className="text-[12px] font-semibold tabular-nums text-[color:var(--blue)]">
              {pct}%
            </span>
          )}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto sn-v3-scrollbar">
        <div className="mx-auto flex min-h-full w-full max-w-[1200px] flex-col px-4 py-5 sm:px-6 sm:py-6">
          {/* Equal-height 40/60 panels */}
          <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[2fr_3fr] lg:gap-5 lg:items-stretch">
            {/* LEFT panel */}
            <aside className="flex min-h-[28rem] flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] lg:min-h-0">
              <div className="flex flex-1 flex-col p-5 sm:p-6">
                <div className="mb-4 flex size-10 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_16%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_28%,transparent)]">
                  <BookOpen className="size-5" aria-hidden />
                </div>
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[color:var(--t3)]">
                  {floorLabel}
                </p>
                <h1 className="text-[26px] font-bold leading-[1.1] tracking-[-0.03em] text-[color:var(--t1)] sm:text-[30px]">
                  {displayTitle}
                </h1>
                {tagline ? (
                  <p className="mt-2 text-[14px] leading-snug text-[color:var(--t2)]">{tagline}</p>
                ) : null}

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] text-[color:var(--t3)]">
                  {estimatedMinutes != null && estimatedMinutes > 0 ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[color:var(--t2)]">
                      <Clock className="size-3.5" aria-hidden />
                      {estimatedMinutes} min
                    </span>
                  ) : null}
                  {moduleLabel ? (
                    <span className="font-medium capitalize tabular-nums">{moduleLabel}</span>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={onEnter}
                  className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-4 text-[14px] font-semibold text-black transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/50"
                >
                  <Play className="size-4 fill-current" aria-hidden />
                  Enter module
                </button>

                {steps.length > 0 ? (
                  <div className="mt-6 flex min-h-0 flex-1 flex-col">
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">
                      Your path
                    </p>
                    <ol className="flex flex-1 flex-col justify-start gap-0 divide-y divide-[color:var(--line2)] border-y border-[color:var(--line2)]">
                      {steps.map((step) => {
                        const meta = stepMeta(step.tag)
                        const Icon = meta.Icon
                        return (
                          <li key={step.num} className="flex items-center gap-3 py-3 first:pt-3 last:pb-3">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold tabular-nums text-[color:var(--t2)]">
                              {step.num}
                            </span>
                            <p className="min-w-0 flex-1 text-[13px] font-medium leading-snug text-[color:var(--t1)]">
                              {step.text}
                            </p>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5',
                                'text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]',
                                'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)]',
                              )}
                            >
                              <Icon className="size-3" aria-hidden />
                              {meta.label}
                            </span>
                          </li>
                        )
                      })}
                    </ol>
                  </div>
                ) : (
                  <div className="flex-1" aria-hidden />
                )}
              </div>

              <div
                className="mt-auto flex items-start gap-3 border-t border-[color:color-mix(in_oklab,#f59e0b_28%,var(--line2))] bg-[color:color-mix(in_oklab,#f59e0b_8%,transparent)] px-5 py-4 sm:px-6"
                role="status"
              >
                <Lock className="mt-0.5 size-4 shrink-0 text-[#f59e0b]" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#f59e0b]">{rewardTitle}</p>
                  <p className="mt-0.5 text-[12px] leading-snug text-[color:var(--t2)]">{rewardSubtitle}</p>
                </div>
              </div>
            </aside>

            {/* RIGHT panel — one surface, no nested boxes */}
            <main className="flex min-h-[28rem] flex-col rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 sm:p-6 lg:min-h-0">
              {objectives.length > 0 ? (
                <section aria-labelledby="module-learning-objectives" className="shrink-0">
                  <h2
                    id="module-learning-objectives"
                    className="text-[20px] font-bold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[22px]"
                  >
                    Learning objectives
                  </h2>
                  <p className="mt-1 text-[13px] text-[color:var(--t3)]">
                    What you should walk away able to do
                  </p>
                  <ul className="mt-5 space-y-0 divide-y divide-[color:var(--line2)] border-y border-[color:var(--line2)]">
                    {objectives.map((text, i) => {
                      const Icon = OBJECTIVE_ICONS[i % OBJECTIVE_ICONS.length]!
                      return (
                        <li key={`${i}-${text.slice(0, 24)}`} className="flex gap-3 py-3.5">
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg text-[color:var(--blue)]">
                            <Icon className="size-4" aria-hidden />
                          </span>
                          <p className="text-[14px] font-medium leading-snug text-[color:var(--t1)] sm:text-[15px]">
                            {text}
                          </p>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ) : null}

              <section
                aria-labelledby="module-about"
                className={cn('flex min-h-0 flex-1 flex-col', objectives.length > 0 && 'mt-8')}
              >
                <h2
                  id="module-about"
                  className="text-[20px] font-bold tracking-[-0.02em] text-[color:var(--t1)] sm:text-[22px]"
                >
                  About this module
                </h2>
                {aboutParas.length > 0 ? (
                  <div className="mt-4 space-y-3 text-[14px] leading-relaxed text-[color:var(--t2)] sm:text-[15px]">
                    {aboutParas.map((para, i) => (
                      <div key={i}>
                        {renderStyledBlock(para, {
                          className: 'text-[14px] leading-relaxed sm:text-[15px]',
                        })}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-[14px] leading-relaxed text-[color:var(--t3)]">
                    Work through the path on the left — read the ideas, practice them, then finish the
                    voice assessment to unlock the next module.
                  </p>
                )}
              </section>
            </main>
          </div>
        </div>
      </div>
    </motion.div>
  )
}
