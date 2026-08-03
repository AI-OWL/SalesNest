'use client'

import { BookOpen, FileText, GraduationCap, Layers3, Plus, Trash2 } from 'lucide-react'
import { useCallback, useId, useMemo } from 'react'
import { cn } from '@/lib/utils'

export type ParsedOutlineModule = {
  index: number
  title: string
  minutes?: string
  lessons: string[]
}

export type ParsedProgramOutlineModel = {
  programTitle?: string
  audience?: string
  moduleCount?: string
  modules: ParsedOutlineModule[]
  outcome?: string
  tone?: string
  notes?: string
}

const MODULE_LINE = /^-\s*Module\s+(\d+)\s*[\u2014\u2013,\-]\s*(.+)$/i

export const DEFAULT_LESSON_STUBS = [
  'Lesson 1 , Core theory , read, examples, quick checks (Hatch expands inside the module)',
  'Lesson 2 , Applied practice , scenarios and quizzes before the voice leg',
  'Lesson 3 , Voice coach checkpoint , short apply-what-you-learned drill',
] as const

const LESSON_RAILS = [
  'border-l-[color:var(--blue)]',
  'border-l-[color:var(--a)]',
  'border-l-[color:var(--g)]',
] as const

/** Split common "Lesson n , phase , detail" rows for calmer read-only layout. */
export function parseLessonDisplay(line: string): { num?: string; phase?: string; detail?: string } {
  const m = line.match(/^(Lesson\s+\d+)\s*[\u2014\u2013,\-]\s*([^\u2014\u2013,\-]+?)\s*[\u2014\u2013,\-]\s*(.+)$/i)
  if (!m) return { detail: line.trim() }
  return { num: m[1], phase: m[2].trim(), detail: m[3].trim() }
}

const TRANSCRIPT_SPLIT = /\n+---\s*Session transcript\s*---\s*\n/i

export function splitBriefTrailer(text: string): { head: string; trailer: string } {
  const t = text || ''
  const m = t.match(TRANSCRIPT_SPLIT)
  if (!m || m.index === undefined) return { head: t, trailer: '' }
  return {
    head: t.slice(0, m.index).trimEnd(),
    trailer: t.slice(m.index).trimStart(),
  }
}

export function mergeBriefHeadWithTrailer(head: string, trailer: string): string {
  const h = (head || '').trimEnd()
  const tr = (trailer || '').trim()
  if (!tr) return h
  if (!h) return tr
  return `${h}\n\n${tr}`
}

function normalizeMinutes(raw: string | undefined): string {
  const t = (raw || '').trim()
  if (!t) return ''
  if (/min/i.test(t)) return t
  if (/^\d+(\.\d+)?$/.test(t)) return `${t} min`
  return t
}

function lessonsForSerialize(mod: ParsedOutlineModule): string[] {
  const cleaned = mod.lessons.map((l) => l.trim()).filter(Boolean)
  if (cleaned.length) return cleaned
  return [...DEFAULT_LESSON_STUBS]
}

/** Rebuild outline bullets from the structured model (head only; use mergeBriefHeadWithTrailer for transcript tail). */
export function serializeProgramOutline(m: ParsedProgramOutlineModel): string {
  const lines: string[] = []
  const title = (m.programTitle ?? '').trim()
  lines.push(`- Program title: ${title || '(edit title)'}`)
  lines.push(`- Audience: ${(m.audience ?? '').trim()}`)
  const nMod = m.modules.length
  lines.push(`- Module count: ${nMod > 0 ? String(nMod) : (m.moduleCount ?? '').trim() || '1'}`)

  const sorted = [...m.modules].sort((a, b) => a.index - b.index)
  sorted.forEach((mod, ord) => {
    const idx = ord + 1
    const modTitle = (mod.title || 'Untitled module').trim()
    const mins = normalizeMinutes(mod.minutes) || '15 min'
    lines.push(`- Module ${idx} , ${modTitle} , ${mins}`)
    for (const lesson of lessonsForSerialize(mod)) {
      lines.push(`  - ${lesson}`)
    }
  })

  if ((m.outcome ?? '').trim()) lines.push(`- Outcome: ${(m.outcome ?? '').trim()}`)
  if ((m.tone ?? '').trim()) lines.push(`- Tone / must-include: ${(m.tone ?? '').trim()}`)
  if ((m.notes ?? '').trim()) lines.push(`- Notes: ${(m.notes ?? '').trim()}`)

  return lines.join('\n')
}

/** Replace every module’s lesson lines with the default three-lesson scaffold (keeps transcript trailer). */
export function resetLessonStubsInBrief(brief: string): string {
  const { head, trailer } = splitBriefTrailer(brief)
  const m = parseGenerationBriefToOutline(head || brief)
  for (const mod of m.modules) {
    mod.lessons = [...DEFAULT_LESSON_STUBS]
  }
  return mergeBriefHeadWithTrailer(serializeProgramOutline(m), trailer)
}

/** Parse coach `generationBrief` bullets into a course → modules → lessons tree for the review UI. */
export function parseGenerationBriefToOutline(text: string): ParsedProgramOutlineModel {
  const out: ParsedProgramOutlineModel = { modules: [] }
  let cur: ParsedOutlineModule | null = null

  for (const raw of text.split('\n')) {
    const lineTrim = raw.trim()
    if (!lineTrim) continue

    const deBullet = lineTrim.replace(/^[-*•]\s*/, '')

    if (/^program title:/i.test(deBullet)) {
      out.programTitle = deBullet.slice(deBullet.indexOf(':') + 1).trim()
      cur = null
      continue
    }
    if (/^audience:/i.test(deBullet)) {
      out.audience = deBullet.slice(deBullet.indexOf(':') + 1).trim()
      cur = null
      continue
    }
    if (/^module count:/i.test(deBullet)) {
      out.moduleCount = deBullet.slice(deBullet.indexOf(':') + 1).trim()
      cur = null
      continue
    }
    if (/^outcome:/i.test(deBullet)) {
      out.outcome = deBullet.slice(deBullet.indexOf(':') + 1).trim()
      cur = null
      continue
    }
    if (/^tone\s*\//i.test(deBullet) || /^tone:/i.test(deBullet)) {
      const i = deBullet.indexOf(':')
      out.tone = i >= 0 ? deBullet.slice(i + 1).trim() : deBullet
      cur = null
      continue
    }
    if (/^notes:/i.test(deBullet)) {
      out.notes = deBullet.slice(deBullet.indexOf(':') + 1).trim()
      cur = null
      continue
    }

    const mod = lineTrim.match(MODULE_LINE)
    if (mod && !/^module\s+count/i.test(lineTrim)) {
      const rest = mod[2] || ''
      const segs = rest
        .split(/\s*[\u2014\u2013,\-]\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
      const modTitle = (segs[0] || rest).trim()
      let minutes: string | undefined
      const last = segs[segs.length - 1]
      if (last && /min/i.test(last) && /\d/.test(last)) {
        minutes = last
      }
      cur = { index: Number(mod[1]), title: modTitle, minutes, lessons: [] }
      out.modules.push(cur)
      continue
    }

    if (cur && /^\s+-\s+/.test(raw)) {
      cur.lessons.push(lineTrim.replace(/^\s*-\s*/, '').trim())
    }
  }

  return out
}

function renumberModules(mods: ParsedOutlineModule[]): ParsedOutlineModule[] {
  return mods.map((mod, i) => ({ ...mod, index: i + 1 }))
}

type Props = {
  brief: string
  /** When set, course / modules / lessons / meta become editable and sync back to this callback (and the outline textarea). */
  onBriefChange?: (next: string) => void
  className?: string
}

export function ParsedProgramOutline({ brief, onBriefChange, className }: Props) {
  const uid = useId()
  const editable = Boolean(onBriefChange)

  const model = useMemo(() => {
    const { head } = splitBriefTrailer(brief)
    return parseGenerationBriefToOutline(head || brief)
  }, [brief])

  const commit = useCallback(
    (mutate: (draft: ParsedProgramOutlineModel) => void) => {
      if (!onBriefChange) return
      const { head, trailer } = splitBriefTrailer(brief)
      const draft = parseGenerationBriefToOutline(head || brief)
      mutate(draft)
      draft.modules = renumberModules(draft.modules)
      const nextHead = serializeProgramOutline(draft)
      onBriefChange(mergeBriefHeadWithTrailer(nextHead, trailer))
    },
    [brief, onBriefChange],
  )

  const hasStructure = Boolean(
    model.programTitle || model.modules.length || model.audience || model.outcome || (brief || '').trim(),
  )

  const fieldClass = cn(
    'mt-1.5 w-full rounded-[10px] bg-[color:var(--s1)]/85 px-3.5 py-2.5 text-[15px] leading-[1.45] text-[color:var(--t1)] outline-none transition-shadow',
    'shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] ring-1 ring-inset ring-white/[0.09] placeholder:text-[color:var(--t3)]',
    'focus:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] focus:ring-2 focus:ring-[color:var(--bb)]',
  )

  if (!hasStructure && !editable) {
    return (
      <div
        className={cn(
          'rounded-xl bg-[color:var(--s2)]/35 px-4 py-3 text-[13px] text-[color:var(--t3)]',
          className,
        )}
      >
        Add or edit bullets in the outline box , a structured preview (course → modules → lessons) will appear here.
      </div>
    )
  }

  if (!hasStructure && editable) {
    return (
      <div
        className={cn(
          'rounded-xl bg-[color:var(--s2)]/35 px-4 py-3 text-[13px] text-[color:var(--t3)]',
          className,
        )}
      >
        Outline is still empty , use the coach above, or type in the outline box below.
      </div>
    )
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border-0 bg-[color:var(--s2)]/50 ring-1 ring-white/[0.07]',
        'shadow-[0_16px_48px_-20px_rgba(0,0,0,0.55)]',
        className,
      )}
    >
      <div className="border-b border-white/[0.07] bg-gradient-to-b from-[color:var(--s3)]/30 to-transparent px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Program review</p>
            <p className="mt-1 text-[16px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">Course structure</p>
            <p className="mt-1.5 max-w-[62ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              Course → modules → lessons (theory, practice, voice). Edit here for the clearest view , the builder still
              reads the same contract text.
            </p>
          </div>
          {editable ? (
            <span className="shrink-0 rounded-full bg-[color:var(--bt)]/45 px-3 py-1 text-[11px] font-medium text-[color:var(--blue)]">
              Live edit
            </span>
          ) : null}
        </div>
        {editable ? (
          <p className="mt-3 text-[12px] leading-snug text-[color:var(--t3)]">
            Fields below sync to the optional raw outline panel , use whichever feels faster.
          </p>
        ) : null}
      </div>

      <div className="space-y-0 px-4 pb-5 pt-4 sm:px-5">
        <section className="rounded-xl bg-[color:var(--s3)]/22 p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
          <div className="flex gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)]/80 text-[color:var(--blue)]">
              <GraduationCap className="size-5" aria-hidden />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
            <div>
              <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-program-title`}>
                Course / program title
              </label>
              {editable ? (
                <input
                  id={`${uid}-program-title`}
                  type="text"
                  value={model.programTitle ?? ''}
                  onChange={(e) =>
                    commit((d) => {
                      d.programTitle = e.target.value
                    })
                  }
                  className={fieldClass}
                  placeholder="e.g. Hatch workforce training"
                  autoComplete="off"
                />
              ) : (
                <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">
                  {model.programTitle || ', title in outline , '}
                </p>
              )}
            </div>
            <div>
              <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-audience`}>
                Audience
              </label>
              {editable ? (
                <input
                  id={`${uid}-audience`}
                  type="text"
                  value={model.audience ?? ''}
                  onChange={(e) =>
                    commit((d) => {
                      d.audience = e.target.value
                    })
                  }
                  className={fieldClass}
                  placeholder="e.g. New hires"
                  autoComplete="off"
                />
              ) : model.audience ? (
                <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                  <span className="text-[color:var(--t3)]">Audience</span> · {model.audience}
                </p>
              ) : null}
            </div>
            <div>
              <p className="text-[12px] font-medium text-[color:var(--t3)]">Module count</p>
              {editable ? (
                <>
                  <p className="mt-1 text-[14px] text-[color:var(--t1)]">
                    {model.modules.length} module{model.modules.length === 1 ? '' : 's'}
                  </p>
                  <p id={`${uid}-module-count-hint`} className="mt-1 text-[11px] text-[color:var(--t3)]">
                    Use <span className="text-[color:var(--t2)]">Add module</span> below or{' '}
                    <span className="text-[color:var(--t2)]">Remove module</span> on a card to change length , avoids
                    mismatched titles and times.
                  </p>
                </>
              ) : model.moduleCount ? (
                <p className="mt-1 text-[13px] text-[color:var(--t3)]">Module count: {model.moduleCount}</p>
              ) : null}
            </div>
          </div>
        </div>
        </section>

        <section className="mt-5" aria-label="Modules and lessons">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Modules & lessons</p>
          <div className="space-y-4">
        {model.modules.map((m, mi) => (
          <div
            key={`m-${m.index}-${mi}`}
            className="rounded-xl border-0 bg-[color:var(--s1)]/28 p-4 shadow-[0_8px_28px_-18px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-white/[0.07]"
          >
            <div className="flex gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)] text-[color:var(--a)] ring-1 ring-[color:var(--line)]/70">
                <Layers3 className="size-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-mod-title-${mi}`}>
                      Module {mi + 1} title
                    </label>
                    {editable ? (
                      <input
                        id={`${uid}-mod-title-${mi}`}
                        type="text"
                        value={m.title}
                        onChange={(e) =>
                          commit((d) => {
                            const mm = d.modules[mi]
                            if (mm) mm.title = e.target.value
                          })
                        }
                        className={fieldClass}
                        placeholder="Module title"
                        autoComplete="off"
                      />
                    ) : (
                      <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">{m.title}</p>
                    )}
                  </div>
                  <div className="w-[100px] shrink-0 sm:w-[120px]">
                    <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-mod-min-${mi}`}>
                      Time
                    </label>
                    {editable ? (
                      <input
                        id={`${uid}-mod-min-${mi}`}
                        type="text"
                        value={m.minutes ?? ''}
                        onChange={(e) =>
                          commit((d) => {
                            const mm = d.modules[mi]
                            if (mm) mm.minutes = e.target.value
                          })
                        }
                        className={fieldClass}
                        placeholder="15 min"
                        autoComplete="off"
                      />
                    ) : m.minutes ? (
                      <p className="mt-1 text-[13px] text-[color:var(--t3)]">{m.minutes}</p>
                    ) : null}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-[color:var(--t3)]">
                  Screens for theory & practice; voice wraps the apply step (settings can add end-of-module voice too).
                </p>

                {m.lessons.length || editable ? (
                  <ul className="mt-3 space-y-2.5">
                    {(m.lessons.length > 0 ? m.lessons : editable ? [...DEFAULT_LESSON_STUBS] : []).map((lesson, i) => {
                      const stub = DEFAULT_LESSON_STUBS[i]
                      const lessonValue = editable ? (m.lessons[i] ?? stub ?? '') : lesson
                      const rail = LESSON_RAILS[i % LESSON_RAILS.length]
                      const parsed = !editable ? parseLessonDisplay(lesson) : null
                      return (
                      <li
                        key={`${m.index}-l-${i}`}
                        className={cn(
                          'overflow-hidden rounded-xl border-0 border-l-2 border-l-[color:var(--blue)]/55 bg-[color:var(--s2)]/75 pl-0 shadow-sm ring-1 ring-inset ring-white/[0.06]',
                          'border-l-[3px]',
                          rail,
                        )}
                      >
                        <div className="flex gap-3 px-3 py-3 sm:px-3.5">
                        <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s3)]/60 text-[color:var(--t3)] ring-1 ring-[color:var(--line)]/50">
                          <BookOpen className="size-3.5" aria-hidden />
                        </div>
                        {editable ? (
                          <textarea
                            id={`${uid}-lesson-${mi}-${i}`}
                            value={lessonValue}
                            onChange={(e) =>
                              commit((d) => {
                                const mm = d.modules[mi]
                                if (!mm) return
                                const base = mm.lessons.length ? [...mm.lessons] : [...DEFAULT_LESSON_STUBS]
                                base[i] = e.target.value
                                mm.lessons = base
                              })
                            }
                            rows={2}
                            className={cn(
                              fieldClass,
                              'mt-0 min-h-[56px] flex-1 resize-y border-0 bg-transparent p-0 shadow-none ring-0 focus:ring-0',
                            )}
                            placeholder="Lesson description"
                          />
                        ) : parsed?.num ? (
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md bg-[color:var(--s3)] px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[color:var(--t1)] ring-1 ring-[color:var(--line)]/60">
                                {parsed.num}
                              </span>
                              {parsed.phase ? (
                                <span className="text-[12px] font-medium text-[color:var(--t3)]">{parsed.phase}</span>
                              ) : null}
                            </div>
                            {parsed.detail ? (
                              <p className="mt-1.5 text-[14px] leading-relaxed text-[color:var(--t2)]">{parsed.detail}</p>
                            ) : null}
                          </div>
                        ) : (
                          <p className="min-w-0 flex-1 pt-0.5 text-[14px] leading-relaxed text-[color:var(--t2)]">
                            {parsed?.detail ?? lesson}
                          </p>
                        )}
                        </div>
                      </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="mt-2 text-[12px] italic text-[color:var(--t3)]">
                    No indented lesson rows yet , the coach will add default lessons under each module when you continue, or
                    paste your own under each “Module k” line.
                  </p>
                )}

                {editable ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        commit((d) => {
                          const mm = d.modules[mi]
                          if (!mm) return
                          mm.lessons = [...(mm.lessons.length ? mm.lessons : [...DEFAULT_LESSON_STUBS]), 'New lesson , …']
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[color:var(--t2)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s3)]"
                    >
                      <Plus className="size-3" aria-hidden />
                      Add lesson
                    </button>
                    <button
                      type="button"
                      disabled={model.modules.length <= 1}
                      onClick={() =>
                        commit((d) => {
                          if (d.modules.length <= 1) return
                          d.modules.splice(mi, 1)
                          d.moduleCount = String(d.modules.length)
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[color:var(--t3)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t2)] disabled:pointer-events-none disabled:opacity-35"
                    >
                      <Trash2 className="size-3" aria-hidden />
                      Remove module
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        ))}
          </div>
        </section>

        {editable && model.modules.length === 0 ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() =>
                commit((d) => {
                  d.modules.push({
                    index: 1,
                    title: 'Module 1',
                    minutes: '15 min',
                    lessons: [...DEFAULT_LESSON_STUBS],
                  })
                  d.moduleCount = '1'
                })
              }
              className="inline-flex items-center gap-2 rounded-full bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white hover:opacity-90"
            >
              <Plus className="size-4" aria-hidden />
              Add first module
            </button>
          </div>
        ) : null}

        {(model.outcome || model.tone || model.notes || editable) && (
          <section className="mt-6 rounded-xl border-0 bg-[color:var(--s3)]/18 p-4 ring-1 ring-inset ring-white/[0.06] sm:p-5">
            <div className="flex gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--s2)] text-[color:var(--t3)] ring-1 ring-[color:var(--line)]/70">
              <FileText className="size-4" aria-hidden />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[color:var(--t3)]">Outcome & guardrails</p>
              <div>
                <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-outcome`}>
                  Outcome
                </label>
                {editable ? (
                  <textarea
                    id={`${uid}-outcome`}
                    value={model.outcome ?? ''}
                    onChange={(e) =>
                      commit((d) => {
                        d.outcome = e.target.value
                      })
                    }
                    rows={2}
                    className={cn(fieldClass, 'min-h-[52px] resize-y')}
                    placeholder="What learners should be able to do"
                  />
                ) : model.outcome ? (
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                    <span className="font-medium text-[color:var(--t3)]">Outcome</span> · {model.outcome}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-tone`}>
                  Tone / must-include
                </label>
                {editable ? (
                  <textarea
                    id={`${uid}-tone`}
                    value={model.tone ?? ''}
                    onChange={(e) =>
                      commit((d) => {
                        d.tone = e.target.value
                      })
                    }
                    rows={2}
                    className={cn(fieldClass, 'min-h-[52px] resize-y')}
                    placeholder="e.g. Engaging and interactive"
                  />
                ) : model.tone ? (
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                    <span className="font-medium text-[color:var(--t3)]">Tone / must-include</span> · {model.tone}
                  </p>
                ) : null}
              </div>
              <div>
                <label className="text-[12px] font-medium text-[color:var(--t3)]" htmlFor={`${uid}-notes`}>
                  Notes (optional)
                </label>
                {editable ? (
                  <textarea
                    id={`${uid}-notes`}
                    value={model.notes ?? ''}
                    onChange={(e) =>
                      commit((d) => {
                        d.notes = e.target.value
                      })
                    }
                    rows={2}
                    className={cn(fieldClass, 'min-h-[52px] resize-y')}
                    placeholder="Anything else for the builder"
                  />
                ) : model.notes ? (
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                    <span className="font-medium text-[color:var(--t3)]">Notes</span> · {model.notes}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </section>
        )}

        {editable ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-0 bg-[color:var(--s3)]/14 px-4 py-3 ring-1 ring-inset ring-white/[0.06] sm:px-5">
            <button
              type="button"
              onClick={() =>
                commit((d) => {
                  const idx = d.modules.length + 1
                  d.modules.push({
                    index: idx,
                    title: `Module ${idx}`,
                    minutes: '15 min',
                    lessons: [...DEFAULT_LESSON_STUBS],
                  })
                  d.moduleCount = String(d.modules.length)
                })
              }
              className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold text-[color:var(--blue)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s3)]"
            >
              <Plus className="size-4" aria-hidden />
              Add module
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
