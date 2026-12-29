'use client'

import { useMemo, useState } from 'react'
import { TagField } from '@/features/course-generation/CourseWizard/TagField'
import type { CourseConfig } from '@/features/course-generation/types'
import { cn } from '@/lib/utils'

const STEPS = ['Scope', 'Grounding', 'Media', 'Brand & review']
const DURATIONS = [15, 30, 60, 120, 180]

export function CourseWizard({
  config,
  onChange,
  onCancel,
  onSubmit,
}: {
  config: CourseConfig
  onChange: (next: CourseConfig) => void
  onCancel?: () => void
  onSubmit: () => void
}) {
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const canNext = useMemo(() => {
    if (step === 0) return config.title.trim().length >= 2 && config.goal.trim().length >= 8
    if (step === 1 && config.source_mode !== 'open_web') {
      return true
    }
    return true
  }, [config.goal, config.source_mode, config.title, step])

  function patch(partial: Partial<CourseConfig>) {
    onChange({ ...config, ...partial })
  }

  function next() {
    if (!canNext) {
      setError('Add a course title and a measurable goal before continuing.')
      return
    }
    setError(null)
    if (step < STEPS.length - 1) setStep(step + 1)
    else onSubmit()
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      <div>
        <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">Create a course</h1>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">Four steps. Defaults are preselected so you can generate immediately.</p>
      </div>
      <ol className="flex flex-wrap gap-2">
        {STEPS.map((label, index) => (
          <li
            key={label}
            className={cn(
              'rounded-md px-2.5 py-1 text-sn-xs font-semibold',
              index === step ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'bg-[color:var(--s3)] text-[color:var(--t3)]',
            )}
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>

      {step === 0 ? (
        <div className="space-y-3">
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Course title
            <input
              value={config.title}
              onChange={(event) => patch({ title: event.target.value, vehicle_query: event.target.value.replace(/ sales training$/i, '') })}
              className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
            />
          </label>
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Learning goal
            <textarea
              value={config.goal}
              onChange={(event) => patch({ goal: event.target.value })}
              rows={3}
              className="mt-1 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)]"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
              Audience
              <select
                value={config.audience}
                onChange={(event) => patch({ audience: event.target.value as CourseConfig['audience'] })}
                className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
              Custom audience
              <input
                value={config.audience_custom}
                onChange={(event) => patch({ audience_custom: event.target.value })}
                className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
                placeholder="Optional"
              />
            </label>
          </div>
          <TagField label="Prerequisites" values={config.prerequisites} onChange={(prerequisites) => patch({ prerequisites })} />
          <TagField label="Must include" values={config.must_include} onChange={(must_include) => patch({ must_include })} />
          <TagField label="Out of scope" values={config.out_of_scope} onChange={(out_of_scope) => patch({ out_of_scope })} />
          <div>
            <p className="text-sn-xs font-semibold text-[color:var(--t2)]">Duration</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {DURATIONS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => patch({ duration_minutes: minutes })}
                  className={cn(
                    'rounded-md px-2.5 py-1.5 text-sn-xs font-semibold',
                    config.duration_minutes === minutes
                      ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t2)] hover:bg-[color:var(--s4)]',
                  )}
                >
                  {minutes} min
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Modules · {config.module_count}
            <input
              type="range"
              min={1}
              max={20}
              value={config.module_count}
              onChange={(event) => patch({ module_count: Number(event.target.value) })}
              className="mt-2 w-full accent-[color:var(--blue)]"
            />
          </label>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['closed_book', 'Closed book', 'Uploaded docs only'],
                ['hybrid', 'Hybrid', 'Docs + web search'],
                ['open_web', 'Open web', 'Web research only'],
              ] as const
            ).map(([id, title, detail]) => (
              <button
                key={id}
                type="button"
                onClick={() => patch({ source_mode: id })}
                className={cn(
                  'rounded-[14px] border px-3 py-3 text-left hover:bg-[color:var(--s3)]',
                  config.source_mode === id
                    ? 'border-[color:var(--bb)] bg-[color:var(--bt)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
                )}
              >
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{title}</p>
                <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{detail}</p>
              </button>
            ))}
          </div>
          {config.source_mode !== 'open_web' ? (
            <label className="block rounded-[14px] border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-5 text-sn-sm text-[color:var(--t2)]">
              Drop .txt/.md notes or paste source URLs
              <input
                type="file"
                accept=".txt,.md,.csv"
                className="mt-2 block w-full text-sn-xs"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (!file) return
                  void file.text().then((text) => patch({ source_docs: [...config.source_docs, text.slice(0, 8000)] }))
                }}
              />
              <TagField
                label="Source URLs"
                values={config.source_urls}
                onChange={(source_urls) => patch({ source_urls })}
                placeholder="https://"
              />
            </label>
          ) : null}
          <TagField label="Allowed domains" values={config.allowed_domains} onChange={(allowed_domains) => patch({ allowed_domains })} />
          <TagField label="Blocked domains" values={config.blocked_domains} onChange={(blocked_domains) => patch({ blocked_domains })} />
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Recency
            <select
              value={config.recency}
              onChange={(event) => patch({ recency: event.target.value as CourseConfig['recency'] })}
              className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm"
            >
              <option value="evergreen">Evergreen</option>
              <option value="current_year">Current year</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sn-sm text-[color:var(--t1)]">
            <input
              type="checkbox"
              checked={config.require_citations}
              onChange={(event) => patch({ require_citations: event.target.checked })}
            />
            Require citations
          </label>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['clean_technical', 'Clean technical'],
                ['minimal_editorial', 'Minimal editorial'],
                ['corporate_branded', 'Corporate branded'],
                ['illustrated', 'Illustrated'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => patch({ visual_style: id })}
                className={cn(
                  'rounded-[14px] border px-3 py-3 text-left text-sn-sm font-semibold hover:bg-[color:var(--s3)]',
                  config.visual_style === id
                    ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {(
            [
              ['diagrams', 'Diagrams and flowcharts'],
              ['images', 'Reference images'],
              ['interactive_quizzes', 'Quizzes and flashcards'],
              ['code_blocks', 'Code blocks and labs'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sn-sm text-[color:var(--t1)]">
              <input
                type="checkbox"
                checked={config.media[key]}
                onChange={(event) => patch({ media: { ...config.media, [key]: event.target.checked } })}
              />
              {label}
            </label>
          ))}
        </div>
      ) : null}

      {step === 3 ? (
        <div className="space-y-3">
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Brand name
            <input
              value={config.brand_name}
              onChange={(event) => patch({ brand_name: event.target.value })}
              className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm"
            />
          </label>
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Brand notes
            <textarea
              value={config.brand_notes}
              onChange={(event) => patch({ brand_notes: event.target.value })}
              rows={3}
              className="mt-1 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm"
            />
          </label>
          <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
            Assessment
            <select
              value={config.assessment}
              onChange={(event) => patch({ assessment: event.target.value as CourseConfig['assessment'] })}
              className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm"
            >
              <option value="quiz">Knowledge checks</option>
              <option value="none">None</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sn-sm text-[color:var(--t1)]">
            <input
              type="checkbox"
              checked={config.require_syllabus_approval}
              onChange={(event) => patch({ require_syllabus_approval: event.target.checked })}
            />
            Pause for syllabus approval
          </label>
          <label className="flex items-center gap-2 text-sn-sm text-[color:var(--t1)]">
            <input type="checkbox" checked={config.demo} onChange={(event) => patch({ demo: event.target.checked })} />
            Demo mode (mock streaming, no live API keys)
          </label>
        </div>
      ) : null}

      {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
          className="h-10 rounded-lg border border-[color:var(--line2)] px-3 text-sn-sm font-semibold text-[color:var(--t2)] hover:bg-[color:var(--s3)] disabled:opacity-40"
        >
          Back
        </button>
        <button
          type="button"
          onClick={next}
          className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90"
        >
          {step === STEPS.length - 1 ? 'Generate syllabus' : 'Next'}
        </button>
        {onCancel ? (
          <button type="button" onClick={onCancel} className="h-10 rounded-lg px-3 text-sn-sm text-[color:var(--t2)] hover:bg-[color:var(--s3)]">
            Cancel
          </button>
        ) : null}
      </div>
    </div>
  )
}
