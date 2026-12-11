'use client'

import { Loader2, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  LibraryCoursePlanModuleWire,
  LibraryLessonCheckKind,
  LibraryLessonGuidedFormat,
  LibraryLessonOpenFormat,
  LibraryLessonPlanWire,
} from '@/lib/api/companyDna'

/** Matches backend MAX_KEY_POINTS / LibraryLessonPlan limits. */
const MAX_KEY_POINTS = 5
const MIN_KEY_POINTS = 2

const GUIDED_OPTIONS: { value: LibraryLessonGuidedFormat; label: string }[] = [
  { value: 'best_response', label: 'Pick the best response' },
  { value: 'diagnose', label: 'Diagnose the situation' },
  { value: 'next_step', label: 'Choose the next step' },
]

const OPEN_OPTIONS: { value: LibraryLessonOpenFormat; label: string }[] = [
  { value: 'scenario_response', label: 'Written scenario response' },
  { value: 'free_response', label: 'Explain in own words' },
  { value: 'roleplay', label: 'Say it to the buyer' },
]

const CHECK_LABEL: Record<LibraryLessonCheckKind, string> = {
  mcq: 'Multiple choice',
  true_false: 'True / false',
  ranking: 'Ranking',
}

const FIELD =
  'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1.5 text-sn-xs text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))]'

/**
 * Admin review of one lesson's plan before generation: the situation, the key
 * points the lesson must teach (with source grounding), and practice types.
 */
export function LessonPlanEditor({
  plan,
  onChange,
  label,
}: {
  plan: LibraryLessonPlanWire
  onChange: (next: LibraryLessonPlanWire) => void
  label: string
}) {
  const kps = plan.key_points ?? []
  const filled = kps.filter((k) => k.text.trim()).length

  function setKeyPoint(i: number, text: string) {
    onChange({
      ...plan,
      // Edited text no longer matches its source quote.
      key_points: kps.map((k, j) => (j === i ? { ...k, text, source: '', grounded: false } : k)),
    })
  }

  return (
    <div className="mt-2 space-y-3 rounded-lg bg-[color:var(--s1)] px-3 py-3 shadow-[inset_0_0_0_1px_var(--line2)]">
      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
          Situation
        </p>
        <textarea
          value={plan.situation}
          onChange={(e) => onChange({ ...plan, situation: e.target.value })}
          rows={2}
          maxLength={1200}
          className={cn(FIELD, 'resize-y leading-relaxed')}
          placeholder="The real moment where this lesson matters"
          aria-label={`${label} situation`}
        />
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Key points
          </p>
          {filled < MIN_KEY_POINTS ? (
            <p className="text-[11px] text-[color:var(--a)]">Add at least {MIN_KEY_POINTS}, or AI will plan them</p>
          ) : null}
        </div>
        <ul className="space-y-1.5">
          {kps.map((kp, i) => (
            <li key={`kp-${i}`} className="flex items-start gap-2">
              <span
                className={cn(
                  'mt-2.5 size-1.5 shrink-0 rounded-full',
                  kp.grounded ? 'bg-[color:var(--g)]' : 'bg-[color:var(--a)]',
                )}
                title={kp.grounded ? 'Quoted from your sources' : 'No source quote'}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <input
                  type="text"
                  value={kp.text}
                  onChange={(e) => setKeyPoint(i, e.target.value)}
                  maxLength={400}
                  className={FIELD}
                  placeholder="A specific fact, rule, or step"
                  aria-label={`${label} key point ${i + 1}`}
                />
                <p className="mt-0.5 line-clamp-1 text-[11px] text-[color:var(--t3)]">
                  {kp.grounded && kp.source
                    ? `Source: “${kp.source}”`
                    : 'No source quote. Check it against Company Information.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChange({ ...plan, key_points: kps.filter((_, j) => j !== i) })}
                className="mt-1 rounded-md p-1 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--r)]"
                aria-label={`Remove key point ${i + 1}`}
                title="Remove key point"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() =>
            onChange({ ...plan, key_points: [...kps, { text: '', source: '', grounded: false }] })
          }
          disabled={kps.length >= MAX_KEY_POINTS}
          className="mt-2 inline-flex items-center gap-1 text-sn-xs font-semibold text-[color:var(--blue)] hover:underline disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="size-3.5" aria-hidden />
          Add key point
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Guided practice
          </span>
          <select
            value={plan.guided_format}
            onChange={(e) =>
              onChange({ ...plan, guided_format: e.target.value as LibraryLessonGuidedFormat })
            }
            className={FIELD}
          >
            {GUIDED_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Open practice
          </span>
          <select
            value={plan.open_format}
            onChange={(e) =>
              onChange({ ...plan, open_format: e.target.value as LibraryLessonOpenFormat })
            }
            className={FIELD}
          >
            {OPEN_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {plan.check_kinds?.length ? (
        <p className="text-[11px] text-[color:var(--t3)]">
          Check: {plan.check_kinds.map((k) => CHECK_LABEL[k] ?? k).join(', ')}
        </p>
      ) : null}
    </div>
  )
}

/**
 * Structure-step bar: plan every lesson's key points before generating, with
 * an honest count of how many points are quoted from the admin's sources.
 */
export function LessonPlanPreviewBar({
  modules,
  busy,
  error,
  onPreview,
}: {
  modules: LibraryCoursePlanModuleWire[]
  busy: boolean
  error: string | null
  onPreview: () => void
}) {
  const lessons = modules.flatMap((m) => m.lessons ?? [])
  const planned = lessons.filter((l) => l.plan)
  const kps = planned.flatMap((l) => l.plan?.key_points ?? [])
  const grounded = kps.filter((k) => k.grounded).length
  return (
    <div className="mb-3 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sn-sm font-medium text-[color:var(--t1)]">Lesson plans</p>
          <p className="text-sn-xs text-[color:var(--t2)]">
            {planned.length
              ? `${planned.length} of ${lessons.length} lessons planned · ${grounded} of ${kps.length} key points quoted from your sources. Open a lesson's key points to edit them.`
              : 'Preview the situation, key points and practice for each lesson before generating. Lessons you skip are planned automatically.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onPreview}
          disabled={busy || !lessons.length}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-1.5 text-sn-xs font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
          {busy ? 'Planning lessons…' : planned.length ? 'Re-plan lessons' : 'Preview lesson plans'}
        </button>
      </div>
      {error ? <p className="mt-2 text-sn-xs text-[color:var(--r)]">{error}</p> : null}
    </div>
  )
}

/** Drop blank key points before sending; plans with too few points are re-planned server-side. */
export function cleanLessonPlan(plan: LibraryLessonPlanWire | null | undefined) {
  if (!plan) return undefined
  const key_points = (plan.key_points ?? [])
    .map((k) => ({ ...k, text: k.text.trim() }))
    .filter((k) => k.text.length > 0)
    .slice(0, MAX_KEY_POINTS)
  return { ...plan, situation: plan.situation.trim(), key_points }
}
