'use client'

/**
 * CourseCreationWizard — renders inside the normal workspace layout.
 * App sidebar remains visible. Steps shown via a horizontal top progress strip.
 * All colours from app CSS tokens (var(--bg), var(--s1)…) to match workspace theme.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Dna,
  Layers,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import {
  postLibraryCourseImproveField,
  postLibraryCoursePlanOutline,
  postLibraryCoursePreviewLessons,
  postLibraryCourseSuggestDetails,
  postStartLibraryCourseJob,
  type LibraryCoursePlanOutlineWire,
  type LibraryCourseSuggestDetailsWire,
} from '@/lib/api/companyDna'
import {
  LessonPlanEditor,
  LessonPlanPreviewBar,
  cleanLessonPlan,
} from '@/components/library/module-create/LessonPlanEditor'
import { authFetch } from '@/lib/api/authFetch'
import { typeTextIntoField } from '@/lib/library/typeTextIntoField'
import { fetchLibraryCourseById, verifyLibraryCourseExists } from '@/lib/library/fetchLibraryCourseById'
import {
  ensureNewHireProgram,
  patchLibraryCourseTitle,
} from '@/lib/library/ensureNewHireProgram'
import {
  courseCanOpenFromGeneration,
  courseGenerationOutcome,
  type CourseGenerationOutcome,
} from '@/lib/library/courseGenerationOutcome'
import {
  clearLibraryCourseJob,
  saveLibraryCourseJob,
} from '@/lib/library/libraryCourseGenerationJob'
import { CreateCourseComposerField } from '@/components/library/module-create/CreateCourseComposerField'
import { linkVisualAsset } from '@/features/visual-learning/api'
import { VisualAssetsPanel } from '@/features/visual-learning/admin/VisualAssetsPanel'
import {
  AudienceExtraContext,
  mergeAudienceContextIntoNotes,
  type AudienceContextAttachment,
} from '@/components/library/module-create/AudienceExtraContext'
import { audienceAutofillSeed } from '@/lib/library/audienceWizardAutofill'
import type { LibraryCourseJobStatusWire } from '@/types/companyDna'
import {
  ProgressLoadingState,
  formatEtaFromJobProgress,
  formatEtaSeconds,
  useEtaCountdown,
  useSimulatedProgress,
} from '@/components/ui/progress-loading-state'
import {
  customScopeLabel,
  CUSTOM_COURSE_DEFAULT_MODULE_COUNT,
  CUSTOM_COURSE_MAX_MODULE_COUNT,
  isBrandNewHireAudience,
  NEW_HIRE_EXTENDED_MODULE_COUNT,
  NEW_HIRE_SCOPE_ADJUSTMENTS,
  NEW_HIRE_STANDARD_LESSONS_PER_MODULE,
  NEW_HIRE_STANDARD_MINUTES_PER_LESSON,
  STANDARD_NEW_HIRE_MODULE_COUNT,
  standardNewHireScopeLabel,
  type NewHireScopeAdjustmentId,
  type NewHireScopeMode,
} from '@/lib/library/newHireCourseWizard'
import {
  clearCourseWizardDraft,
  loadCourseWizardDraft,
  saveCourseWizardDraft,
} from '@/lib/library/courseWizardDraft'
import type { CompanyDnaWire } from '@/types/companyDna'
import { useLibraryCourseJobPoll } from '@/lib/library/useLibraryCourseJobPoll'
import { humanizeCourseGenerationError } from '@/lib/library/courseGenerationErrors'
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession'
import { normalizeLibraryAudienceTag } from '@/lib/library/libraryAudienceLabels'
import {
  libraryJobActiveStepIndex,
  stepsForBuildMode,
  type CourseBuildChecklistMode,
} from '@/lib/library/courseBuildChecklist'

// ─── Types ────────────────────────────────────────────────────────────────────

export type WizardStep = 0 | 1 | 2 | 3 | 4

const TOPIC_SELECT_MIN = 1
const TOPIC_SELECT_MAX = 5

type GenerateFormat = 'quiz' | 'roleplay' | 'drill' | 'all'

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
  /** Requested practice flow inputs (threaded into the generation brief). */
  sellingSituations: string[]
  skillFocus: string[]
  successWeak: string
  successStrong: string
  generateFormat: GenerateFormat
  /** Company context Q&A (optional — supplements Company Information). */
  ctxProduct: string
  ctxProspect: string
  ctxObjections: string
  ctxPhrases: string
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
  numModules: STANDARD_NEW_HIRE_MODULE_COUNT,
  lessonsPerModule: NEW_HIRE_STANDARD_LESSONS_PER_MODULE,
  durationPerLesson: NEW_HIRE_STANDARD_MINUTES_PER_LESSON,
  learningFocus: [],
  extraNotes: '',
  sellingSituations: [],
  skillFocus: [],
  successWeak: '',
  successStrong: '',
  generateFormat: 'all',
  ctxProduct: '',
  ctxProspect: '',
  ctxObjections: '',
  ctxPhrases: '',
}

/** Practice scenario types reps can drill (threaded into the generation brief). */
const SELLING_SITUATIONS = [
  'Discovery call',
  'Pricing objection',
  'Competitor comparison',
  'Follow up after demo',
  'Closing conversation',
  'Company information',
]

/** Skills a lesson can target. */
const SKILL_FOCUS_OPTIONS = [
  'Discovery',
  'Objection handling',
  'Pricing defense',
  'Product knowledge',
  'Closing',
  'Follow up',
  'Confidence',
  'Active listening',
]

const FORMAT_OPTIONS: { id: GenerateFormat; label: string; desc: string }[] = [
  { id: 'quiz', label: 'Quiz', desc: 'Knowledge checks' },
  { id: 'roleplay', label: 'Practice', desc: 'Live voice practice' },
  { id: 'drill', label: 'Written drill', desc: 'Typed responses' },
  { id: 'all', label: 'All of them', desc: 'Knowledge check, practice, and written drill' },
]

const STEPS = [
  { short: 'Audience', full: 'Who is this for?' },
  { short: 'Details', full: 'Name & goal' },
  { short: 'Length', full: 'Training scope' },
  { short: 'Topics', full: 'Practice topics' },
  { short: 'Structure', full: 'Plan & generate' },
]

const AUDIENCE_OPTIONS = [
  {
    id: 'new_hire',
    label: 'New hire',
    desc: 'Brand new to the company and the role. Needs complete onboarding from day one.',
    tag: 'Foundations + culture',
    icon: '🌱',
  },
  {
    id: 'experienced_new_hire',
    label: 'Experienced new hire',
    desc: 'Industry veteran joining this company. Skip generic basics, go straight to company depth.',
    tag: 'Company-specific',
    icon: '⚡',
  },
  {
    id: 'existing_employee',
    label: 'Existing employee',
    desc: 'Already on the team. Needs upskilling, a new product, or a role transition.',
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

/** Topic / situation / skill options generated for a course the admin named themselves. */
type SubjectSuggestions = {
  courseName: string
  topics: string[]
  sellingSituations: string[]
  skillFocus: string[]
}

const EMPTY_SUBJECT_SUGGESTIONS: LibraryCourseSuggestDetailsWire = {
  goal: '',
  expectations: '',
  selling_situations: [],
  skill_focus: [],
  topics: [],
}

// ─── DNA topic suggestions ────────────────────────────────────────────────────

/**
 * Returns short, fixed-label chips derived from which Company Information fields are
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

function StepStrip({
  step,
  missingRequired,
  onSelect,
}: {
  step: number
  missingRequired: boolean[]
  onSelect: (index: number) => void
}) {
  return (
    <nav aria-label="Create course steps">
      <ol className="flex w-full items-end gap-1 overflow-x-auto">
        {STEPS.map((s, i) => {
          const done = i < step
          const active = i === step
          const missing = missingRequired[i]
          const clickable = done
          return (
            <li key={s.short} className="min-w-0 flex-1">
              <button
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelect(i)}
                className={cn(
                  'relative flex w-full items-center justify-center gap-1.5 px-1 pb-2.5 pt-1 text-sn-sm transition-colors',
                  active
                    ? 'font-semibold text-[color:var(--t1)]'
                    : done
                      ? 'font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)]'
                      : 'font-medium text-[color:var(--t3)]',
                  clickable && 'cursor-pointer',
                  !clickable && 'cursor-default',
                )}
              >
                {done ? <Check className="size-3.5 shrink-0 text-[color:var(--blue)]" aria-hidden /> : null}
                {missing ? (
                  <span
                    className="size-1.5 shrink-0 rounded-full bg-[color:var(--a)]"
                    aria-label="Required field missing"
                  />
                ) : null}
                <span className="truncate">{s.short}</span>
                {active ? (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[color:var(--blue)]" aria-hidden />
                ) : (
                  <span className="absolute inset-x-0 bottom-0 h-px bg-[color:var(--line2)]" aria-hidden />
                )}
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

// ─── Scope adjustment card (standard Sales Ramp → custom) ─────────────────────

function ScopeAdjustmentCard({
  option,
  onSelect,
}: {
  option: (typeof NEW_HIRE_SCOPE_ADJUSTMENTS)[number]
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-start justify-between gap-3 rounded-lg border border-[color:var(--line2)] px-4 py-3 text-left transition-colors hover:bg-[color:var(--s2)]"
    >
      <div className="min-w-0">
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">{option.label}</p>
        <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">{option.description.replace(/ — /g, '. ')}</p>
      </div>
      <span
        className="mt-0.5 flex shrink-0 items-center gap-1.5 text-sn-xs text-[color:var(--t3)]"
        aria-label={`${option.beforeLabel} becomes ${option.afterLabel}`}
      >
        <span>{option.afterLabel.replace(/–/g, ' to ')}</span>
        <ArrowRight className="size-3 shrink-0" aria-hidden />
      </span>
    </button>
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
      role="radio"
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        'flex w-full items-start gap-4 rounded-[var(--r-xl)] border p-5 text-left transition-all duration-150',
        selected
          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] shadow-[0_0_0_1px_var(--blue)]'
          : 'border-[color:var(--line2)] bg-[color:var(--s2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)]',
      )}
    >
      <span className="mt-0.5 text-2xl leading-none" aria-hidden>
        {option.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sn-base font-semibold text-[color:var(--t1)]">{option.label}</span>
          <span className="rounded-full bg-[color:var(--bt)] px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wider text-[color:var(--blue)]">
            {option.tag}
          </span>
        </div>
        <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">{option.desc}</p>
      </div>
      {selected ? (
        <span className="ml-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-[color:var(--blue)]">
          <Check className="size-3 text-white" aria-hidden />
        </span>
      ) : null}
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
        <p className={cn('text-sn-sm font-semibold', selected ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]')}>
          {option.label}
        </p>
        <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{option.desc}</p>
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
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  unit: string
  isLast?: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-6 py-1">
      <div className="min-w-0">
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">{label}</p>
        {hint ? <p className="mt-0.5 text-sn-xs text-[color:var(--t3)]">{hint}</p> : null}
      </div>
      <div className="flex h-9 w-[148px] shrink-0 overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]">
        <button
          type="button"
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          onClick={() => onChange(Math.max(min, value - 1))}
          className="flex h-full w-9 shrink-0 items-center justify-center text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          −
        </button>
        <span className="flex min-w-0 flex-1 items-center justify-center text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">
          {value}
          {unit ? <span className="ml-1 font-normal text-[color:var(--t3)]">{unit}</span> : null}
        </span>
        <button
          type="button"
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          onClick={() => onChange(Math.min(max, value + 1))}
          className="flex h-full w-9 shrink-0 items-center justify-center text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-30"
        >
          +
        </button>
      </div>
    </div>
  )
}

// ─── Building overlay ─────────────────────────────────────────────────────────

function BuildingOverlay({
  pct,
  label,
  title = 'Building your course…',
  checklistMode,
  activeChecklistIndex,
  etaLabel,
  connectionHint,
  stallHint,
}: {
  pct: number
  label: string
  title?: string
  checklistMode: CourseBuildChecklistMode
  activeChecklistIndex: number
  etaLabel?: string | null
  connectionHint?: string | null
  stallHint?: string | null
}) {
  return (
    <div className="flex flex-1 flex-col">
      <ProgressLoadingState
        title={title}
        label={label}
        pct={pct}
        className="flex-1 py-16 sm:py-24"
        centerIcon={Layers}
        checklistSteps={stepsForBuildMode(checklistMode)}
        activeChecklistIndex={activeChecklistIndex}
        etaLabel={etaLabel}
      />
      {connectionHint ? (
        <p className="mx-auto max-w-md px-4 pb-8 text-center text-sn-sm text-[color:var(--a)]">
          {connectionHint}
        </p>
      ) : null}
      {stallHint ? (
        <p className="mx-auto max-w-md px-4 pb-8 text-center text-sn-sm text-[color:var(--t2)]">
          {stallHint}
        </p>
      ) : null}
    </div>
  )
}

function PlanningCurriculumPanel({ active }: { active: boolean }) {
  const pct = useSimulatedProgress(active, 90)
  const etaSec = useEtaCountdown(active, 55)
  const phase =
    pct < 30 ? 0 : pct < 60 ? 1 : 2
  const phases = [
    'Reading Company Information and your brief',
    'Sequencing modules and lesson topics',
    'Checking length, format, and practice mix',
  ] as const

  if (!active) return null

  const value = Math.max(0, Math.min(100, Math.round(pct)))
  const ring = 2 * Math.PI * 36

  return (
    <div
      className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-5 py-6 sm:px-8"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={`Planning curriculum ${value}%`}
    >
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-6">
        <div className="relative flex size-20 shrink-0 items-center justify-center">
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 80 80" aria-hidden>
            <circle cx="40" cy="40" r="36" fill="none" stroke="var(--line2)" strokeWidth="5" />
            <circle
              cx="40"
              cy="40"
              r="36"
              fill="none"
              stroke="var(--blue)"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={`${ring}`}
              strokeDashoffset={`${ring * (1 - value / 100)}`}
              className="transition-all duration-700 ease-out"
            />
          </svg>
          <Layers className="size-7 text-[color:var(--blue)]" strokeWidth={1.5} aria-hidden />
        </div>

        <div className="min-w-0 flex-1 text-center sm:text-left">
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)]">
              Planning your curriculum
            </p>
            <span className="inline-flex items-center rounded-full bg-[color:var(--s1)] px-2.5 py-1 text-sn-xs font-medium tabular-nums text-[color:var(--t2)] shadow-[inset_0_0_0_1px_var(--line2)]">
              {formatEtaSeconds(etaSec)}
            </span>
          </div>
          <p className="mt-1.5 text-sn-sm text-[color:var(--t2)]">{phases[phase]}</p>

          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[color:var(--line2)]">
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-700 ease-out"
              style={{ width: `${value}%` }}
            />
          </div>
          <p className="mt-1.5 text-sn-xs tabular-nums text-[color:var(--t3)]">{value}%</p>

          <ol className="mt-4 space-y-1.5 text-left">
            {phases.map((p, i) => (
              <li
                key={p}
                className={cn(
                  'flex items-center gap-2 text-sn-xs',
                  i < phase && 'text-[color:var(--t3)]',
                  i === phase && 'font-medium text-[color:var(--t1)]',
                  i > phase && 'text-[color:var(--t3)]/70',
                )}
              >
                <span
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold',
                    i < phase && 'bg-[color:var(--blue)] text-white',
                    i === phase && 'bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)] text-[color:var(--blue)]',
                    i > phase && 'bg-[color:var(--s3)] text-[color:var(--t3)]',
                  )}
                  aria-hidden
                >
                  {i < phase ? '✓' : i + 1}
                </span>
                {p}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function StructureMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 rounded-lg bg-[color:var(--s1)] px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--line2)]">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
        {label}
      </p>
      <p className="mt-0.5 truncate text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">
        {value}
      </p>
    </div>
  )
}

const STRUCTURE_INPUT =
  'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:color-mix(in_oklab,var(--blue)_45%,var(--line2))] focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]'

function recomputePlanCounts(
  outline: LibraryCoursePlanOutlineWire,
  format: GenerateFormat,
): LibraryCoursePlanOutlineWire {
  const modules = outline.modules ?? []
  const module_count = modules.length
  const lesson_count = modules.reduce((n, m) => n + (m.lessons?.length ?? 0), 0)
  let quiz_count = 0
  let cert_count = 0
  if (format === 'quiz') quiz_count = module_count
  else if (format === 'roleplay') cert_count = module_count
  else if (format === 'all') {
    quiz_count = module_count
    cert_count = module_count
  }
  return {
    ...outline,
    modules,
    module_count,
    lesson_count,
    quiz_count,
    cert_count,
    course_count: 1,
  }
}

function blankLesson(order: number, durationMinutes = 8) {
  return {
    title: '',
    type: 'reading',
    duration_minutes: durationMinutes,
    order,
  }
}

function blankModule(index: number, lessonsPer = 3, durationMinutes = 8) {
  return {
    title: `Module ${index + 1}`,
    description: '',
    lessons: Array.from({ length: Math.max(1, lessonsPer) }, (_, i) =>
      blankLesson(i, durationMinutes),
    ),
  }
}

const OUTCOME_COPY: Record<
  CourseGenerationOutcome,
  { eyebrow: string; title: string; body: (name: string, mc: number, ml: number) => string }
> = {
  success: {
    eyebrow: 'Done',
    title: 'Course generation complete',
    body: (name, mc) =>
      `“${name}” is ready with ${mc} draft module${mc === 1 ? '' : 's'} and lesson content.`,
  },
  not_created: {
    eyebrow: 'Not created',
    title: 'Course was not saved',
    body: () => 'We could not save modules for this course. Nothing was added to your library.',
  },
  no_lessons: {
    eyebrow: 'Needs attention',
    title: 'Outline saved — lessons missing',
    body: (name, mc) =>
      `“${name}” has ${mc} module outline${mc === 1 ? '' : 's'}, but no lesson content was generated yet.`,
  },
  partial: {
    eyebrow: 'Needs attention',
    title: 'Course saved — some lessons missing',
    body: (name, mc, ml) =>
      `“${name}” has ${mc} modules; ${ml} have lesson content so far.`,
  },
}

function CourseGenerationFailed({
  message,
  onBackToCourses,
  onTryAgain,
}: {
  message: string
  onBackToCourses: () => void
  onTryAgain: () => void
}) {
  return (
    <div className="flex flex-col items-center gap-8 py-12 text-center animate-in fade-in duration-300">
      <div className="flex size-20 items-center justify-center rounded-full bg-[color:var(--rt)] ring-4 ring-[color:var(--rb,rgba(255,69,58,0.25))]">
        <AlertTriangle className="size-10 text-[color:var(--r)]" strokeWidth={2.5} aria-hidden />
      </div>
      <div className="max-w-lg space-y-2">
        <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--r)]">
          Generation failed
        </p>
        <h2 className="text-sn-xl font-semibold tracking-tight text-[color:var(--t1)]">
          We couldn&apos;t finish your course
        </h2>
        <p className="text-left text-sn-base leading-relaxed text-[color:var(--t2)]">{message}</p>
      </div>
      <div className="flex w-full max-w-lg flex-col gap-3 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={onBackToCourses}
          className="flex flex-1 items-center justify-center rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-3 text-sn-base font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Back to courses
        </button>
        <button
          type="button"
          onClick={onTryAgain}
          className="flex flex-1 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3 text-sn-base font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
        >
          Try again
        </button>
      </div>
    </div>
  )
}

function CourseGenerationComplete({
  courseName,
  moduleCount,
  modulesWithLessons,
  warning,
  canOpenCourse,
  openingCourse,
  onOpenCourse,
  onBackToLibrary,
}: {
  courseName: string
  moduleCount: number
  modulesWithLessons: number
  warning?: string | null
  canOpenCourse: boolean
  openingCourse?: boolean
  onOpenCourse: () => void
  onBackToLibrary: () => void
}) {
  const outcome = courseGenerationOutcome(moduleCount, modulesWithLessons, warning)
  const isSuccess = outcome === 'success'
  const copy = OUTCOME_COPY[outcome]

  return (
    <div className="flex flex-col items-center gap-8 py-10 text-center animate-in fade-in duration-300">
      <div
        className={cn(
          'flex size-20 items-center justify-center rounded-full ring-4',
          isSuccess
            ? 'bg-[color:var(--bt)] ring-[color:var(--bb)]'
            : 'bg-[color:var(--rt)] ring-[color:var(--rb,rgba(255,69,58,0.25))]',
        )}
      >
        {isSuccess ? (
          <Check className="size-10 text-[color:var(--blue)]" strokeWidth={2.5} aria-hidden />
        ) : (
          <AlertTriangle className="size-10 text-[color:var(--r)]" strokeWidth={2.5} aria-hidden />
        )}
      </div>
      <div className="max-w-md space-y-2">
        <p
          className={cn(
            'text-sn-xs font-semibold uppercase tracking-[0.12em]',
            isSuccess ? 'text-[color:var(--blue)]' : 'text-[color:var(--r)]',
          )}
        >
          {copy.eyebrow}
        </p>
        <h2 className="text-sn-xl font-semibold tracking-tight text-[color:var(--t1)]">{copy.title}</h2>
        <p className="text-sn-base leading-relaxed text-[color:var(--t2)]">
          {copy.body(courseName, moduleCount, modulesWithLessons)}
        </p>
      </div>
      {warning ? (
        <div className="w-full max-w-lg rounded-[var(--r-lg)] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 text-left text-sn-sm leading-relaxed text-[color:var(--t2)]">
          {warning}
        </div>
      ) : null}
      <div className="flex w-full max-w-lg flex-col gap-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          {canOpenCourse ? (
            <button
              type="button"
              disabled={openingCourse}
              onClick={onOpenCourse}
              className="flex flex-1 items-center justify-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-3 text-sn-base font-semibold text-white shadow-[0_4px_16px_rgba(79,142,247,0.28)] transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-wait disabled:opacity-70"
            >
              {openingCourse ? 'Opening course…' : 'Open course'}
              {!openingCourse ? <ArrowRight className="size-4" aria-hidden /> : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onBackToLibrary}
            className={cn(
              'flex flex-1 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3 text-sn-base font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
              !canOpenCourse && 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] hover:text-white',
            )}
          >
            {canOpenCourse ? 'Back to library' : 'Go to library'}
          </button>
        </div>
        {canOpenCourse && !isSuccess ? (
          <p className="text-center text-sn-xs leading-relaxed text-[color:var(--t3)]">
            Open the course to generate lessons on empty modules. Regenerate is available inside the course editor.
          </p>
        ) : null}
      </div>
    </div>
  )
}

// ─── Shared input / textarea ──────────────────────────────────────────────────

const fieldBase =
  'w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-sn-sm text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]'

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-sn-xs font-semibold uppercase tracking-widest text-[color:var(--t3)]">
      {children}
    </p>
  )
}

function FieldMeta({
  label,
  hint,
}: {
  label: string
  hint?: string
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <p className="text-sn-sm font-medium text-[color:var(--t1)]">{label}</p>
      {hint ? (
        <span
          className={cn(
            'shrink-0 text-sn-xs tabular-nums',
            hint === 'Required' ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
          )}
        >
          {hint}
        </span>
      ) : null}
    </div>
  )
}

// ─── Step heading ─────────────────────────────────────────────────────────────

function StepHeading({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-2">
      <h2 className="text-sn-xl font-bold tracking-tight text-[color:var(--t1)]">{title}</h2>
      {sub ? <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{sub}</p> : null}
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

/** Multi-select chips with dashed + for custom values. */
function ChipSelectWithCustom({
  options,
  selected,
  onToggle,
  onAddCustom,
  addLabel,
}: {
  options: string[]
  selected: string[]
  onToggle: (v: string) => void
  onAddCustom: (v: string) => void
  addLabel: string
}) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const allOptions = useMemo(() => {
    const extra = selected.filter((s) => !options.includes(s))
    return [...options, ...extra]
  }, [options, selected])

  const commit = () => {
    const t = draft.trim()
    if (!t) {
      setAdding(false)
      setDraft('')
      return
    }
    onAddCustom(t)
    setDraft('')
    setAdding(false)
  }

  return (
    <div className="flex flex-wrap gap-2">
      {allOptions.map((s) => {
        const on = selected.includes(s)
        return (
          <button
            key={s}
            type="button"
            onClick={() => onToggle(s)}
            className={cn(
              'rounded-lg border px-3 py-1.5 text-sn-xs font-medium transition-colors',
              on
                ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] text-[color:var(--t2)] hover:bg-[color:var(--s2)]',
            )}
          >
            {s}
          </button>
        )
      })}
      {adding ? (
        <div className="flex items-center gap-1.5">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 80))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              }
              if (e.key === 'Escape') {
                setAdding(false)
                setDraft('')
              }
            }}
            placeholder={addLabel}
            className="h-8 w-[10rem] rounded-lg border border-[color:var(--blue)] bg-[color:var(--s1)] px-2 text-sn-xs text-[color:var(--t1)] outline-none"
          />
          <button
            type="button"
            onClick={commit}
            className="rounded-lg bg-[color:var(--blue)] px-2.5 py-1.5 text-sn-xs font-medium text-white"
          >
            Add
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t3)] transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]"
          aria-label={addLabel}
        >
          <Plus className="size-3.5" aria-hidden />
          Custom
        </button>
      )}
    </div>
  )
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

function suggestedCourseName(companyName: string | undefined, audienceType: string, audienceCustom: string): string {
  const company = companyName?.trim()
  if (audienceType === 'new_hire' && !audienceCustom.trim()) {
    return company ? `${company} New Hire Onboarding` : 'New Hire Onboarding'
  }
  if (audienceType === 'experienced_new_hire') {
    return company ? `${company} Experienced Hire Ramp` : 'Experienced Hire Ramp'
  }
  if (audienceType === 'existing_employee') {
    return company ? `${company} Upskill Course` : 'Team Upskill Course'
  }
  if (audienceCustom.trim()) {
    return company ? `${company}: ${audienceCustom.trim().slice(0, 48)}` : audienceCustom.trim().slice(0, 80)
  }
  return company ? `${company} Sales Training` : 'Sales Training Course'
}

function readOnboardingRagSessionId(): string | null {
  try {
    return getOnboardingRagSessionId()
  } catch {
    return null
  }
}

function applyCustomCourseDefaults(setState: Dispatch<SetStateAction<WizardState>>) {
  setState((p) => ({
    ...p,
    numModules: CUSTOM_COURSE_DEFAULT_MODULE_COUNT,
    lessonsPerModule: NEW_HIRE_STANDARD_LESSONS_PER_MODULE,
    durationPerLesson: NEW_HIRE_STANDARD_MINUTES_PER_LESSON,
  }))
}

function applyStandardNewHireDefaults(
  setState: Dispatch<SetStateAction<WizardState>>,
  _companyName?: string,
) {
  setState((p) => ({
    ...p,
    audienceType: 'new_hire',
    team: 'sales',
    numModules: STANDARD_NEW_HIRE_MODULE_COUNT,
    lessonsPerModule: NEW_HIRE_STANDARD_LESSONS_PER_MODULE,
    durationPerLesson: NEW_HIRE_STANDARD_MINUTES_PER_LESSON,
    courseName: p.courseName,
    courseGoal:
      p.courseGoal.trim() ||
      'Ramp new hires from Company Information through live call readiness with voice checks on every module.',
    expectations:
      p.expectations.trim() ||
      'Run discovery and handle top objections on live calls without manager support.',
  }))
}

function ensureCourseNameForReview(
  setState: Dispatch<SetStateAction<WizardState>>,
  companyName?: string,
) {
  setState((p) => {
    if (p.courseName.trim().length >= 3) return p
    return {
      ...p,
      courseName: suggestedCourseName(companyName, p.audienceType, p.audienceCustom),
    }
  })
}

export function CourseCreationWizard({
  onClose,
  initialAudience,
}: {
  onClose: () => void
  /** e.g. `new_hire` from `/library/new?cohort=new_hire` */
  initialAudience?: string | null
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [step, setStep] = useState<WizardStep>(0)
  const [visualAssetIds, setVisualAssetIds] = useState<string[]>([])
  const [state, setState] = useState<WizardState>(INITIAL)
  const [customAudienceText, setCustomAudienceText] = useState('')
  const [showCustomAudience, setShowCustomAudience] = useState(false)
  const [topicInput, setTopicInput] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildPct, setBuildPct] = useState(0)
  const [buildLabel, setBuildLabel] = useState('Starting…')
  const [pollConnectionLost, setPollConnectionLost] = useState(false)
  const [buildStallHint, setBuildStallHint] = useState<string | null>(null)
  const [buildChecklistMode, setBuildChecklistMode] = useState<CourseBuildChecklistMode>('library')
  const [buildChecklistIndex, setBuildChecklistIndex] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [fatalGenerationError, setFatalGenerationError] = useState<string | null>(null)
  const [completedCourseId, setCompletedCourseId] = useState<string | null>(null)
  const [completedCourseResolved, setCompletedCourseResolved] = useState(false)
  const [completedModuleCount, setCompletedModuleCount] = useState(0)
  const [completedModulesWithLessons, setCompletedModulesWithLessons] = useState(0)
  const [contentWarning, setContentWarning] = useState<string | null>(null)
  const [openingCourse, setOpeningCourse] = useState(false)
  const [buildingTitle, setBuildingTitle] = useState('Building your course…')
  const [newHireScopeMode, setNewHireScopeMode] = useState<NewHireScopeMode>('standard')
  const scrollRef = useRef<HTMLDivElement>(null)
  const draftRestored = useRef(false)
  const onboardingKickoffRef = useRef(false)
  const [onboardingRampNote, setOnboardingRampNote] = useState<string | null>(null)
  const [improvingField, setImprovingField] = useState<'goal' | 'expectations' | 'notes' | null>(null)
  const [improveError, setImproveError] = useState<string | null>(null)
  const [typingBusy, setTypingBusy] = useState(false)
  const [goalUserTouched, setGoalUserTouched] = useState(false)
  const [outcomesUserTouched, setOutcomesUserTouched] = useState(false)
  const [topicsUserTouched, setTopicsUserTouched] = useState(false)
  const [chipsUserTouched, setChipsUserTouched] = useState(false)
  const [subjectSuggestions, setSubjectSuggestions] = useState<SubjectSuggestions | null>(null)
  const [planOutline, setPlanOutline] = useState<LibraryCoursePlanOutlineWire | null>(null)
  const [planFingerprint, setPlanFingerprint] = useState<string | null>(null)
  const [planning, setPlanning] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [openModuleIdx, setOpenModuleIdx] = useState<number | null>(0)
  const [audienceAttachments, setAudienceAttachments] = useState<AudienceContextAttachment[]>([])
  const [autofillingFromAudience, setAutofillingFromAudience] = useState(false)
  const autofillAbortRef = useRef<AbortController | null>(null)
  const typeAbortRef = useRef<AbortController | null>(null)
  const lastAutofillNameRef = useRef('')
  const audienceAutofilledRef = useRef(false)
  const genStartedAtRef = useRef<number | null>(null)

  const notesWithAudienceContext = useMemo(
    () => mergeAudienceContextIntoNotes(state.extraNotes, audienceAttachments),
    [state.extraNotes, audienceAttachments],
  )

  const genEtaEstimateSec = Math.min(240, Math.max(75, state.numModules * 18))
  const genEtaCountdown = useEtaCountdown(building && !completedCourseId && buildPct < 10, genEtaEstimateSec)
  const genEtaLabel =
    building && buildPct > 0
      ? formatEtaFromJobProgress(buildPct, genEtaEstimateSec)
      : formatEtaSeconds(genEtaCountdown)

  const skipDraftRestore = useMemo(() => {
    const cohort = searchParams.get('cohort') ?? searchParams.get('audience') ?? initialAudience
    return cohort === 'new_hire' || searchParams.get('from') === 'onboarding'
  }, [searchParams, initialAudience])

  const handleClose = useCallback(() => {
    clearCourseWizardDraft()
    onClose()
  }, [onClose])

  useEffect(() => {
    if (draftRestored.current || skipDraftRestore) return
    draftRestored.current = true
    const draft = loadCourseWizardDraft()
    if (!draft) return
    setStep(draft.step)
    setState(draft.state)
    lastAutofillNameRef.current = draft.state.courseName.trim()
    if (draft.state.courseGoal.trim()) setGoalUserTouched(true)
    if (draft.state.expectations.trim()) setOutcomesUserTouched(true)
    if (draft.state.learningFocus.length) setTopicsUserTouched(true)
    if (draft.state.sellingSituations.length || draft.state.skillFocus.length) setChipsUserTouched(true)
    setCustomAudienceText(draft.customAudienceText)
    setShowCustomAudience(draft.showCustomAudience)
    setNewHireScopeMode(draft.newHireScopeMode)
  }, [skipDraftRestore])

  useEffect(() => {
    if (building || completedCourseId || fatalGenerationError) return
    saveCourseWizardDraft({
      step,
      state,
      customAudienceText,
      showCustomAudience,
      newHireScopeMode,
    })
  }, [
    step,
    state,
    customAudienceText,
    showCustomAudience,
    newHireScopeMode,
    building,
    completedCourseId,
    fatalGenerationError,
  ])

  const applyNewHireScopeAdjustment = useCallback((id: NewHireScopeAdjustmentId) => {
    const option = NEW_HIRE_SCOPE_ADJUSTMENTS.find((o) => o.id === id)
    if (!option) return
    setNewHireScopeMode('custom')
    if (option.targetModules != null) {
      setState((p) => ({ ...p, numModules: option.targetModules! }))
    }
  }, [])

  const brandNewHire = isBrandNewHireAudience(state.audienceType, state.audienceCustom)
  const useStandardNewHireProgram = brandNewHire && newHireScopeMode === 'standard'

  const { data: dna } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  })
  const suggestions = buildSuggestions(dna)

  // A course the admin named themselves (not the audience default like "Acme New Hire Onboarding")
  // gets topics / situations / skills generated for its subject instead of the sales presets.
  const defaultCourseNames = useMemo(
    () =>
      [dna?.company_name, undefined].map((c) =>
        suggestedCourseName(c, state.audienceType, state.audienceCustom).trim().toLowerCase(),
      ),
    [dna?.company_name, state.audienceType, state.audienceCustom],
  )
  const isSubjectCourseName = useCallback(
    (name: string) => {
      const n = name.trim().toLowerCase()
      return n.length >= 3 && !defaultCourseNames.includes(n)
    },
    [defaultCourseNames],
  )
  const subjectCourse = isSubjectCourseName(state.courseName)
  const activeSubject =
    subjectCourse && subjectSuggestions?.courseName === state.courseName.trim() ? subjectSuggestions : null
  const topicOptions = activeSubject?.topics.length ? activeSubject.topics : subjectCourse ? [] : suggestions
  const sellingOptions = activeSubject?.sellingSituations.length
    ? activeSubject.sellingSituations
    : SELLING_SITUATIONS
  const skillOptions = activeSubject?.skillFocus.length ? activeSubject.skillFocus : SKILL_FOCUS_OPTIONS

  // Seed practice topics from Company Information when the user reaches the topics step
  useEffect(() => {
    if (step !== 3 || subjectCourse) return
    setState((p) => {
      if (p.learningFocus.length > 0) return p
      const seed = suggestions.slice(0, Math.min(3, TOPIC_SELECT_MAX))
      if (!seed.length) return p
      return { ...p, learningFocus: seed }
    })
  }, [step, suggestions, subjectCourse])

  const applySubjectSuggestions = useCallback(
    (courseName: string, data: LibraryCourseSuggestDetailsWire) => {
      const topics = (data.topics ?? []).slice(0, 8)
      const selling = (data.selling_situations ?? []).slice(0, 3)
      const skills = (data.skill_focus ?? []).slice(0, 4)
      setSubjectSuggestions({ courseName, topics, sellingSituations: selling, skillFocus: skills })
      setState((p) => ({
        ...p,
        learningFocus: topicsUserTouched ? p.learningFocus : topics.slice(0, 3),
        sellingSituations: chipsUserTouched ? p.sellingSituations : selling,
        skillFocus: chipsUserTouched ? p.skillFocus : skills,
      }))
    },
    [topicsUserTouched, chipsUserTouched],
  )

  const restoreAudiencePresets = useCallback(() => {
    const seed = audienceAutofillSeed(state.audienceType, state.audienceCustom)
    setSubjectSuggestions(null)
    setState((p) => ({
      ...p,
      learningFocus: topicsUserTouched ? p.learningFocus : seed.topicSeeds.slice(0, TOPIC_SELECT_MAX),
      sellingSituations: chipsUserTouched ? p.sellingSituations : seed.sellingSituations,
      skillFocus: chipsUserTouched ? p.skillFocus : seed.skillFocus,
    }))
  }, [state.audienceType, state.audienceCustom, topicsUserTouched, chipsUserTouched])

  const upd = useCallback(
    <K extends keyof WizardState>(k: K, v: WizardState[K]) =>
      setState((p) => ({ ...p, [k]: v })),
    [],
  )

  const audienceForBrief = state.audienceCustom || state.audienceType

  const buildWizardBrief = useCallback(
    (courseNameOverride?: string) => {
      const resolved =
        (courseNameOverride ?? state.courseName).trim().length >= 3
          ? (courseNameOverride ?? state.courseName).trim()
          : suggestedCourseName(dna?.company_name, state.audienceType, state.audienceCustom)
      const aud = state.audienceCustom || state.audienceType
      const tm = state.teamCustom || state.team
      return [
        resolved && `Course: ${resolved}`,
        state.courseGoal && `Goal: ${state.courseGoal}`,
        state.expectations && `Expected outcomes: ${state.expectations}`,
        `Difficulty: ${state.difficulty}`,
        `Audience: ${aud}`,
        `Team: ${tm}`,
        `${state.numModules} modules · ${state.lessonsPerModule} lessons each · ${state.durationPerLesson} min/lesson`,
        state.sellingSituations.length > 0 &&
          `Selling situations to practice: ${state.sellingSituations.join(', ')}`,
        state.skillFocus.length > 0 && `Skill focus: ${state.skillFocus.join(', ')}`,
        state.ctxProduct && `Product/service/offer to reference: ${state.ctxProduct}`,
        state.ctxProspect && `Prospect type to practice with: ${state.ctxProspect}`,
        state.ctxObjections && `Objections/questions to include: ${state.ctxObjections}`,
        state.ctxPhrases && `Phrases to use or avoid: ${state.ctxPhrases}`,
        state.learningFocus.length > 0 && `Topics: ${state.learningFocus.join(', ')}`,
        state.successStrong && `A strong response sounds like: ${state.successStrong}`,
        state.successWeak && `A weak response sounds like: ${state.successWeak}`,
        `Practice format: ${
          state.generateFormat === 'all'
            ? 'knowledge check, practice, and written drill'
            : state.generateFormat === 'roleplay'
              ? 'practice'
              : state.generateFormat === 'quiz'
                ? 'knowledge check'
                : 'written drill'
        }`,
        notesWithAudienceContext && `Notes: ${notesWithAudienceContext}`,
      ]
        .filter(Boolean)
        .join('\n')
    },
    [state, dna?.company_name, notesWithAudienceContext],
  )

  const structureFingerprint = useCallback(() => {
    return [
      state.courseName,
      state.courseGoal,
      state.expectations,
      state.difficulty,
      state.generateFormat,
      state.numModules,
      state.lessonsPerModule,
      state.durationPerLesson,
      state.learningFocus.join('|'),
      state.sellingSituations.join('|'),
      state.skillFocus.join('|'),
      notesWithAudienceContext,
      state.audienceType,
      state.audienceCustom,
    ].join('::')
  }, [state, notesWithAudienceContext])

  const runImprove = useCallback(
    async (field: 'goal' | 'expectations' | 'notes') => {
      const source =
        field === 'goal' ? state.courseGoal : field === 'expectations' ? state.expectations : state.extraNotes
      if (!source.trim() || improvingField || typingBusy) return
      setImproveError(null)
      setImprovingField(field)
      try {
        const res = await postLibraryCourseImproveField({
          field,
          text: source,
          course_name: state.courseName,
          audience: audienceForBrief,
          difficulty: state.difficulty,
          practice_format: state.generateFormat,
          selling_situations: state.sellingSituations,
          skill_focus: state.skillFocus,
          topics: state.learningFocus,
          sibling_goal: field === 'expectations' ? state.courseGoal : undefined,
        })
        const next = (res.data?.improved || '').trim()
        if (!next) {
          throw new Error(
            (typeof res.error === 'string' && res.error) || 'No improved text returned',
          )
        }
        typeAbortRef.current?.abort()
        const ac = new AbortController()
        typeAbortRef.current = ac
        setTypingBusy(true)
        const setVal = (v: string) => {
          if (field === 'goal') {
            setGoalUserTouched(true)
            upd('courseGoal', v)
          } else if (field === 'expectations') {
            setOutcomesUserTouched(true)
            upd('expectations', v)
          } else {
            upd('extraNotes', v)
          }
        }
        await typeTextIntoField(setVal, next, { signal: ac.signal, charsPerTick: 4, tickMs: 14 })
      } catch (e) {
        setImproveError(e instanceof Error ? e.message : 'Could not improve text')
      } finally {
        setImprovingField(null)
        setTypingBusy(false)
      }
    },
    [state, improvingField, typingBusy, upd, audienceForBrief],
  )

  // Title → (re)fill goal / outcomes the admin has not edited; text written for an older title is replaced
  useEffect(() => {
    if (step !== 1) return
    const name = state.courseName.trim()
    if (name.length < 3) return
    if (name === lastAutofillNameRef.current) return
    const subject = isSubjectCourseName(name)
    if (!subject) restoreAudiencePresets()
    if (subject && brandNewHire && newHireScopeMode === 'standard') {
      setNewHireScopeMode('custom')
      applyCustomCourseDefaults(setState)
    }
    const needGoal = !goalUserTouched
    const needOutcomes = !outcomesUserTouched
    const needSubject = subject && !(topicsUserTouched && chipsUserTouched)
    if (!needGoal && !needOutcomes && !needSubject) {
      lastAutofillNameRef.current = name
      return
    }

    const t = window.setTimeout(() => {
      void (async () => {
        autofillAbortRef.current?.abort()
        const ac = new AbortController()
        autofillAbortRef.current = ac
        lastAutofillNameRef.current = name
        try {
          const res = await postLibraryCourseSuggestDetails({
            course_name: name,
            audience: audienceForBrief,
            difficulty: state.difficulty,
            fill_goal: needGoal,
            fill_expectations: needOutcomes,
            source_context: notesWithAudienceContext.slice(0, 16000),
            rag_session_id: readOnboardingRagSessionId(),
          })
          if (ac.signal.aborted) return
          // On failure this clears the sales presets; the admin adds topics by hand.
          if (needSubject) applySubjectSuggestions(name, res.data ?? EMPTY_SUBJECT_SUGGESTIONS)
          if (res.error || !res.data) return
          if (!needGoal && !needOutcomes) return
          setTypingBusy(true)
          typeAbortRef.current?.abort()
          const typeAc = new AbortController()
          typeAbortRef.current = typeAc
          const goal = res.data.goal?.trim() ?? ''
          const outcomes = res.data.expectations?.trim() ?? ''
          if (needGoal) {
            if (goal) {
              await typeTextIntoField((v) => upd('courseGoal', v), goal, {
                signal: typeAc.signal,
                charsPerTick: 3,
                tickMs: 14,
              })
            } else {
              upd('courseGoal', '')
            }
          }
          if (needOutcomes && !typeAc.signal.aborted) {
            if (outcomes) {
              await typeTextIntoField((v) => upd('expectations', v), outcomes, {
                signal: typeAc.signal,
                charsPerTick: 3,
                tickMs: 14,
              })
            } else {
              upd('expectations', '')
            }
          }
          if (!subject && !chipsUserTouched && !typeAc.signal.aborted) {
            const data = res.data
            setState((p) => ({
              ...p,
              sellingSituations: p.sellingSituations.length
                ? p.sellingSituations
                : (data.selling_situations ?? []).slice(0, 3),
              skillFocus: p.skillFocus.length ? p.skillFocus : (data.skill_focus ?? []).slice(0, 4),
            }))
          }
        } catch {
          if (needSubject && !ac.signal.aborted) applySubjectSuggestions(name, EMPTY_SUBJECT_SUGGESTIONS)
        } finally {
          setTypingBusy(false)
        }
      })()
    }, 600)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce on name + empty fields
  }, [step, state.courseName, state.difficulty, goalUserTouched, outcomesUserTouched])

  const planInFlightRef = useRef(false)
  const failedPlanFpRef = useRef<string | null>(null)

  const requestPlanOutline = useCallback(
    async (force = false) => {
      const fp = structureFingerprint()
      if (!force && planOutline && planFingerprint === fp) return
      if (!force && failedPlanFpRef.current === fp) return
      if (planInFlightRef.current) return
      planInFlightRef.current = true
      setPlanning(true)
      setPlanError(null)
      try {
        const resolvedCourseName =
          state.courseName.trim().length >= 3
            ? state.courseName.trim()
            : suggestedCourseName(dna?.company_name, state.audienceType, state.audienceCustom)
        const aud = state.audienceCustom || state.audienceType
        const tm = state.teamCustom || state.team
        let ragSessionId: string | null = null
        try {
          ragSessionId = getOnboardingRagSessionId()
        } catch {
          ragSessionId = null
        }
        const res = await postLibraryCoursePlanOutline({
          wizard_brief: buildWizardBrief(resolvedCourseName),
          course_title: resolvedCourseName,
          outcome: state.courseGoal || resolvedCourseName,
          audience_type: aud,
          team: tm,
          extract_goals: [...state.skillFocus, ...state.sellingSituations, ...state.learningFocus].slice(
            0,
            8,
          ),
          audience: [aud],
        pasted_text: notesWithAudienceContext || '',
        format: state.generateFormat === 'all' ? 'mixed' : state.generateFormat,
        difficulty: state.difficulty,
        expectations: state.expectations || state.courseGoal || '',
        num_modules: state.numModules,
        lessons_per_module: state.lessonsPerModule,
        duration_per_lesson: state.durationPerLesson,
        rag_session_id: ragSessionId,
      })
      if (res.error || !res.data) {
        throw new Error(res.error ?? 'Could not plan course structure')
      }
      failedPlanFpRef.current = null
      setPlanOutline(res.data)
      setPlanFingerprint(fp)
      setOpenModuleIdx(0)
    } catch (e) {
      failedPlanFpRef.current = fp
      setPlanOutline(null)
      setPlanFingerprint(null)
      setPlanError(humanizeCourseGenerationError(e instanceof Error ? e.message : undefined))
    } finally {
      planInFlightRef.current = false
      setPlanning(false)
    }
  },
  [
    structureFingerprint,
    planOutline,
    planFingerprint,
    state,
    dna?.company_name,
    buildWizardBrief,
    notesWithAudienceContext,
  ],
)

  const planFp = structureFingerprint()
  useEffect(() => {
    if (step !== 4) return
    void requestPlanOutline(false)
    // Only replan when step or wizard inputs change — not when planOutline identity updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, planFp])

  // Scroll content to top on step change or when generation finishes
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [step, completedCourseId])

  // Sales-only product: default team to sales
  useEffect(() => {
    if (!state.team) upd('team', 'sales')
  }, [state.team, upd])

  // Deep-link / cohort: pre-select brand-new hire audience and standard program defaults
  useEffect(() => {
    const fromUrl = searchParams.get('cohort') ?? searchParams.get('audience') ?? initialAudience
    if (fromUrl !== 'new_hire') return
    setShowCustomAudience(false)
    applyStandardNewHireDefaults(setState, dna?.company_name)
    setNewHireScopeMode('standard')
  }, [searchParams, initialAudience, dna?.company_name])

  // Post-onboarding: land in wizard with Sales Ramp defaults (uses answers already in Company Information)
  useEffect(() => {
    if (searchParams.get('from') !== 'onboarding') return
    setShowCustomAudience(false)
    applyStandardNewHireDefaults(setState, dna?.company_name)
    setNewHireScopeMode('standard')
  }, [searchParams, dna?.company_name])

  // First-time onboarding: scaffold + generate Sales Ramp in the background before Generate is clicked.
  useEffect(() => {
    if (searchParams.get('from') !== 'onboarding') return
    if (!brandNewHire || newHireScopeMode !== 'standard') return
    if (onboardingKickoffRef.current) return
    onboardingKickoffRef.current = true
    setOnboardingRampNote('Building your Sales Ramp from Company Information…')
    void ensureNewHireProgram().then((ensured) => {
      if (!ensured.ok) {
        setOnboardingRampNote(null)
        const friendly =
          ensured.error ??
          "We couldn't start Sales Ramp generation yet. You can try again from the Review step."
        setError(friendly)
        return
      }
      if (ensured.contentQueued) {
        setOnboardingRampNote(
          'Your Sales Ramp is generating in the background. Review or customize the outline below — you can continue without waiting.',
        )
      } else {
        setOnboardingRampNote(
          'Your Sales Ramp outline is ready. Customize anything below, or open the course from your library.',
        )
      }
    })
  }, [searchParams, brandNewHire, newHireScopeMode])

  const applyVerifiedCourseCompletion = useCallback(
    async (opts: {
      courseId: string
      moduleCount: number
      modulesWithLessons: number
      warning?: string | null
      dispatchComplete?: boolean
    }): Promise<boolean> => {
      const verified = await verifyLibraryCourseExists(opts.courseId)
      if (!verified.exists) {
        setCompletedCourseResolved(false)
        setCompletedCourseId(null)
        setError(
          verified.error ??
            'Generation reported success, but the course is not in your library yet. Check the Library courses tab or try again.',
        )
        return false
      }

      setCompletedCourseId(opts.courseId)
      setCompletedCourseResolved(true)
      setCompletedModuleCount(opts.moduleCount)
      setCompletedModulesWithLessons(opts.modulesWithLessons)
      setContentWarning(opts.warning ?? null)
      clearCourseWizardDraft()
      window.dispatchEvent(new CustomEvent('library-modules-changed'))
      if (opts.dispatchComplete) {
        window.dispatchEvent(
          new CustomEvent('library-course-generation-complete', {
            detail: {
              courseId: opts.courseId,
              success:
                opts.moduleCount > 0 && opts.modulesWithLessons >= opts.moduleCount,
            },
          }),
        )
      }
      return true
    },
    [],
  )

  useLibraryCourseJobPoll(
    jobId,
    building && Boolean(jobId) && !completedCourseId,
    useCallback((j) => {
      setBuildChecklistMode('library')
      setBuildPct(j.progress_pct ?? 0)
      setBuildLabel(j.step_label ?? 'Working…')
      setBuildChecklistIndex(
        libraryJobActiveStepIndex(j.current_step ?? 0, j.status),
      )
      if (j.content_warning?.trim()) {
        setBuildStallHint(j.content_warning.trim())
      }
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
    useCallback(async (j: LibraryCourseJobStatusWire) => {
      const courseId = j.course_id?.trim()
      if (!courseId) {
        setBuilding(false)
        setError(
          j.content_warning ??
            'Your course was created, but we could not open it automatically. Check the Library courses tab.',
        )
        return
      }
      setBuildLabel('Confirming your course…')
      const wizardTitle = state.courseName.trim()
      if (wizardTitle.length >= 3) {
        await patchLibraryCourseTitle(courseId, wizardTitle)
      }
      await applyVerifiedCourseCompletion({
        courseId,
        moduleCount: j.module_count ?? 0,
        modulesWithLessons: j.modules_with_lessons ?? 0,
        warning: j.content_warning ?? null,
        dispatchComplete: true,
      })
      setBuilding(false)
    }, [applyVerifiedCourseCompletion, state.courseName]),
    useCallback((msg) => {
      setBuilding(false)
      const friendly = humanizeCourseGenerationError(msg)
      setFatalGenerationError(friendly)
      setError(friendly)
    }, []),
    setPollConnectionLost,
  )

  const openCompletedCourse = useCallback(async () => {
    if (!completedCourseId || !completedCourseResolved || openingCourse) return
    setOpeningCourse(true)
    setError(null)
    try {
      const res = await fetchLibraryCourseById<{ id: string; title?: string; modules?: unknown[] }>(
        completedCourseId,
      )
      if (res.error || !res.data?.id) {
        setError(
          res.status === 403
            ? 'This course belongs to another workspace. Switch to the correct organization, or open it from the Library courses tab.'
            : 'This course is not in your library yet. Return to the Library — it may still be generating.',
        )
        return
      }
      router.push(`/library/courses/${encodeURIComponent(completedCourseId)}`)
    } finally {
      setOpeningCourse(false)
    }
  }, [completedCourseId, completedCourseResolved, openingCourse, router])

  const openLibraryCourses = useCallback(() => {
    // Newly generated courses are drafts until explicitly published.
    router.push('/library?tab=drafts')
    router.refresh()
  }, [router])

  const canProceed = () => {
    if (step === 0) return !!(state.audienceType || (showCustomAudience && customAudienceText.trim()))
    if (step === 1) return state.courseName.trim().length >= 3
    if (step === 2) return true
    if (step === 3) {
      const count = state.learningFocus.length
      return count >= TOPIC_SELECT_MIN && count <= TOPIC_SELECT_MAX
    }
    return true
  }

  const missingRequired = [
    !(state.audienceType || (showCustomAudience && customAudienceText.trim())),
    state.courseName.trim().length < 3,
    false,
    state.learningFocus.length < TOPIC_SELECT_MIN,
    false,
  ]

  const totalLessons = state.numModules * state.lessonsPerModule
  const totalMinutes = totalLessons * state.durationPerLesson
  const hoursTenths = Math.round((totalMinutes / 60) * 10) / 10
  const hoursLabel =
    totalMinutes < 45
      ? `${totalMinutes} min`
      : `about ${Number.isInteger(hoursTenths) ? hoursTenths : hoursTenths.toFixed(1)} ${hoursTenths === 1 ? 'hour' : 'hours'}`
  const liveSummary =
    step === 4 && planOutline
      ? `1 course · ${planOutline.module_count} modules · ${planOutline.lesson_count} lessons · ${planOutline.quiz_count} checks · ${planOutline.cert_count} certs`
      : `${state.numModules} modules · ${totalLessons} lessons · ${hoursLabel}`

  const goToCompletedStep = (index: number) => {
    if (index < step) setStep(index as WizardStep)
  }

  const applyAudienceAutofill = useCallback(
    (audienceType: string, audienceCustom: string) => {
      const seed = audienceAutofillSeed(audienceType, audienceCustom)
      const company = dna?.company_name
      const name =
        state.courseName.trim().length >= 3 ? state.courseName.trim() : seed.courseNameHint(company)
      // Admin already named a different course: the sales presets do not apply to it.
      const subject = name.toLowerCase() !== seed.courseNameHint(company).trim().toLowerCase()
      setState((p) => {
        const hasName = p.courseName.trim().length >= 3
        if (subject) {
          return { ...p, team: 'sales', courseName: name, generateFormat: seed.generateFormat }
        }
        return {
          ...p,
          team: 'sales',
          courseName: name,
          difficulty: hasName ? p.difficulty : seed.difficulty,
          generateFormat: seed.generateFormat,
          courseGoal: p.courseGoal.trim() || seed.goalSeed,
          expectations: p.expectations.trim() || seed.expectationsSeed,
          sellingSituations:
            p.sellingSituations.length > 0 ? p.sellingSituations : seed.sellingSituations,
          skillFocus: p.skillFocus.length > 0 ? p.skillFocus : seed.skillFocus,
          learningFocus:
            p.learningFocus.length > 0
              ? p.learningFocus
              : seed.topicSeeds.slice(0, TOPIC_SELECT_MAX),
        }
      })
      lastAutofillNameRef.current = name
      audienceAutofilledRef.current = true

      // Refine goal/outcomes with LLM + DNA when user has not edited them yet
      void (async () => {
        setAutofillingFromAudience(true)
        try {
          const fillGoal = !goalUserTouched
          const fillOutcomes = !outcomesUserTouched
          const fillSubject = subject && !(topicsUserTouched && chipsUserTouched)
          if (!fillGoal && !fillOutcomes && !fillSubject) return
          const res = await postLibraryCourseSuggestDetails({
            course_name: name,
            audience: audienceCustom || audienceType,
            difficulty: seed.difficulty,
            fill_goal: fillGoal,
            fill_expectations: fillOutcomes,
            source_context: notesWithAudienceContext.slice(0, 16000),
            rag_session_id: readOnboardingRagSessionId(),
          })
          // Admin retitled while this was in flight; the title effect owns the fill now.
          if (lastAutofillNameRef.current !== name) return
          if (fillSubject) applySubjectSuggestions(name, res.data ?? EMPTY_SUBJECT_SUGGESTIONS)
          if (res.error || !res.data) return
          typeAbortRef.current?.abort()
          const ac = new AbortController()
          typeAbortRef.current = ac
          if (fillGoal && res.data.goal?.trim()) {
            await typeTextIntoField((v) => upd('courseGoal', v), res.data.goal.trim(), {
              signal: ac.signal,
              charsPerTick: 4,
              tickMs: 12,
            })
          }
          if (fillOutcomes && res.data.expectations?.trim() && !ac.signal.aborted) {
            await typeTextIntoField((v) => upd('expectations', v), res.data.expectations.trim(), {
              signal: ac.signal,
              charsPerTick: 4,
              tickMs: 12,
            })
          }
          if (!subject && res.data.selling_situations?.length) {
            setState((p) =>
              p.sellingSituations.length
                ? p
                : { ...p, sellingSituations: res.data!.selling_situations.slice(0, 3) },
            )
          }
          if (!subject && res.data.skill_focus?.length) {
            setState((p) =>
              p.skillFocus.length ? p : { ...p, skillFocus: res.data!.skill_focus.slice(0, 4) },
            )
          }
        } catch {
          /* seeds already applied */
        } finally {
          setAutofillingFromAudience(false)
        }
      })()
    },
    [
      dna?.company_name,
      state.courseName,
      goalUserTouched,
      outcomesUserTouched,
      topicsUserTouched,
      chipsUserTouched,
      notesWithAudienceContext,
      applySubjectSuggestions,
      upd,
    ],
  )

  const advance = () => {
    if (!canProceed()) return
    if (step === 0) {
      const custom = showCustomAudience ? customAudienceText.trim() : ''
      if (custom) {
        upd('audienceCustom', custom)
      }
      upd('team', 'sales')
      const audType = custom ? 'custom' : state.audienceType
      applyAudienceAutofill(audType, custom || state.audienceCustom)
    }
    if (step === 3 && topicInput.trim().length >= 3) {
      const t = topicInput.trim()
      setTopicsUserTouched(true)
      setState((p) => {
        if (p.learningFocus.includes(t) || p.learningFocus.length >= TOPIC_SELECT_MAX) return p
        return { ...p, learningFocus: [...p.learningFocus, t] }
      })
      setTopicInput('')
    }
    if (step === 3) {
      ensureCourseNameForReview(setState, dna?.company_name)
    }
    setStep((s) => Math.min(4, s + 1) as WizardStep)
  }

  const toggleTopic = (t: string) => {
    setTopicsUserTouched(true)
    setState((p) => {
      if (p.learningFocus.includes(t)) {
        return { ...p, learningFocus: p.learningFocus.filter((x) => x !== t) }
      }
      if (p.learningFocus.length >= TOPIC_SELECT_MAX) return p
      return { ...p, learningFocus: [...p.learningFocus, t] }
    })
  }

  const toggleInList = (field: 'sellingSituations' | 'skillFocus', v: string) => {
    setChipsUserTouched(true)
    setState((p) => ({
      ...p,
      [field]: p[field].includes(v) ? p[field].filter((x) => x !== v) : [...p[field], v],
    }))
  }

  const addToList = (field: 'sellingSituations' | 'skillFocus', v: string) => {
    setChipsUserTouched(true)
    setState((p) => (p[field].includes(v) ? p : { ...p, [field]: [...p[field], v] }))
  }

  const updatePlanOutline = useCallback(
    (mutator: (prev: LibraryCoursePlanOutlineWire) => LibraryCoursePlanOutlineWire) => {
      setPlanOutline((prev) => {
        if (!prev) return prev
        return recomputePlanCounts(mutator(prev), state.generateFormat)
      })
    },
    [state.generateFormat],
  )

  const [previewingLessons, setPreviewingLessons] = useState(false)
  const [lessonPreviewError, setLessonPreviewError] = useState<string | null>(null)
  const [openLessonPlanKey, setOpenLessonPlanKey] = useState<string | null>(null)
  const lessonPlansSupported = state.generateFormat === 'all'

  const requestLessonPlans = useCallback(async () => {
    if (!planOutline?.modules?.length || previewingLessons) return
    setPreviewingLessons(true)
    setLessonPreviewError(null)
    try {
      let ragSessionId: string | null = null
      try {
        ragSessionId = getOnboardingRagSessionId()
      } catch {
        ragSessionId = null
      }
      const resolvedCourseName =
        state.courseName.trim().length >= 3
          ? state.courseName.trim()
          : suggestedCourseName(dna?.company_name, state.audienceType, state.audienceCustom)
      const modules = planOutline.modules
        .map((m) => ({
          ...m,
          title: (m.title || '').trim(),
          description: (m.description || '').trim(),
          lessons: (m.lessons || [])
            .map((l, i) => ({ ...l, title: (l.title || '').trim(), order: i, plan: null }))
            .filter((l) => l.title.length > 0),
        }))
        .filter((m) => m.title.length > 0 && m.lessons.length > 0)
      if (!modules.length) {
        throw new Error('Add module and lesson titles first.')
      }
      const res = await postLibraryCoursePreviewLessons({
        modules,
        wizard_brief: buildWizardBrief(resolvedCourseName),
        pasted_text: notesWithAudienceContext || '',
        rag_session_id: ragSessionId,
      })
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not preview lessons')
      const planned = res.data.modules
      updatePlanOutline((p) => ({
        ...p,
        modules: p.modules.map((m) => {
          const match = planned.find((pm) => pm.title === (m.title || '').trim())
          if (!match) return m
          return {
            ...m,
            lessons: (m.lessons || []).map((l) => {
              const pl = match.lessons.find((x) => x.title === (l.title || '').trim())
              return pl?.plan ? { ...l, plan: pl.plan } : l
            }),
          }
        }),
      }))
    } catch (e) {
      setLessonPreviewError(e instanceof Error ? e.message : 'Could not preview lessons')
    } finally {
      setPreviewingLessons(false)
    }
  }, [
    planOutline,
    previewingLessons,
    state.courseName,
    state.audienceType,
    state.audienceCustom,
    dna?.company_name,
    buildWizardBrief,
    notesWithAudienceContext,
    updatePlanOutline,
  ])

  const generate = useCallback(async () => {
    if (planning || !planOutline?.modules?.length) {
      setError('Wait for the course structure to finish planning, then generate.')
      return
    }

    const cleanedModules = planOutline.modules
      .map((m) => ({
        ...m,
        title: (m.title || '').trim(),
        description: (m.description || '').trim(),
        lessons: (m.lessons || [])
          .map((l, i) => ({
            ...l,
            title: (l.title || '').trim(),
            order: i,
            plan: lessonPlansSupported ? cleanLessonPlan(l.plan) : undefined,
          }))
          .filter((l) => l.title.length > 0),
      }))
      .filter((m) => m.title.length > 0)

    if (!cleanedModules.length) {
      setError('Add at least one module with a title before generating.')
      return
    }
    if (cleanedModules.some((m) => !m.lessons.length)) {
      setError('Every module needs at least one lesson title before generating.')
      return
    }

    const outlineTitle = (planOutline.course_title || '').trim()
    const resolvedCourseName =
      outlineTitle.length >= 3
        ? outlineTitle
        : state.courseName.trim().length >= 3
          ? state.courseName.trim()
          : suggestedCourseName(dna?.company_name, state.audienceType, state.audienceCustom)

    if (resolvedCourseName !== state.courseName.trim()) {
      setState((p) => ({ ...p, courseName: resolvedCourseName }))
    }

    const approvedOutline = recomputePlanCounts(
      {
        ...planOutline,
        course_title: resolvedCourseName,
        course_description: (planOutline.course_description || '').trim(),
        modules: cleanedModules,
      },
      state.generateFormat,
    )
    setPlanOutline(approvedOutline)

    genStartedAtRef.current = Date.now()
    setBuilding(true)
    setBuildingTitle('Building your course…')
    setError(null)
    setCompletedCourseId(null)
    setCompletedCourseResolved(false)
    setCompletedModuleCount(0)
    setCompletedModulesWithLessons(0)
    setContentWarning(null)
    setBuildChecklistMode('library')
    setBuildChecklistIndex(0)
    setBuildPct(0)
    setBuildLabel('Initializing…')

    const aud = state.audienceCustom || state.audienceType
    const libraryAudience =
      normalizeLibraryAudienceTag(state.audienceType) ||
      normalizeLibraryAudienceTag(aud) ||
      (state.audienceCustom.trim() ? 'mixed' : null)
    const tm = state.teamCustom || state.team
    const brief = buildWizardBrief(resolvedCourseName)

    const fd = new FormData()
    fd.set('wizard_brief', brief)
    fd.set('course_title', resolvedCourseName)
    fd.set('outcome', state.courseGoal || resolvedCourseName)
    fd.set('audience_type', aud)
    fd.set('team', tm)
    fd.set(
      'extract_goals',
      JSON.stringify(
        [...state.skillFocus, ...state.sellingSituations, ...state.learningFocus].slice(0, 8),
      ),
    )
    fd.set('audience', JSON.stringify([aud]))
    fd.set('pasted_text', notesWithAudienceContext || '')
    fd.set('format', state.generateFormat === 'all' ? 'mixed' : state.generateFormat)
    if (libraryAudience) fd.set('library_audience', libraryAudience)
    fd.set('difficulty', state.difficulty)
    fd.set('expectations', state.expectations || state.courseGoal || '')
    fd.set('num_modules', String(state.numModules))
    fd.set('lessons_per_module', String(state.lessonsPerModule))
    fd.set('duration_per_lesson', String(state.durationPerLesson))
    fd.set(
      'approved_outline',
      JSON.stringify({
        course_title: approvedOutline.course_title,
        course_description: approvedOutline.course_description,
        modules: approvedOutline.modules,
      }),
    )
    try {
      const ragSessionId = getOnboardingRagSessionId()
      if (ragSessionId) fd.set('rag_session_id', ragSessionId)
    } catch {
      /* optional RAG session */
    }

    try {
      const res = await postStartLibraryCourseJob(fd)
      if (res.data?.job_id && res.data?.course_id) {
        setJobId(res.data.job_id)
        saveLibraryCourseJob({
          jobId: res.data.job_id,
          courseId: res.data.course_id,
          startedAt: Date.now(),
        })
        const newCourseId = res.data.course_id
        // Visuals attach once both the lessons and the asset are ready (server job).
        void Promise.allSettled(visualAssetIds.map((id) => linkVisualAsset(id, newCourseId)))
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
      } else {
        throw new Error(res.error ?? 'Failed to start job')
      }
    } catch (e) {
      setBuilding(false)
      clearLibraryCourseJob()
      const friendly = humanizeCourseGenerationError(
        e instanceof Error ? e.message : undefined,
      )
      setFatalGenerationError(friendly)
      setError(friendly)
    }
  }, [
    state,
    dna?.company_name,
    buildWizardBrief,
    planOutline,
    planning,
    notesWithAudienceContext,
    lessonPlansSupported,
    visualAssetIds,
  ])

  // ── Step content ─────────────────────────────────────────────────────────

  function renderStep() {
    if (fatalGenerationError && !building && !completedCourseId) {
      return (
        <CourseGenerationFailed
          message={fatalGenerationError}
          onBackToCourses={openLibraryCourses}
          onTryAgain={() => {
            setFatalGenerationError(null)
            setError(null)
            setJobId(null)
            clearLibraryCourseJob()
          }}
        />
      )
    }

    if (completedCourseId && completedCourseResolved) {
      const canOpen = courseCanOpenFromGeneration(
        completedModuleCount,
        completedModulesWithLessons,
        contentWarning,
        completedCourseResolved,
      )
      return (
        <CourseGenerationComplete
          courseName={state.courseName.trim() || 'Your course'}
          moduleCount={completedModuleCount}
          modulesWithLessons={completedModulesWithLessons}
          warning={contentWarning}
          canOpenCourse={canOpen}
          openingCourse={openingCourse}
          onOpenCourse={() => void openCompletedCourse()}
          onBackToLibrary={openLibraryCourses}
        />
      )
    }

    if (building) {
      return (
        <BuildingOverlay
          pct={buildPct}
          label={buildLabel}
          title={buildingTitle}
          checklistMode={buildChecklistMode}
          activeChecklistIndex={buildChecklistIndex}
          etaLabel={genEtaLabel}
          connectionHint={
            pollConnectionLost
              ? 'Connection to the API was interrupted (sleep, reload, or API restart). Keep this tab open, run make dev, then we will resume checking progress — or open Library for your draft course.'
              : null
          }
          stallHint={buildStallHint}
        />
      )
    }

    if (step === 0) {
      return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <div
            role="radiogroup"
            aria-label="Audience type"
            className="flex flex-col gap-3"
          >
            <StepHeading
              title="Who is this course for?"
              sub="Pick the learner. We pre-fill the next steps from this choice and your Company Information."
            />
            {AUDIENCE_OPTIONS.map((o) => (
              <AudienceCard
                key={o.id}
                option={o}
                selected={state.audienceType === o.id && !showCustomAudience}
                onClick={() => {
                  upd('audienceType', o.id)
                  setShowCustomAudience(false)
                  audienceAutofilledRef.current = false
                  if (o.id === 'new_hire') {
                    applyStandardNewHireDefaults(setState, dna?.company_name)
                    setNewHireScopeMode('standard')
                  } else {
                    setNewHireScopeMode('custom')
                    applyCustomCourseDefaults(setState)
                  }
                }}
              />
            ))}
            {!showCustomAudience ? (
              <button
                type="button"
                onClick={() => {
                  upd('audienceType', 'custom')
                  setShowCustomAudience(true)
                  audienceAutofilledRef.current = false
                }}
                className="flex items-center gap-2 rounded-[var(--r-xl)] border border-dashed border-[color:var(--line2)] px-5 py-4 text-sn-sm font-medium text-[color:var(--t3)] transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t2)]"
              >
                <Plus className="size-4" aria-hidden />
                Add custom audience
              </button>
            ) : (
              <CustomInputCard
                label="Describe the audience"
                value={customAudienceText}
                onChange={setCustomAudienceText}
                placeholder="e.g. Part time contractors new to SaaS sales…"
              />
            )}
          </div>

          <div className="border-t border-[color:var(--line2)] pt-5">
            <AudienceExtraContext
              attachments={audienceAttachments}
              onChange={setAudienceAttachments}
            />
          </div>
        </div>
      )
    }

    if (step === 1) return (
      <div className="flex flex-col gap-4">
        {autofillingFromAudience ? (
          <p className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sn-xs text-[color:var(--t2)]">
            Filling goal and outcomes from your audience and Company Information…
          </p>
        ) : null}
        <div>
          <FieldMeta label="Course name" hint="Required" />
          <input
            autoFocus
            value={state.courseName}
            onChange={(e) => {
              lastAutofillNameRef.current = ''
              upd('courseName', e.target.value)
            }}
            placeholder="e.g. Discovery onboarding"
            maxLength={120}
            className={fieldBase}
          />
        </div>
        <div>
          <FieldMeta label="Goal" />
          <CreateCourseComposerField
            value={state.courseGoal}
            onChange={(v) => {
              setGoalUserTouched(true)
              upd('courseGoal', v)
            }}
            placeholder="What should reps be able to do after this course?"
            autoGrow
            modalTitle="Course goal"
            modalDescription="What reps should be able to do after finishing this course."
            onImprove={() => void runImprove('goal')}
            improving={improvingField === 'goal'}
            improveError={improvingField === 'goal' ? improveError : null}
            disabled={typingBusy && improvingField !== 'goal'}
          />
        </div>
        <div>
          <FieldMeta label="Expected outcomes" />
          <CreateCourseComposerField
            value={state.expectations}
            onChange={(v) => {
              setOutcomesUserTouched(true)
              upd('expectations', v)
            }}
            placeholder="Specific outcomes, if you have them"
            autoGrow
            modalTitle="Expected outcomes"
            onImprove={() => void runImprove('expectations')}
            improving={improvingField === 'expectations'}
            improveError={improvingField === 'expectations' ? improveError : null}
            disabled={typingBusy && improvingField !== 'expectations'}
          />
        </div>
        <div>
          <FieldMeta label="Difficulty" />
          <div className="flex overflow-hidden rounded-lg border border-[color:var(--line2)]">
            {(
              [
                { id: 'foundational', label: 'Foundational' },
                { id: 'standard', label: 'Standard' },
                { id: 'advanced', label: 'Advanced' },
              ] as const
            ).map((opt, i) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => upd('difficulty', opt.id)}
                className={cn(
                  'flex-1 px-3 py-2 text-sn-sm transition-colors',
                  i > 0 && 'border-l border-[color:var(--line2)]',
                  state.difficulty === opt.id
                    ? 'bg-[color:var(--blue)] font-medium text-white'
                    : 'text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <FieldMeta label="Practice format" />
          <div className="flex overflow-hidden rounded-lg border border-[color:var(--line2)]">
            {FORMAT_OPTIONS.map((f, i) => (
              <button
                key={f.id}
                type="button"
                onClick={() => upd('generateFormat', f.id)}
                title={f.desc}
                className={cn(
                  'flex-1 px-3 py-2.5 text-sn-sm transition-colors',
                  i > 0 && 'border-l border-[color:var(--line2)]',
                  state.generateFormat === f.id
                    ? 'bg-[color:var(--blue)] font-medium text-white'
                    : 'text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-sn-xs text-[color:var(--t3)]">
            {FORMAT_OPTIONS.find((f) => f.id === state.generateFormat)?.desc}
          </p>
        </div>
        <div>
          <FieldMeta label="Selling situation" />
          <ChipSelectWithCustom
            options={sellingOptions}
            selected={state.sellingSituations}
            onToggle={(v) => toggleInList('sellingSituations', v)}
            onAddCustom={(v) => addToList('sellingSituations', v)}
            addLabel="Add situation"
          />
        </div>
        <div>
          <FieldMeta label="Skill focus" />
          <ChipSelectWithCustom
            options={skillOptions}
            selected={state.skillFocus}
            onToggle={(v) => toggleInList('skillFocus', v)}
            onAddCustom={(v) => addToList('skillFocus', v)}
            addLabel="Add skill"
          />
        </div>
      </div>
    )

    if (step === 2) {
      const moduleMax =
        brandNewHire && newHireScopeMode === 'custom'
          ? NEW_HIRE_EXTENDED_MODULE_COUNT
          : CUSTOM_COURSE_MAX_MODULE_COUNT
      const partTimeAudience = /part\s*time/i.test(`${customAudienceText} ${state.audienceCustom}`)
      const overFourHours = totalMinutes > 240

      if (useStandardNewHireProgram) {
        return (
          <div className="flex flex-col gap-5">
            <div className="rounded-lg border border-[color:var(--line2)] px-4 py-3.5">
              <p className="text-sn-sm font-medium text-[color:var(--t1)]">Standard Sales Ramp</p>
              <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
                Defaults to {STANDARD_NEW_HIRE_MODULE_COUNT} modules · {state.lessonsPerModule} lessons ·{' '}
                {state.durationPerLesson} min — generated from Company Information.
              </p>
              <p className="mt-1 text-sn-sm text-[color:var(--t3)]">
                Difficulty, practice format, topics, and length on Review still shape the course.
                Shorten or extend below if you need a different scope.
              </p>
            </div>
            {overFourHours && partTimeAudience ? (
              <p className="text-sn-sm text-[color:var(--a)]">
                This course is over 4 hours. That is a lot for a part time audience.
              </p>
            ) : null}
            <div>
              <p className="mb-2 text-sn-sm font-medium text-[color:var(--t1)]">Optional adjustments</p>
              <div className="flex flex-col gap-2">
                {NEW_HIRE_SCOPE_ADJUSTMENTS.map((option) => (
                  <ScopeAdjustmentCard
                    key={option.id}
                    option={option}
                    onSelect={() => applyNewHireScopeAdjustment(option.id)}
                  />
                ))}
              </div>
            </div>
          </div>
        )
      }

      return (
        <div className="flex flex-col gap-8">
          <div>
            <h2 className="text-sn-lg font-semibold tracking-tight text-[color:var(--t1)]">Course length</h2>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              You can add or remove modules after the course is generated.
            </p>
          </div>
          {brandNewHire && !subjectCourse ? (
            <button
              type="button"
              onClick={() => {
                applyStandardNewHireDefaults(setState, dna?.company_name)
                setNewHireScopeMode('standard')
              }}
              className="self-start text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
            >
              Use standard {STANDARD_NEW_HIRE_MODULE_COUNT} module Sales Ramp instead
            </button>
          ) : null}

          <div className="flex flex-col gap-3">
            <CounterRow
              label="Modules"
              hint={`Up to ${moduleMax}.`}
              value={state.numModules}
              min={1}
              max={moduleMax}
              unit=""
              onChange={(v) => upd('numModules', v)}
            />
            <CounterRow
              label="Lessons per module"
              hint="Up to 6."
              value={state.lessonsPerModule}
              min={1}
              max={6}
              unit=""
              onChange={(v) => upd('lessonsPerModule', v)}
            />
            <CounterRow
              label="Minutes per lesson"
              hint="Estimated length."
              value={state.durationPerLesson}
              min={5}
              max={30}
              unit="min"
              onChange={(v) => upd('durationPerLesson', v)}
            />
          </div>

          <div className="rounded-lg bg-[color:var(--s2)] px-4 py-3.5">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">
              {totalLessons} lessons, {hoursLabel} of content.
            </p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Each module ends with guided practice and a voice readiness check.
            </p>
          </div>
          {overFourHours && partTimeAudience ? (
            <p className="text-sn-sm text-[color:var(--a)]">
              This course is over 4 hours. That is a lot for a part time audience.
            </p>
          ) : null}
        </div>
      )
    }

    if (step === 3) {
      const customTopics = state.learningFocus.filter((f) => !topicOptions.includes(f))
      const topicCount = state.learningFocus.length
      const atTopicMax = topicCount >= TOPIC_SELECT_MAX
      const topicLimitHint = `You can pick up to ${TOPIC_SELECT_MAX} skill areas. Deselect one to choose another.`
      const renderTopicCheck = (label: string, custom = false) => {
        const isSelected = state.learningFocus.includes(label)
        const disabled = !isSelected && atTopicMax
        return (
          <button
            key={label}
            type="button"
            role="checkbox"
            aria-checked={isSelected}
            disabled={disabled}
            title={disabled ? topicLimitHint : undefined}
            onClick={() => toggleTopic(label)}
            className={cn(
              'flex min-h-10 items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-[color:var(--s2)]',
              disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
            )}
          >
            <span
              className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded border',
                isSelected
                  ? 'border-[color:var(--blue)] bg-[color:var(--blue)]'
                  : 'border-[color:var(--t3)]',
              )}
              aria-hidden
            >
              {isSelected ? <Check className="size-3 text-white" /> : null}
            </span>
            <span
              className={cn(
                'min-w-0 flex-1 text-sn-sm',
                isSelected ? 'font-medium text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
              )}
            >
              {label}
            </span>
            {custom ? <X className="size-3.5 shrink-0 text-[color:var(--t3)]" aria-hidden /> : null}
          </button>
        )
      }
      return (
        <div className="flex flex-col gap-8">
          <div>
            <FieldMeta
              label="Topics"
              hint={topicCount < TOPIC_SELECT_MIN ? 'Required' : `${topicCount} of ${TOPIC_SELECT_MAX}`}
            />
            <p className="mb-4 text-sn-sm text-[color:var(--t2)]">
              Pick {TOPIC_SELECT_MIN} to {TOPIC_SELECT_MAX} skill areas.
              {activeSubject?.topics.length
                ? ` Suggested for “${activeSubject.courseName}” from your course material and Company Information.`
                : subjectCourse
                  ? ` Add the skill areas “${state.courseName.trim()}” should cover.`
                  : null}
            </p>
            {atTopicMax ? <p className="mb-3 text-sn-sm text-[color:var(--t3)]">{topicLimitHint}</p> : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-8">
              {topicOptions.map((s) => renderTopicCheck(s))}
              {customTopics.map((f) => renderTopicCheck(f, true))}
            </div>
          </div>

          <div>
            <FieldMeta label="Add a topic" />
            <div className="flex gap-2">
              <input
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && topicInput.trim().length >= 3 && !atTopicMax) {
                    toggleTopic(topicInput.trim())
                    setTopicInput('')
                  }
                }}
                disabled={atTopicMax}
                title={atTopicMax ? topicLimitHint : undefined}
                placeholder={subjectCourse ? 'A skill area this course should cover' : 'Discovery call structure'}
                maxLength={100}
                className={cn(fieldBase, 'flex-1', atTopicMax && 'cursor-not-allowed opacity-40')}
              />
              <button
                type="button"
                disabled={topicInput.trim().length < 3 || atTopicMax}
                title={atTopicMax ? topicLimitHint : undefined}
                onClick={() => {
                  if (topicInput.trim().length >= 3 && !atTopicMax) {
                    toggleTopic(topicInput.trim())
                    setTopicInput('')
                  }
                }}
                className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-medium text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Add
              </button>
            </div>
          </div>

          <div>
            <FieldMeta label="Notes" />
            <CreateCourseComposerField
              value={state.extraNotes}
              onChange={(v) => upd('extraNotes', v)}
              placeholder="Must cover scenarios, tone, or edge cases"
              maxLength={2000}
              autoGrow
              modalTitle="Course notes"
              modalDescription="Scenarios, tone, edge cases, or anything the generator should respect."
              onImprove={() => void runImprove('notes')}
              improving={improvingField === 'notes'}
              improveError={improvingField === 'notes' ? improveError : null}
            />
          </div>

          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-sn-sm text-[color:var(--blue)] hover:underline [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
              <span className="font-medium">Advanced</span>
              <span className="font-normal">Company context and success criteria</span>
            </summary>
            <div className="mt-4 flex flex-col gap-4">
              <div>
                <FieldMeta label="Product or offer" />
                <input
                  value={state.ctxProduct}
                  onChange={(e) => upd('ctxProduct', e.target.value)}
                  placeholder="What should this course reference?"
                  maxLength={300}
                  className={fieldBase}
                />
              </div>
              <div>
                <FieldMeta label="Prospect type" />
                <input
                  value={state.ctxProspect}
                  onChange={(e) => upd('ctxProspect', e.target.value)}
                  placeholder="Who should reps practice with?"
                  maxLength={300}
                  className={fieldBase}
                />
              </div>
              <div>
                <FieldMeta label="Objections" />
                <CreateCourseComposerField
                  size="compact"
                  value={state.ctxObjections}
                  onChange={(v) => upd('ctxObjections', v)}
                  placeholder="Objections or questions to include"
                  maxLength={600}
                  modalTitle="Objections"
                />
              </div>
              <div>
                <FieldMeta label="Phrases" />
                <CreateCourseComposerField
                  size="compact"
                  value={state.ctxPhrases}
                  onChange={(v) => upd('ctxPhrases', v)}
                  placeholder="Phrases to use or avoid"
                  maxLength={600}
                  modalTitle="Phrases"
                />
              </div>
              <div>
                <FieldMeta label="Strong response" />
                <CreateCourseComposerField
                  size="compact"
                  value={state.successStrong}
                  onChange={(v) => upd('successStrong', v)}
                  placeholder="What a strong response sounds like"
                  maxLength={600}
                  modalTitle="Strong response"
                />
              </div>
              <div>
                <FieldMeta label="Weak response" />
                <CreateCourseComposerField
                  size="compact"
                  value={state.successWeak}
                  onChange={(v) => upd('successWeak', v)}
                  placeholder="What a weak response sounds like"
                  maxLength={600}
                  modalTitle="Weak response"
                />
              </div>
            </div>
          </details>
        </div>
      )
    }

    // Structure step (plan preview before generate)
    return (
      <div className="flex flex-col gap-6">
        <div>
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Step 5 of 5
          </p>
          <h2 className="mt-1 text-sn-xl font-bold tracking-tight text-[color:var(--t1)]">
            Course structure
          </h2>
          <p className="mt-1.5 max-w-[52ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
            {planning
              ? 'Hang tight while we draft modules and lessons from your brief and Company Information.'
              : 'Edit titles, descriptions, and lessons below. Generate turns this plan into full lesson content.'}
          </p>
        </div>

        {!planning && planOutline ? (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 p-4">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Course title
              </span>
              <input
                type="text"
                value={planOutline.course_title}
                onChange={(e) => {
                  const next = e.target.value
                  updatePlanOutline((p) => ({ ...p, course_title: next }))
                  setState((s) => ({ ...s, courseName: next }))
                }}
                className={cn(STRUCTURE_INPUT, 'mt-1.5 font-semibold')}
                maxLength={200}
                placeholder="Course title"
                aria-label="Course title"
              />
            </label>
            <label className="mt-3 block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Course description
              </span>
              <textarea
                value={planOutline.course_description || ''}
                onChange={(e) =>
                  updatePlanOutline((p) => ({ ...p, course_description: e.target.value }))
                }
                rows={2}
                className={cn(STRUCTURE_INPUT, 'mt-1.5 resize-y leading-relaxed')}
                maxLength={2000}
                placeholder="What reps will learn in this course"
                aria-label="Course description"
              />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StructureMetric label="Modules" value={planOutline.module_count} />
              <StructureMetric label="Lessons" value={planOutline.lesson_count} />
              <StructureMetric label="Knowledge checks" value={planOutline.quiz_count} />
              <StructureMetric label="Voice certs" value={planOutline.cert_count} />
            </div>
            <p className="mt-3 text-sn-xs text-[color:var(--t3)]">
              Estimated learner time ·{' '}
              {(() => {
                const mins =
                  (planOutline.lesson_count || 0) * Math.max(1, state.durationPerLesson || 8)
                const tenths = Math.round((mins / 60) * 10) / 10
                return mins < 45
                  ? `${mins} min`
                  : `about ${Number.isInteger(tenths) ? tenths : tenths.toFixed(1)} ${tenths === 1 ? 'hour' : 'hours'}`
              })()}
            </p>
          </div>
        ) : !planning ? (
          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-3">
            <p className="text-sn-sm text-[color:var(--t2)]">{liveSummary}</p>
          </div>
        ) : null}

        <PlanningCurriculumPanel active={planning} />

        {planError ? (
          <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--r)_28%,var(--line2))] bg-[color:var(--rt)]/40 px-4 py-3">
            <p className="text-sn-sm font-medium text-[color:var(--r)]">Could not plan this course</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{planError}</p>
            <button
              type="button"
              onClick={() => {
                failedPlanFpRef.current = null
                setPlanFingerprint(null)
                void requestPlanOutline(true)
              }}
              className="mt-3 text-sn-sm font-semibold text-[color:var(--blue)] hover:underline"
            >
              Try again
            </button>
          </div>
        ) : null}

        {!planning && planOutline?.modules?.length ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Modules
              </p>
              <button
                type="button"
                onClick={() => {
                  updatePlanOutline((p) => ({
                    ...p,
                    modules: [
                      ...p.modules,
                      blankModule(
                        p.modules.length,
                        state.lessonsPerModule || 3,
                        state.durationPerLesson || 8,
                      ),
                    ],
                  }))
                  setOpenModuleIdx(planOutline.modules.length)
                }}
                disabled={planOutline.modules.length >= 24}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-2.5 py-1.5 text-sn-xs font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="size-3.5" aria-hidden />
                Add module
              </button>
            </div>
            {lessonPlansSupported ? (
              <LessonPlanPreviewBar
                modules={planOutline.modules}
                busy={previewingLessons}
                error={lessonPreviewError}
                onPreview={() => void requestLessonPlans()}
              />
            ) : null}
            <div className="flex flex-col gap-2">
              {planOutline.modules.map((mod, idx) => {
                const open = openModuleIdx === idx
                const lessonCount = mod.lessons?.length ?? 0
                return (
                  <div
                    key={`module-${idx}`}
                    className={cn(
                      'overflow-hidden rounded-xl border transition-colors',
                      open
                        ? 'border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:var(--s1)]'
                        : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
                    )}
                  >
                    <div className="flex items-start gap-3 px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => setOpenModuleIdx(open ? null : idx)}
                        aria-expanded={open}
                        aria-label={open ? `Collapse module ${idx + 1}` : `Expand module ${idx + 1}`}
                        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:var(--s2)] text-sn-xs font-semibold tabular-nums text-[color:var(--t1)] shadow-[inset_0_0_0_1px_var(--line2)] transition-colors hover:bg-[color:var(--s3)]"
                      >
                        {idx + 1}
                      </button>
                      <div className="min-w-0 flex-1 space-y-2">
                        <input
                          type="text"
                          value={mod.title}
                          onChange={(e) => {
                            const title = e.target.value
                            updatePlanOutline((p) => ({
                              ...p,
                              modules: p.modules.map((m, i) =>
                                i === idx ? { ...m, title } : m,
                              ),
                            }))
                          }}
                          className={cn(STRUCTURE_INPUT, 'font-semibold')}
                          maxLength={200}
                          placeholder={`Module ${idx + 1} title`}
                          aria-label={`Module ${idx + 1} title`}
                        />
                        {open ? (
                          <textarea
                            value={mod.description || ''}
                            onChange={(e) => {
                              const description = e.target.value
                              updatePlanOutline((p) => ({
                                ...p,
                                modules: p.modules.map((m, i) =>
                                  i === idx ? { ...m, description } : m,
                                ),
                              }))
                            }}
                            rows={2}
                            className={cn(STRUCTURE_INPUT, 'resize-y text-sn-xs leading-relaxed')}
                            maxLength={2000}
                            placeholder="What this module covers"
                            aria-label={`Module ${idx + 1} description`}
                          />
                        ) : mod.description ? (
                          <p className="line-clamp-2 text-sn-xs leading-relaxed text-[color:var(--t2)]">
                            {mod.description}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                        <span className="rounded-md bg-[color:var(--s2)] px-2 py-0.5 text-sn-xs tabular-nums text-[color:var(--t2)]">
                          {lessonCount} lesson{lessonCount === 1 ? '' : 's'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (planOutline.modules.length <= 1) return
                              updatePlanOutline((p) => ({
                                ...p,
                                modules: p.modules.filter((_, i) => i !== idx),
                              }))
                              setOpenModuleIdx((cur) => {
                                if (cur == null) return cur
                                if (cur === idx) return Math.max(0, idx - 1)
                                if (cur > idx) return cur - 1
                                return cur
                              })
                            }}
                            disabled={planOutline.modules.length <= 1}
                            className="rounded-md p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--r)] disabled:cursor-not-allowed disabled:opacity-30"
                            aria-label={`Remove module ${idx + 1}`}
                            title="Remove module"
                          >
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpenModuleIdx(open ? null : idx)}
                            aria-expanded={open}
                            aria-label={open ? 'Collapse lessons' : 'Expand lessons'}
                            className="rounded-md p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                          >
                            <ChevronRight
                              className={cn(
                                'size-4 transition-transform',
                                open && 'rotate-90',
                              )}
                              aria-hidden
                            />
                          </button>
                        </div>
                      </div>
                    </div>
                    {open ? (
                      <div className="border-t border-[color:var(--line2)] bg-[color:var(--s2)]/35 px-4 py-3">
                        <ol className="flex flex-col gap-2">
                          {(mod.lessons || []).map((les, li) => {
                            const planKey = `${idx}-${li}`
                            const planOpen = openLessonPlanKey === planKey
                            return (
                              <li key={`lesson-${idx}-${li}`}>
                                <div className="flex items-center gap-2">
                                  <span className="w-5 shrink-0 text-right text-sn-xs tabular-nums text-[color:var(--t3)]">
                                    {li + 1}
                                  </span>
                                  <input
                                    type="text"
                                    value={les.title}
                                    onChange={(e) => {
                                      const title = e.target.value
                                      updatePlanOutline((p) => ({
                                        ...p,
                                        modules: p.modules.map((m, i) =>
                                          i === idx
                                            ? {
                                                ...m,
                                                lessons: (m.lessons || []).map((l, j) =>
                                                  j === li ? { ...l, title } : l,
                                                ),
                                              }
                                            : m,
                                        ),
                                      }))
                                    }}
                                    className={cn(STRUCTURE_INPUT, 'flex-1 py-1.5')}
                                    maxLength={200}
                                    placeholder={`Lesson ${li + 1} title`}
                                    aria-label={`Module ${idx + 1} lesson ${li + 1} title`}
                                  />
                                  {lessonPlansSupported && les.plan ? (
                                    <button
                                      type="button"
                                      onClick={() => setOpenLessonPlanKey(planOpen ? null : planKey)}
                                      aria-expanded={planOpen}
                                      className={cn(
                                        'shrink-0 rounded-md px-2 py-1 text-sn-xs font-medium tabular-nums transition-colors',
                                        planOpen
                                          ? 'bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[inset_0_0_0_1px_var(--line2)]'
                                          : 'text-[color:var(--t2)] hover:bg-[color:var(--s1)] hover:text-[color:var(--t1)]',
                                      )}
                                    >
                                      {les.plan.key_points.length} key points
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if ((mod.lessons || []).length <= 1) return
                                      updatePlanOutline((p) => ({
                                        ...p,
                                        modules: p.modules.map((m, i) =>
                                          i === idx
                                            ? {
                                                ...m,
                                                lessons: (m.lessons || []).filter((_, j) => j !== li),
                                              }
                                            : m,
                                        ),
                                      }))
                                    }}
                                    disabled={(mod.lessons || []).length <= 1}
                                    className="rounded-md p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s1)] hover:text-[color:var(--r)] disabled:cursor-not-allowed disabled:opacity-30"
                                    aria-label={`Remove lesson ${li + 1}`}
                                    title="Remove lesson"
                                  >
                                    <Trash2 className="size-3.5" aria-hidden />
                                  </button>
                                </div>
                                {lessonPlansSupported && les.plan && planOpen ? (
                                  <div className="pl-7">
                                    <LessonPlanEditor
                                      plan={les.plan}
                                      label={`Module ${idx + 1} lesson ${li + 1}`}
                                      onChange={(next) =>
                                        updatePlanOutline((p) => ({
                                          ...p,
                                          modules: p.modules.map((m, i) =>
                                            i === idx
                                              ? {
                                                  ...m,
                                                  lessons: (m.lessons || []).map((l, j) =>
                                                    j === li ? { ...l, plan: next } : l,
                                                  ),
                                                }
                                              : m,
                                          ),
                                        }))
                                      }
                                    />
                                  </div>
                                ) : null}
                              </li>
                            )
                          })}
                        </ol>
                        <button
                          type="button"
                          onClick={() => {
                            updatePlanOutline((p) => ({
                              ...p,
                              modules: p.modules.map((m, i) =>
                                i === idx
                                  ? {
                                      ...m,
                                      lessons: [
                                        ...(m.lessons || []),
                                        blankLesson(
                                          (m.lessons || []).length,
                                          state.durationPerLesson || 8,
                                        ),
                                      ],
                                    }
                                  : m,
                              ),
                            }))
                          }}
                          disabled={(mod.lessons || []).length >= 12}
                          className="mt-3 inline-flex items-center gap-1.5 text-sn-xs font-semibold text-[color:var(--blue)] transition-colors hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Plus className="size-3.5" aria-hidden />
                          Add lesson
                        </button>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </div>
        ) : null}

        {!planning && planOutline ? (
          <VisualAssetsPanel
            assetIds={visualAssetIds}
            onAssetIdsChange={setVisualAssetIds}
            sourceText={notesWithAudienceContext}
            className="rounded-xl border border-[color:var(--line2)] p-4"
          />
        ) : null}

        {error ? (
          <div className="rounded-xl border border-[color:var(--line2)] px-4 py-3 text-sn-sm text-[color:var(--r)]">
            {error}
          </div>
        ) : null}
      </div>
    )
  }

  // ── Layout ────────────────────────────────────────────────────────────────

  return (
    <div
      className="sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]"
      style={{ fontFamily: 'var(--font-inter, system-ui, sans-serif)' }}
    >
      <header className="shrink-0 px-5 py-5 sm:px-8">
        <div className="mx-auto flex w-full max-w-[1040px] items-start justify-between gap-4">
          <div>
            <p className="text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Library
            </p>
            <h1 className="mt-1 text-sn-xl font-semibold tracking-tight text-[color:var(--t1)]">
              Create course
            </h1>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          >
            Save and exit
          </button>
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1040px] px-5 py-4 sm:px-8 sm:py-6">
          {building || completedCourseId || fatalGenerationError ? (
            <div className="min-h-[640px] rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-8 py-10">
              {renderStep()}
            </div>
          ) : (
            <div className="flex min-h-[640px] flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
              <div className="shrink-0 px-4 pt-3 sm:px-6">
                <StepStrip
                  step={step}
                  missingRequired={missingRequired}
                  onSelect={goToCompletedStep}
                />
              </div>

              {onboardingRampNote ? (
                <div className="mx-4 mt-3 flex items-start gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 sm:mx-6">
                  <Dna className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{onboardingRampNote}</p>
                </div>
              ) : null}

              <div className="min-h-0 flex-1 px-8 py-8 sm:px-10">{renderStep()}</div>

              <footer className="relative z-[80] mt-auto flex shrink-0 flex-col gap-3 border-t border-[color:var(--line2)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <p className="min-w-0 text-sn-sm text-[color:var(--t2)]">{liveSummary}</p>
                <div className="flex shrink-0 items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={step === 0 ? handleClose : () => setStep((s) => Math.max(0, s - 1) as WizardStep)}
                    className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                  >
                    Back
                  </button>
                  {step < 4 ? (
                    <button
                      type="button"
                      disabled={!canProceed()}
                      onClick={advance}
                      className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Continue
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={planning || !planOutline?.modules?.length}
                      onClick={() => void generate()}
                      className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {planning ? 'Planning…' : 'Generate course'}
                    </button>
                  )}
                </div>
              </footer>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
