'use client'

/**
 * CourseCreationWizard — renders inside the normal workspace layout.
 * App sidebar remains visible. Steps shown via a horizontal top progress strip.
 * All colours from app CSS tokens (var(--bg), var(--s1)…) to match workspace theme.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Sparkles,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import { postStartLibraryCourseJob } from '@/lib/api/companyDna'
import type { CompanyDnaWire } from '@/types/companyDna'
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
import { useLibraryCourseJobPoll } from '@/lib/library/useLibraryCourseJobPoll'
import { ProgressLoadingState } from '@/components/ui/progress-loading-state'

// ─── Types ────────────────────────────────────────────────────────────────────

export type WizardStep = 0 | 1 | 2 | 3 | 4 | 5

interface WizardState {
  audienceType: string
  audienceCustom: string
  team: string
  teamCustom: string
  courseName: string
  courseGoal: string
  expectations: string
  difficulty: 'foundational' | 'standard' | 'advanced'
  numModules: number
  lessonsPerModule: number
  durationPerLesson: number
  learningFocus: string[]
  extraNotes: string
}

const INITIAL: WizardState = {
  audienceType: '',
  audienceCustom: '',
  team: '',
  teamCustom: '',
  courseName: '',
  courseGoal: '',
  expectations: '',
  difficulty: 'standard',
  numModules: 3,
  lessonsPerModule: 3,
  durationPerLesson: 10,
  learningFocus: [],
  extraNotes: '',
}

const STEPS = [
  { short: 'Audience',  full: 'Who is this for?' },
  { short: 'Team',      full: 'Which team?' },
  { short: 'Details',   full: 'Name & goal' },
  { short: 'Scope',     full: 'Course scope' },
  { short: 'Topics',    full: 'Practice topics' },
  { short: 'Review',    full: 'Review & generate' },
]

const AUDIENCE_OPTIONS = [
  {
    id: 'new_hire',
    label: 'New hire',
    desc: 'Brand new to the company and the role — needs complete onboarding from day one.',
    tag: 'Foundations + culture',
    icon: '🌱',
  },
  {
    id: 'experienced_new_hire',
    label: 'Experienced new hire',
    desc: 'Industry veteran joining this company — skip generic basics, go straight to company depth.',
    tag: 'Company-specific',
    icon: '⚡',
  },
  {
    id: 'existing_employee',
    label: 'Existing employee',
    desc: 'Already on the team — needs upskilling, a new product, or a role transition.',
    tag: 'Upskill & grow',
    icon: '📈',
  },
]

const TEAM_OPTIONS = [
  {
    id: 'sales',
    label: 'Sales',
    desc: 'Prospecting, discovery, objections, and closing — tailored to your sales team.',
    icon: '💼',
  },
]

// ─── DNA topic suggestions ────────────────────────────────────────────────────

/**
 * Returns short, fixed-label chips derived from which Company DNA fields are
 * populated. Never surfaces raw DNA text as a chip label.
 */
function buildSuggestions(dna?: CompanyDnaWire): string[] {
  if (!dna) return []
  const s: string[] = []
  if (dna.product_description)                   s.push('Product & offering')
  if ((dna.objections?.length ?? 0) > 0)         s.push('Handling objections')
  if (dna.icp?.buyer_role)                       s.push('Target buyer persona')
  if ((dna.competitors?.length ?? 0) > 0)        s.push('Competitive positioning')
  if (dna.pricing_context)                       s.push('Pricing & deal structuring')
  if ((dna.icp?.pain_points?.length ?? 0) > 0)   s.push('Buyer pain points')
  if (dna.sales_methodology)                     s.push('Sales methodology')
  if (dna.winning_patterns)                      s.push('Top performer playbook')
  if (dna.company_playbook)                      s.push('Talk tracks & scripts')
  return s
}

// ─── Horizontal step strip ────────────────────────────────────────────────────

function StepStrip({ step, total }: { step: number; total: number }) {
  return (
    <div className="w-full">
      {/* Step labels row (desktop) */}
      <ol className="hidden items-center sm:flex" aria-label="Progress">
        {STEPS.map((s, i) => {
          const done = i < step
          const active = i === step
          return (
            <li key={i} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1.5">
                {/* Circle */}
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full text-[11px] font-bold ring-2',
                    done
                      ? 'bg-[color:var(--blue)] text-white ring-[color:var(--bb)]'
                      : active
                      ? 'bg-[color:var(--blue)] text-white ring-[color:var(--bb)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-transparent',
                  )}
                >
                  {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                </span>
                {/* Label */}
                <span
                  className={cn(
                    'text-[11px] font-medium',
                    active ? 'text-[color:var(--t1)]' : done ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                  )}
                >
                  {s.short}
                </span>
              </div>
              {/* Connector */}
              {i < total - 1 && (
                <div
                  className={cn(
                    'mx-2 h-[2px] flex-1 rounded-full transition-colors duration-300',
                    i < step ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--line2)]',
                  )}
                />
              )}
            </li>
          )
        })}
      </ol>

      {/* Mobile: thin progress bar */}
      <div className="flex items-center gap-3 sm:hidden">
        <span className="text-[12px] font-medium text-[color:var(--t2)]">
          Step {step + 1} of {total}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--line2)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-400"
            style={{ width: `${((step + 1) / total) * 100}%` }}
          />
        </div>
        <span className="text-[12px] text-[color:var(--t3)]">{STEPS[step].short}</span>
      </div>
    </div>
  )
}

// ─── Audience card ────────────────────────────────────────────────────────────

function AudienceCard({
  option,
  selected,
  onClick,
}: {
  option: (typeof AUDIENCE_OPTIONS)[0]
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-4 rounded-[var(--r-xl)] border p-5 text-left transition-all duration-150',
        selected
          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] shadow-[0_0_0_1px_var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)]',
      )}
    >
      <span className="mt-0.5 text-2xl leading-none" aria-hidden>{option.icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-[color:var(--t1)]">{option.label}</span>
          <span className="rounded-full bg-[color:var(--bt)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[color:var(--blue)]">
            {option.tag}
          </span>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">{option.desc}</p>
      </div>
      {selected && (
        <span className="ml-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]">
          <Check className="size-3 text-white" aria-hidden />
        </span>
      )}
    </button>
  )
}

// ─── Team card ────────────────────────────────────────────────────────────────

function TeamCard({
  option,
  selected,
  onClick,
}: {
  option: (typeof TEAM_OPTIONS)[0]
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-start gap-2.5 rounded-[var(--r-xl)] border p-5 text-left transition-all duration-150',
        selected
          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] shadow-[0_0_0_1px_var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)] hover:bg-[color:var(--s3)]',
      )}
    >
      <span className="text-2xl leading-none" aria-hidden>{option.icon}</span>
      <div>
        <p className={cn('text-[13px] font-semibold', selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]')}>
          {option.label}
        </p>
        <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{option.desc}</p>
      </div>
    </button>
  )
}

// ─── Counter ─────────────────────────────────────────────────────────────────

/**
 * A single horizontal row: label on left, value + stepper on right.
 * Used inside a grouped card so all three scope rows share one border.
 */
function CounterRow({
  label,
  hint,
  value,
  min,
  max,
  onChange,
  unit,
  isLast,
}: {
  label: string
  hint: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  unit: string
  isLast?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4 px-5 py-4',
        !isLast && 'border-b border-[color:var(--line)]',
      )}
    >
      {/* Left: label + hint */}
      <div className="min-w-0">
        <p className="text-[14px] font-medium text-[color:var(--t1)]">{label}</p>
        <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">{hint}</p>
      </div>

      {/* Right: − value unit + */}
      <div className="flex shrink-0 items-center gap-3">
        <button
          type="button"
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex size-8 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] text-[15px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--t3)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          −
        </button>
        <span className="w-16 text-center">
          <span className="text-[20px] font-bold tabular-nums text-[color:var(--t1)]">{value}</span>
          <span className="ml-1 text-[12px] text-[color:var(--t3)]">{unit}</span>
        </span>
        <button
          type="button"
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex size-8 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] text-[15px] font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--t3)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  )
}

// ─── Topic pill ───────────────────────────────────────────────────────────────

function TopicPill({ label, selected, onToggle }: { label: string; selected: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-all duration-150',
        selected
          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)]'
          : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
      )}
    >
      {selected && <Check className="size-3 shrink-0 text-[color:var(--blue)]" aria-hidden />}
      {label}
    </button>
  )
}

// ─── Review row ───────────────────────────────────────────────────────────────

function ReviewRow({ label, value, onEdit }: { label: string; value: string; onEdit: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line)] py-3.5 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">{label}</p>
        <p className={cn('mt-0.5 text-[13px] leading-relaxed', value ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)]')}>
          {value || '—'}
        </p>
      </div>
      <button
        type="button"
        onClick={onEdit}
        className="shrink-0 rounded-[var(--r-md)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)]"
      >
        Edit
      </button>
    </div>
  )
}

// ─── Building overlay ─────────────────────────────────────────────────────────

function BuildingOverlay({ pct, label }: { pct: number; label: string }) {
  return (
    <ProgressLoadingState
      title="Building your course…"
      label={label}
      pct={pct}
      className="flex-1 py-24"
    />
  )
}

function CourseGenerationComplete({
  courseName,
  moduleCount,
  warning,
  onOpenCourse,
  onBackToLibrary,
}: {
  courseName: string
  moduleCount: number
  warning?: string | null
  onOpenCourse: () => void
  onBackToLibrary: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-8 py-10 text-center animate-in fade-in duration-300">
      <div className="flex size-20 items-center justify-center rounded-full bg-[color:var(--bt)] ring-4 ring-[color:var(--bb)]">
        <Check className="size-10 text-[color:var(--blue)]" strokeWidth={2.5} aria-hidden />
      </div>
      <div className="max-w-md space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
          Done
        </p>
        <h2 className="text-[24px] font-semibold tracking-tight text-[color:var(--t1)]">
          Course generation complete
        </h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">
          {moduleCount > 0
            ? `“${courseName}” is ready with ${moduleCount} draft module${moduleCount === 1 ? '' : 's'}.`
            : `“${courseName}” is ready in your library.`}
        </p>
      </div>
      {warning ? (
        <div className="w-full max-w-lg rounded-[var(--r-lg)] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
          {warning}
        </div>
      ) : null}
      <div className="flex w-full max-w-sm flex-col gap-3 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={onOpenCourse}
          className="flex flex-1 items-center justify-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_4px_16px_rgba(79,142,247,0.28)] transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Open course
          <ArrowRight className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onBackToLibrary}
          className="flex flex-1 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3 text-[14px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        >
          Back to library
        </button>
      </div>
    </div>
  )
}

// ─── Shared input / textarea ──────────────────────────────────────────────────

const fieldBase =
  'w-full rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[14px] text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]'

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">
      {children}
    </p>
  )
}

// ─── Step heading ─────────────────────────────────────────────────────────────

function StepHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-[22px] font-bold tracking-tight text-[color:var(--t1)]">{title}</h2>
      <p className="mt-1.5 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{sub}</p>
    </div>
  )
}

// ─── Custom input card ────────────────────────────────────────────────────────

function CustomInputCard({
  label,
  value,
  onChange,
  placeholder,
  maxLength = 200,
}: {
  label: string; value: string; onChange: (v: string) => void
  placeholder?: string; maxLength?: number
}) {
  return (
    <div className="rounded-[var(--r-xl)] border border-[color:var(--blue)] bg-[color:var(--bt)] p-4">
      <FieldLabel>{label}</FieldLabel>
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        className={fieldBase}
      />
    </div>
  )
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

export function CourseCreationWizard({ onClose }: { onClose: () => void }) {
  const router = useRouter()
  const [step, setStep] = useState<WizardStep>(0)
  const [state, setState] = useState<WizardState>(INITIAL)
  const [customAudienceText, setCustomAudienceText] = useState('')
  const [customTeamText, setCustomTeamText] = useState('')
  const [showCustomAudience, setShowCustomAudience] = useState(false)
  const [showCustomTeam, setShowCustomTeam] = useState(false)
  const [topicInput, setTopicInput] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildPct, setBuildPct] = useState(0)
  const [buildLabel, setBuildLabel] = useState('Starting…')
  const [error, setError] = useState<string | null>(null)
  const [completedCourseId, setCompletedCourseId] = useState<string | null>(null)
  const [completedModuleCount, setCompletedModuleCount] = useState(0)
  const [contentWarning, setContentWarning] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const { data: dna } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  })
  const suggestions = buildSuggestions(dna)

  const upd = useCallback(
    <K extends keyof WizardState>(k: K, v: WizardState[K]) =>
      setState((p) => ({ ...p, [k]: v })),
    [],
  )

  // Scroll content to top on step change or when generation finishes
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [step, completedCourseId])

  // Sales-only product: default team to sales
  useEffect(() => {
    if (!state.team) upd('team', 'sales')
  }, [state.team, upd])

  useLibraryCourseJobPoll(
    jobId,
    building && Boolean(jobId) && !completedCourseId,
    useCallback((j) => {
      setBuildPct(j.progress_pct ?? 0)
      setBuildLabel(j.step_label ?? 'Working…')
      if (j.status === 'complete' && j.course_id?.trim()) {
        setContentWarning(j.content_warning ?? null)
      }
      if (j.status === 'complete' && !j.course_id?.trim()) {
        setBuilding(false)
        setError(
          j.content_warning ??
            'Your course was created, but we could not open it automatically. Check the Library courses tab.',
        )
      }
    }, []),
    useCallback((courseId, moduleCount) => {
      setBuilding(false)
      setCompletedCourseId(courseId)
      setCompletedModuleCount(moduleCount)
      window.dispatchEvent(new CustomEvent('library-modules-changed'))
    }, []),
    useCallback((msg) => {
      setBuilding(false)
      setError(msg ?? 'Generation failed. Please try again.')
    }, []),
  )

  const openCompletedCourse = useCallback(() => {
    if (!completedCourseId) return
    router.push(`/library/courses/${encodeURIComponent(completedCourseId)}`)
    router.refresh()
  }, [completedCourseId, router])

  const openLibraryCourses = useCallback(() => {
    router.push('/library?tab=courses')
    router.refresh()
  }, [router])

  const canProceed = () => {
    if (step === 0) return !!(state.audienceType || (showCustomAudience && customAudienceText.trim()))
    if (step === 1) return !!(state.team || (showCustomTeam && customTeamText.trim()))
    if (step === 2) return state.courseName.trim().length >= 3
    if (step === 3) return true
    if (step === 4) return state.learningFocus.length > 0 || topicInput.trim().length > 3
    return true
  }

  const advance = () => {
    if (!canProceed()) return
    if (step === 0 && showCustomAudience && customAudienceText.trim())
      upd('audienceCustom', customAudienceText.trim())
    if (step === 1 && showCustomTeam && customTeamText.trim())
      upd('teamCustom', customTeamText.trim())
    if (step === 4 && topicInput.trim().length >= 3) {
      const t = topicInput.trim()
      setState((p) => ({
        ...p,
        learningFocus: p.learningFocus.includes(t) ? p.learningFocus : [...p.learningFocus, t],
      }))
      setTopicInput('')
    }
    setStep((s) => Math.min(5, s + 1) as WizardStep)
  }

  const toggleTopic = (t: string) =>
    setState((p) => ({
      ...p,
      learningFocus: p.learningFocus.includes(t)
        ? p.learningFocus.filter((x) => x !== t)
        : [...p.learningFocus, t],
    }))

  const generate = useCallback(async () => {
    setBuilding(true)
    setError(null)
    setCompletedCourseId(null)
    setCompletedModuleCount(0)
    setContentWarning(null)
    setBuildPct(0)
    setBuildLabel('Initializing…')

    const aud = state.audienceCustom || state.audienceType
    const tm = state.teamCustom || state.team
    const brief = [
      state.courseName && `Course: ${state.courseName}`,
      state.courseGoal && `Goal: ${state.courseGoal}`,
      state.expectations && `Expected outcomes: ${state.expectations}`,
      `Difficulty: ${state.difficulty}`,
      `Audience: ${aud}`,
      `Team: ${tm}`,
      `${state.numModules} modules · ${state.lessonsPerModule} lessons each · ${state.durationPerLesson} min/lesson`,
      state.learningFocus.length > 0 && `Topics: ${state.learningFocus.join(', ')}`,
      state.extraNotes && `Notes: ${state.extraNotes}`,
    ].filter(Boolean).join('\n')

    const fd = new FormData()
    fd.set('wizard_brief', brief)
    fd.set('outcome', state.courseGoal || state.courseName)
    fd.set('audience_type', aud)
    fd.set('team', tm)
    fd.set('extract_goals', JSON.stringify(state.learningFocus.slice(0, 8)))
    fd.set('audience', JSON.stringify([aud]))
    fd.set('pasted_text', state.extraNotes || '')
    fd.set('format', 'mixed')
    fd.set('library_audience', aud)
    fd.set('difficulty', state.difficulty)
    fd.set('expectations', state.expectations || state.courseGoal || '')

    try {
      const res = await postStartLibraryCourseJob(fd)
      if (res.data?.job_id) {
        setJobId(res.data.job_id)
      } else {
        throw new Error(res.error ?? 'Failed to start job')
      }
    } catch (e) {
      setBuilding(false)
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.')
    }
  }, [state])

  // Display labels for review
  const audienceLabel =
    state.audienceCustom || AUDIENCE_OPTIONS.find((o) => o.id === state.audienceType)?.label || state.audienceType
  const teamLabel =
    state.teamCustom || TEAM_OPTIONS.find((o) => o.id === state.team)?.label || state.team

  // ── Step content ─────────────────────────────────────────────────────────

  function renderStep() {
    if (completedCourseId) {
      return (
        <CourseGenerationComplete
          courseName={state.courseName.trim() || 'Your course'}
          moduleCount={completedModuleCount}
          warning={contentWarning}
          onOpenCourse={openCompletedCourse}
          onBackToLibrary={openLibraryCourses}
        />
      )
    }

    if (building) return <BuildingOverlay pct={buildPct} label={buildLabel} />

    if (step === 0) return (
      <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Who is this course for?"
          sub="The content adapts to the learner — new hires get full foundations, existing reps get targeted depth."
        />
        {AUDIENCE_OPTIONS.map((o) => (
          <AudienceCard
            key={o.id}
            option={o}
            selected={state.audienceType === o.id && !showCustomAudience}
            onClick={() => { upd('audienceType', o.id); setShowCustomAudience(false) }}
          />
        ))}
        {!showCustomAudience ? (
          <button
            type="button"
            onClick={() => { upd('audienceType', 'custom'); setShowCustomAudience(true) }}
            className="flex items-center gap-2 rounded-[var(--r-xl)] border border-dashed border-[color:var(--line2)] px-5 py-4 text-[13px] font-medium text-[color:var(--t3)] transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]"
          >
            <Plus className="size-4" aria-hidden />
            Add custom audience
          </button>
        ) : (
          <CustomInputCard
            label="Describe the audience"
            value={customAudienceText}
            onChange={setCustomAudienceText}
            placeholder="e.g. Part-time contractors new to SaaS sales…"
          />
        )}
      </div>
    )

    if (step === 1) return (
      <div className="flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Built for your sales team"
          sub="Courses use sales-specific scenarios, talk tracks, and objections from your Company DNA."
        />
        <div className="grid grid-cols-1 gap-3 sm:max-w-md">
          {TEAM_OPTIONS.map((o) => (
            <TeamCard
              key={o.id}
              option={o}
              selected={state.team === o.id}
              onClick={() => { upd('team', o.id); setShowCustomTeam(false) }}
            />
          ))}
        </div>
      </div>
    )

    if (step === 2) return (
      <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Name your course"
          sub="Give it a clear title and describe the outcome you want reps to achieve."
        />
        <div>
          <FieldLabel>Course name</FieldLabel>
          <input
            autoFocus
            value={state.courseName}
            onChange={(e) => upd('courseName', e.target.value)}
            placeholder={`e.g. ${dna?.company_name ? `${dna.company_name} ` : ''}${teamLabel || 'Sales'} Onboarding Sprint`}
            maxLength={120}
            className={fieldBase}
          />
        </div>
        <div>
          <FieldLabel>Primary goal</FieldLabel>
          <textarea
            value={state.courseGoal}
            onChange={(e) => upd('courseGoal', e.target.value)}
            placeholder="e.g. By the end, reps can run a confident discovery call, handle the top 3 objections, and close 20% faster…"
            maxLength={600}
            rows={3}
            className={cn(fieldBase, 'resize-none')}
          />
        </div>
        <div>
          <FieldLabel>Expected outcomes</FieldLabel>
          <textarea
            value={state.expectations}
            onChange={(e) => upd('expectations', e.target.value)}
            placeholder="What should reps be able to do on live calls after this course?"
            maxLength={600}
            rows={2}
            className={cn(fieldBase, 'resize-none')}
          />
        </div>
        <div>
          <FieldLabel>Difficulty & pace</FieldLabel>
          <div className="mt-2 flex flex-wrap gap-2">
            {(
              [
                { id: 'foundational', label: 'Foundational', desc: 'More guidance, simpler language' },
                { id: 'standard', label: 'Standard', desc: 'Balanced depth' },
                { id: 'advanced', label: 'Advanced', desc: 'Higher bar, more pushback' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => upd('difficulty', opt.id)}
                className={cn(
                  'rounded-[var(--r-lg)] border px-4 py-2.5 text-left transition-colors',
                  state.difficulty === opt.id
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)] hover:bg-[color:var(--s3)]',
                )}
              >
                <p className="text-[13px] font-semibold text-[color:var(--t1)]">{opt.label}</p>
                <p className="text-[11px] text-[color:var(--t3)]">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    )

    if (step === 3) return (
      <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Course scope"
          sub="Set the size and structure. You can edit individual modules after the course is created."
        />

        {/* Grouped counter card — all three rows share one border */}
        <div className="overflow-hidden rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <CounterRow
            label="Modules"
            hint="How many modules in this course?"
            value={state.numModules}
            min={1} max={8}
            unit=""
            onChange={(v) => upd('numModules', v)}
          />
          <CounterRow
            label="Lessons per module"
            hint="Number of lessons inside each module"
            value={state.lessonsPerModule}
            min={1} max={6}
            unit=""
            onChange={(v) => upd('lessonsPerModule', v)}
          />
          <CounterRow
            label="Minutes per lesson"
            hint="Estimated length of each lesson"
            value={state.durationPerLesson}
            min={5} max={30}
            unit="min"
            onChange={(v) => upd('durationPerLesson', v)}
            isLast
          />
        </div>

        {/* Summary row */}
        <div className="flex items-center gap-3 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <Sparkles className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
          <p className="text-[13px] text-[color:var(--t2)]">
            <span className="font-semibold text-[color:var(--t1)]">
              {state.numModules * state.lessonsPerModule} lessons
            </span>
            {' · ~'}
            <span className="font-semibold text-[color:var(--t1)]">
              {Math.round(state.numModules * state.lessonsPerModule * state.durationPerLesson / 60 * 10) / 10}h
            </span>
            {' of content · each module ends with guided practice and a voice readiness check'}
          </p>
        </div>
      </div>
    )

    if (step === 4) {
      const customTopics = state.learningFocus.filter((f) => !suggestions.includes(f))
      return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <StepHeading
            title="What should reps practice?"
            sub="Pick skill areas for lessons and roleplay drills. Your primary goal (previous step) is the outcome — these topics shape the scenarios and exercises."
          />

          {/* Topic chips — suggestions pre-selected, custom topics appended */}
          <div className="flex flex-col gap-3">
            {suggestions.length > 0 && (
              <div className="flex items-center gap-1.5 pb-0.5">
                <Sparkles className="size-3 text-[color:var(--blue)]" aria-hidden />
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">
                  Suggested from your Company DNA
                </span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <TopicPill
                  key={s}
                  label={s}
                  selected={state.learningFocus.includes(s)}
                  onToggle={() => toggleTopic(s)}
                />
              ))}
              {/* Custom topics inline — same row, visually distinct */}
              {customTopics.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => toggleTopic(f)}
                  className="flex items-center gap-1.5 rounded-full border border-[color:var(--blue)] bg-[color:var(--bt)] px-3.5 py-1.5 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:opacity-80"
                >
                  {f}
                  <X className="size-3 opacity-60" aria-hidden />
                </button>
              ))}
            </div>
          </div>

          {/* Divider */}
          <div className="border-t border-[color:var(--line)]" />

          {/* Add custom topic — inline pill-style input */}
          <div className="flex flex-col gap-2">
            <FieldLabel>Add a custom topic</FieldLabel>
            <div className="flex gap-2">
              <input
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && topicInput.trim().length >= 3) {
                    toggleTopic(topicInput.trim())
                    setTopicInput('')
                  }
                }}
                placeholder="e.g. Cold email frameworks, Discovery call structure…"
                maxLength={100}
                className={cn(fieldBase, 'flex-1')}
              />
              <button
                type="button"
                disabled={topicInput.trim().length < 3}
                onClick={() => {
                  if (topicInput.trim().length >= 3) {
                    toggleTopic(topicInput.trim())
                    setTopicInput('')
                  }
                }}
                className="flex items-center gap-1.5 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="size-4" aria-hidden />
                Add
              </button>
            </div>
          </div>

          {/* Notes — low-key, clearly optional */}
          <div className="flex flex-col gap-2">
            <FieldLabel>
              Additional notes{' '}
              <span className="font-normal text-[color:var(--t3)]">— optional</span>
            </FieldLabel>
            <textarea
              value={state.extraNotes}
              onChange={(e) => upd('extraNotes', e.target.value)}
              placeholder="Any must-cover scenarios, tone preferences, or edge cases to include…"
              maxLength={2000}
              rows={3}
              className={cn(fieldBase, 'resize-none')}
            />
          </div>
        </div>
      )
    }

    // Step 5 — Review
    return (
      <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Review your course"
          sub="Everything look good? Generate the course — or go back to edit any section."
        />

        <div className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5">
          <ReviewRow label="Audience" value={audienceLabel} onEdit={() => setStep(0)} />
          <ReviewRow label="Team" value={teamLabel} onEdit={() => setStep(1)} />
          <ReviewRow label="Course name" value={state.courseName} onEdit={() => setStep(2)} />
          <ReviewRow label="Goal" value={state.courseGoal} onEdit={() => setStep(2)} />
          <ReviewRow
            label="Scope"
            value={`${state.numModules} modules · ${state.lessonsPerModule} lessons each · ${state.durationPerLesson} min/lesson`}
            onEdit={() => setStep(3)}
          />
          <ReviewRow label="Practice topics" value={state.learningFocus.join(', ')} onEdit={() => setStep(4)} />
          {state.extraNotes && (
            <ReviewRow label="Extra notes" value={state.extraNotes} onEdit={() => setStep(4)} />
          )}
        </div>

        {dna && (
          <div className="flex items-start gap-3 rounded-[var(--r-xl)] border border-[color:var(--bb)] bg-[color:var(--bt)] p-4">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Lessons pull from your Company DNA — product, ICP, objections, competitors, and methodology — so content fits{' '}
              <span className="font-semibold text-[color:var(--t1)]">{dna.company_name}</span>.
            </p>
          </div>
        )}

        {error && (
          <div className="rounded-[var(--r-lg)] border border-[color:var(--rb,rgba(255,69,58,0.30))] bg-[color:var(--rt)] px-4 py-3 text-[13px] text-[color:var(--r)]">
            {error}
          </div>
        )}
      </div>
    )
  }

  // ── Layout ────────────────────────────────────────────────────────────────

  return (
    // Renders inside the workspace layout — app sidebar stays visible.
    // Header + scroll body + footer are siblings so the footer never overlays form fields
    // (sticky-in-scroll + wide max-width made the notes textarea read as sitting between Back / Continue).
    <div
      className="sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]"
      style={{ fontFamily: 'var(--font-inter, system-ui, sans-serif)' }}
    >
      {/* ── Page header ───────────────────────────────────────────────────── */}
      <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)] px-5 py-5 sm:px-8">
        <div className={cn('mx-auto flex w-full items-center justify-between gap-4', WORKSPACE_CONTENT_MAX)}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Back to Library"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Library
              </p>
              <h1 className="text-[18px] font-bold tracking-tight text-[color:var(--t1)]">
                Create course
              </h1>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-full border border-[color:var(--line2)] text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      {/* ── Scrollable body only (footer sits below, never overlaps fields) ─ */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('mx-auto w-full px-5 py-8 sm:px-8', WORKSPACE_CONTENT_MAX)}>
          {/* Step progress strip */}
          {!building && !completedCourseId && (
            <div className="mb-8">
              <StepStrip step={step} total={STEPS.length} />
            </div>
          )}

          {/* Step content card */}
          <div className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-8 sm:px-8">
            {renderStep()}
          </div>
        </div>
      </div>

      {/* ── Footer bar (sibling of scroll region, not sticky-over-content) ─ */}
      {!building && !completedCourseId && (
        <footer className="shrink-0 border-t border-[color:var(--line)] bg-[color:var(--bg)] py-4">
          <div
            className={cn(
              'mx-auto flex w-full items-center justify-between gap-4 px-5 sm:px-8',
              WORKSPACE_CONTENT_MAX,
            )}
          >
            <button
              type="button"
              onClick={step === 0 ? onClose : () => setStep((s) => Math.max(0, s - 1) as WizardStep)}
              className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
              {step === 0 ? 'Cancel' : 'Back'}
            </button>

            {step < 5 ? (
              <button
                type="button"
                disabled={!canProceed()}
                onClick={advance}
                className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue
                <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void generate()}
                className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_16px_rgba(79,142,247,0.28)] transition-all hover:bg-[color:var(--blue-h)] hover:shadow-[0_4px_20px_rgba(79,142,247,0.38)]"
              >
                <Sparkles className="size-4" aria-hidden />
                Generate course
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}
