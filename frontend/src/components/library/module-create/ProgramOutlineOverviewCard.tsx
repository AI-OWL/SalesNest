'use client'

import { ChevronRight, GraduationCap, Layers3 } from 'lucide-react'
import { useMemo } from 'react'
import { parseGenerationBriefToOutline, parseLessonDisplay, splitBriefTrailer } from '@/components/library/module-create/ParsedProgramOutline'
import { cn } from '@/lib/utils'

type Props = {
  brief: string
  className?: string
}

/** Read-only, minimal hierarchy for the review step before opening the editor modal. */
export function ProgramOutlineOverviewCard({ brief, className }: Props) {
  const model = useMemo(() => {
    const { head } = splitBriefTrailer(brief)
    return parseGenerationBriefToOutline(head || brief)
  }, [brief])

  const hasAny = Boolean(
    model.programTitle || model.audience || model.modules.length || model.outcome,
  )

  if (!hasAny) {
    return (
      <div
        className={cn(
          'rounded-2xl bg-[color:var(--s2)]/35 px-5 py-8 text-center text-[13px] text-[color:var(--t3)]',
          className,
        )}
      >
        No outline yet , finish the coach steps above first.
      </div>
    )
  }

  return (
    <div className={cn('overflow-hidden rounded-2xl bg-[color:var(--s2)]/35 px-5 py-5 sm:px-6 sm:py-6', className)}>
      <div className="pb-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Overview</p>
        <p className="mt-1 text-[18px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
          {model.programTitle?.trim() || 'Program title'}
        </p>
        {model.audience ? (
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            <span className="text-[color:var(--t3)]">Audience</span> · {model.audience}
          </p>
        ) : null}
      </div>

      <div className="space-y-4">
        {model.modules.map((m, mi) => (
          <div key={`${m.index}-${mi}`} className="rounded-xl bg-[color:var(--s3)]/25 px-3 py-3.5 sm:px-4 sm:py-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)]/80 text-[color:var(--a)]">
                <Layers3 className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                  Module {mi + 1}
                  {m.minutes ? <span className="font-normal normal-case text-[color:var(--t3)]"> · {m.minutes}</span> : null}
                </p>
                <p className="mt-0.5 text-[15px] font-semibold text-[color:var(--t1)]">{m.title || 'Untitled module'}</p>
                <ul className="mt-3 space-y-2">
                  {(m.lessons.length ? m.lessons : []).map((lesson, i) => {
                    const parsed = parseLessonDisplay(lesson)
                    return (
                      <li key={i} className="flex gap-2 text-[13px] text-[color:var(--t2)]">
                        <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-[color:var(--t3)] opacity-70" aria-hidden />
                        <span>
                          {parsed.num ? (
                            <>
                              <span className="font-medium text-[color:var(--t1)]">{parsed.num}</span>
                              {parsed.phase ? (
                                <span className="text-[color:var(--t3)]"> · {parsed.phase}</span>
                              ) : null}
                              {parsed.detail ? <span className="block text-[color:var(--t2)]">{parsed.detail}</span> : null}
                            </>
                          ) : (
                            parsed.detail ?? lesson
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>
          </div>
        ))}
      </div>

      {(model.outcome || model.tone) && (
        <div className="mt-5 flex gap-3 border-t border-white/[0.07] pt-5">
          <GraduationCap className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <div className="min-w-0 text-[12px] leading-relaxed text-[color:var(--t2)]">
            {model.outcome ? (
              <p>
                <span className="font-semibold text-[color:var(--t3)]">Outcome</span> · {model.outcome}
              </p>
            ) : null}
            {model.tone ? (
              <p className={model.outcome ? 'mt-1' : ''}>
                <span className="font-semibold text-[color:var(--t3)]">Tone</span> · {model.tone}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </div>
  )
}
