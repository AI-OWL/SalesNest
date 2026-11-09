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
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { companyDnaQueryKeys, companyDnaStaleMs, loadCompanyDnaWire } from '@/lib/companyDnaQuery'
import { postStartLibraryCourseJob } from '@/lib/api/companyDna'
import { authFetch } from '@/lib/api/authFetch'
import { fetchLibraryCourseById, verifyLibraryCourseExists } from '@/lib/library/fetchLibraryCourseById'
import {
  ensureNewHireProgram,
  patchLibraryCourseTitle,
  pollNewHireContentStatus,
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
import type { LibraryCourseJobStatusWire } from '@/types/companyDna'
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
import { ProgressLoadingState } from '@/components/ui/progress-loading-state'
import { normalizeLibraryAudienceTag } from '@/lib/library/libraryAudienceLabels'
import {
  libraryJobActiveStepIndex,
  newHireActiveStepIndex,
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
  { short: 'Review', full: 'Review & generate' },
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

// ─── Review row ───────────────────────────────────────────────────────────────

function ReviewRow({
  label,
  value,
  editing,
  onToggle,
  children,
  isLast,
}: {
  label: string
  value: string
  editing: boolean
  onToggle: () => void
  children: React.ReactNode
  isLast?: boolean
}) {
  const empty = !value.trim()
  return (
    <div
      className={cn(
        'px-5 py-4',
        !isLast && 'border-b border-[color:var(--line2)]',
        editing && 'bg-[color:var(--s2)]/40',
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-sn-xs text-[color:var(--t3)]">{label}</p>
          {!editing ? (
            <p
              className={cn(
                'mt-1 text-sn-sm leading-relaxed',
                empty ? 'text-[color:var(--a)]' : 'text-[color:var(--t1)]',
              )}
            >
              {empty ? 'Not set' : value}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="shrink-0 text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>
      {editing ? <div className="mt-3">{children}</div> : null}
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
}: {
  pct: number
  label: string
  title?: string
  checklistMode: CourseBuildChecklistMode
  activeChecklistIndex: number
}) {
  return (
    <ProgressLoadingState
      title={title}
      label={label}
      pct={pct}
      className="flex-1 py-24"
      centerIcon={Layers}
      checklistSteps={stepsForBuildMode(checklistMode)}
      activeChecklistIndex={activeChecklistIndex}
    />
  )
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
const textareaBase = cn(fieldBase, 'min-h-[72px] resize-y')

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
  const [state, setState] = useState<WizardState>(INITIAL)
  const [customAudienceText, setCustomAudienceText] = useState('')
  const [showCustomAudience, setShowCustomAudience] = useState(false)
  const [topicInput, setTopicInput] = useState('')
  const [reviewEdit, setReviewEdit] = useState<string | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [building, setBuilding] = useState(false)
  const [buildPct, setBuildPct] = useState(0)
  const [buildLabel, setBuildLabel] = useState('Starting…')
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

  // Seed practice topics from Company Information when the user reaches the topics step
  useEffect(() => {
    if (step !== 3) return
    setState((p) => {
      if (p.learningFocus.length > 0) return p
      const seed = suggestions.slice(0, Math.min(3, TOPIC_SELECT_MAX))
      if (!seed.length) return p
      return { ...p, learningFocus: seed }
    })
  }, [step, suggestions])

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
  const liveSummary = `${state.numModules} modules · ${totalLessons} lessons · ${hoursLabel}`

  const goToCompletedStep = (index: number) => {
    if (index < step) setStep(index as WizardStep)
  }

  const advance = () => {
    if (!canProceed()) return
    if (step === 0) {
      if (showCustomAudience && customAudienceText.trim()) {
        upd('audienceCustom', customAudienceText.trim())
      }
      upd('team', 'sales')
    }
    if (step === 3 && topicInput.trim().length >= 3) {
      const t = topicInput.trim()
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

  const toggleTopic = (t: string) =>
    setState((p) => {
      if (p.learningFocus.includes(t)) {
        return { ...p, learningFocus: p.learningFocus.filter((x) => x !== t) }
      }
      if (p.learningFocus.length >= TOPIC_SELECT_MAX) return p
      return { ...p, learningFocus: [...p.learningFocus, t] }
    })

  const toggleInList = (field: 'sellingSituations' | 'skillFocus', v: string) =>
    setState((p) => ({
      ...p,
      [field]: p[field].includes(v) ? p[field].filter((x) => x !== v) : [...p[field], v],
    }))

  const generateStandardNewHireProgram = useCallback(async (titleOverride?: string) => {
    setBuilding(true)
    setBuildingTitle('Building your course…')
    setError(null)
    setCompletedCourseId(null)
    setCompletedCourseResolved(false)
    setCompletedModuleCount(0)
    setCompletedModulesWithLessons(0)
    setContentWarning(null)
    setBuildChecklistMode('new_hire')
    setBuildChecklistIndex(0)
    setBuildPct(0)
    setBuildLabel('Creating standard Sales Ramp…')

    const wizardTitle = (titleOverride ?? state.courseName).trim()
    const ensured = await ensureNewHireProgram({
      displayTitle: wizardTitle.length >= 3 ? wizardTitle : undefined,
      createNew: true,
    })
    if (!ensured.ok || !ensured.courseId) {
      const friendly =
        ensured.error ??
        "Generation didn't complete. This is on our side, not your setup. Try again, and contact support if it keeps failing."
      setBuilding(false)
      setError(friendly)
      setFatalGenerationError(friendly)
      return
    }

    const courseId = ensured.courseId
    if (wizardTitle.length >= 3) {
      const renamed = await patchLibraryCourseTitle(courseId, wizardTitle)
      if (!renamed.ok) {
        console.warn('[CourseCreationWizard] failed to apply course title', renamed.error)
      }
    }
    if (!ensured.contentQueued) {
      setBuildLabel('Confirming your course…')
      await applyVerifiedCourseCompletion({
        courseId,
        moduleCount: STANDARD_NEW_HIRE_MODULE_COUNT,
        modulesWithLessons: STANDARD_NEW_HIRE_MODULE_COUNT,
        dispatchComplete: true,
      })
      setBuilding(false)
      return
    }

    for (let i = 0; i < 120; i++) {
      const st = await pollNewHireContentStatus()
      if (st.error) {
        setBuilding(false)
        setError(st.error)
        setFatalGenerationError(st.error)
        return
      }
      setBuildPct(st.percent)
      setBuildChecklistIndex(newHireActiveStepIndex(st.percent, st.modulesTotal))
      setBuildLabel(
        st.modulesTotal > 0
          ? `Generating lessons (${st.modulesDone}/${st.modulesTotal})…`
          : 'Generating lesson content…',
      )
      if (st.status === 'complete') {
        const total = st.modulesTotal || STANDARD_NEW_HIRE_MODULE_COUNT
        const done = st.modulesDone
        if (total > 0 && done === 0) {
          setBuilding(false)
          setError(
            'Program outline was saved but lesson generation did not finish. Open the course from Library to retry, or contact support if this keeps failing.',
          )
          window.dispatchEvent(new CustomEvent('library-modules-changed'))
          return
        }
        setBuildLabel('Confirming your course…')
        await applyVerifiedCourseCompletion({
          courseId,
          moduleCount: total,
          modulesWithLessons: done,
          warning:
            done > 0 && done < total
              ? `Lesson content was only generated for ${done} of ${total} modules. Open the course to finish the rest.`
              : null,
          dispatchComplete: true,
        })
        setBuilding(false)
        return
      }
      if (st.status === 'failed') {
        setBuilding(false)
        const msg = st.error ?? 'Lesson generation failed. Open the course to retry empty modules.'
        setError(msg)
        setFatalGenerationError(msg)
        return
      }
      await new Promise((r) => setTimeout(r, 3000))
    }

    setBuildLabel('Confirming your course…')
    await applyVerifiedCourseCompletion({
      courseId,
      moduleCount: STANDARD_NEW_HIRE_MODULE_COUNT,
      modulesWithLessons: 0,
      warning:
        'Program scaffolding is ready; lesson generation is still running. Open the course to check progress.',
    })
    setBuilding(false)
  }, [state.courseName, applyVerifiedCourseCompletion])

  const generate = useCallback(async () => {
    const resolvedCourseName =
      state.courseName.trim().length >= 3
        ? state.courseName.trim()
        : suggestedCourseName(dna?.company_name, state.audienceType, state.audienceCustom)

    if (resolvedCourseName !== state.courseName.trim()) {
      setState((p) => ({ ...p, courseName: resolvedCourseName }))
    }

    if (useStandardNewHireProgram) {
      await generateStandardNewHireProgram(resolvedCourseName)
      return
    }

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
    const brief = [
      resolvedCourseName && `Course: ${resolvedCourseName}`,
      state.courseGoal && `Goal: ${state.courseGoal}`,
      state.expectations && `Expected outcomes: ${state.expectations}`,
      `Difficulty: ${state.difficulty}`,
      `Audience: ${aud}`,
      `Team: ${tm}`,
      `${state.numModules} modules · ${state.lessonsPerModule} lessons each · ${state.durationPerLesson} min/lesson`,
      state.sellingSituations.length > 0 && `Selling situations to practice: ${state.sellingSituations.join(', ')}`,
      state.skillFocus.length > 0 && `Skill focus: ${state.skillFocus.join(', ')}`,
      state.ctxProduct && `Product/service/offer to reference: ${state.ctxProduct}`,
      state.ctxProspect && `Prospect type to practice with: ${state.ctxProspect}`,
      state.ctxObjections && `Objections/questions to include: ${state.ctxObjections}`,
      state.ctxPhrases && `Phrases to use or avoid: ${state.ctxPhrases}`,
      state.learningFocus.length > 0 && `Topics: ${state.learningFocus.join(', ')}`,
      state.successStrong && `A strong response sounds like: ${state.successStrong}`,
      state.successWeak && `A weak response sounds like: ${state.successWeak}`,
      `Practice format: ${state.generateFormat === 'all' ? 'knowledge check, practice, and written drill' : state.generateFormat === 'roleplay' ? 'practice' : state.generateFormat === 'quiz' ? 'knowledge check' : 'written drill'}`,
      state.extraNotes && `Notes: ${state.extraNotes}`,
    ].filter(Boolean).join('\n')

    const fd = new FormData()
    fd.set('wizard_brief', brief)
    fd.set('course_title', resolvedCourseName)
    fd.set('outcome', state.courseGoal || resolvedCourseName)
    fd.set('audience_type', aud)
    fd.set('team', tm)
    fd.set('extract_goals', JSON.stringify([...state.skillFocus, ...state.sellingSituations, ...state.learningFocus].slice(0, 8)))
    fd.set('audience', JSON.stringify([aud]))
    fd.set('pasted_text', state.extraNotes || '')
    fd.set('format', state.generateFormat === 'all' ? 'mixed' : state.generateFormat)
    if (libraryAudience) fd.set('library_audience', libraryAudience)
    fd.set('difficulty', state.difficulty)
    fd.set('expectations', state.expectations || state.courseGoal || '')
    fd.set('num_modules', String(state.numModules))
    fd.set('lessons_per_module', String(state.lessonsPerModule))
    fd.set('duration_per_lesson', String(state.durationPerLesson))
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
  }, [state, dna?.company_name, useStandardNewHireProgram, generateStandardNewHireProgram])

  // Display labels for review
  const audienceLabel =
    state.audienceCustom || AUDIENCE_OPTIONS.find((o) => o.id === state.audienceType)?.label || state.audienceType
  const teamLabel =
    state.teamCustom || TEAM_OPTIONS.find((o) => o.id === state.team)?.label || state.team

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
        />
      )
    }

    if (step === 0) {
      return (
        <div
          role="radiogroup"
          aria-label="Audience type"
          className="flex flex-col gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <StepHeading
            title="Who is this course for?"
            sub="The content adapts to the learner. New hires get full foundations; existing reps get targeted depth."
          />
          {AUDIENCE_OPTIONS.map((o) => (
            <AudienceCard
              key={o.id}
              option={o}
              selected={state.audienceType === o.id && !showCustomAudience}
              onClick={() => {
                upd('audienceType', o.id)
                setShowCustomAudience(false)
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
      )
    }

    if (step === 1) return (
      <div className="flex flex-col gap-4">
        <div>
          <FieldMeta label="Course name" hint="Required" />
          <input
            autoFocus
            value={state.courseName}
            onChange={(e) => upd('courseName', e.target.value)}
            placeholder="e.g. Discovery onboarding"
            maxLength={120}
            className={fieldBase}
          />
        </div>
        <div>
          <FieldMeta label="Goal" />
          <textarea
            value={state.courseGoal}
            onChange={(e) => upd('courseGoal', e.target.value)}
            placeholder="What should reps be able to do after this course?"
            maxLength={600}
            rows={2}
            className={textareaBase}
          />
        </div>
        <div>
          <FieldMeta label="Expected outcomes" />
          <textarea
            value={state.expectations}
            onChange={(e) => upd('expectations', e.target.value)}
            placeholder="Specific outcomes, if you have them"
            maxLength={600}
            rows={2}
            className={textareaBase}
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
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-sn-sm text-[color:var(--blue)] hover:underline [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
            <span className="font-medium">Advanced</span>
            <span className="font-normal">Selling situation and skill focus</span>
          </summary>
          <div className="mt-4 flex flex-col gap-4">
            <div>
              <FieldMeta label="Selling situation" />
              <div className="flex flex-wrap gap-2">
                {SELLING_SITUATIONS.map((s) => {
                  const on = state.sellingSituations.includes(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleInList('sellingSituations', s)}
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
              </div>
            </div>
            <div>
              <FieldMeta label="Skill focus" />
              <div className="flex flex-wrap gap-2">
                {SKILL_FOCUS_OPTIONS.map((s) => {
                  const on = state.skillFocus.includes(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleInList('skillFocus', s)}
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
              </div>
            </div>
          </div>
        </details>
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
                {STANDARD_NEW_HIRE_MODULE_COUNT} modules with guided practice and a voice check on each.
              </p>
              <p className="mt-1 text-sn-sm text-[color:var(--t3)]">
                Company Information, role, ICP, product, objections, and methodology.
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
          {brandNewHire ? (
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
      const customTopics = state.learningFocus.filter((f) => !suggestions.includes(f))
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
            </p>
            {atTopicMax ? <p className="mb-3 text-sn-sm text-[color:var(--t3)]">{topicLimitHint}</p> : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-8">
              {suggestions.map((s) => renderTopicCheck(s))}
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
                placeholder="Discovery call structure"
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
            <textarea
              value={state.extraNotes}
              onChange={(e) => upd('extraNotes', e.target.value)}
              placeholder="Must cover scenarios, tone, or edge cases"
              maxLength={2000}
              rows={3}
              className={textareaBase}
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
                <textarea
                  value={state.ctxObjections}
                  onChange={(e) => upd('ctxObjections', e.target.value)}
                  placeholder="Objections or questions to include"
                  maxLength={600}
                  rows={2}
                  className={textareaBase}
                />
              </div>
              <div>
                <FieldMeta label="Phrases" />
                <textarea
                  value={state.ctxPhrases}
                  onChange={(e) => upd('ctxPhrases', e.target.value)}
                  placeholder="Phrases to use or avoid"
                  maxLength={600}
                  rows={2}
                  className={textareaBase}
                />
              </div>
              <div>
                <FieldMeta label="Strong response" />
                <textarea
                  value={state.successStrong}
                  onChange={(e) => upd('successStrong', e.target.value)}
                  placeholder="What a strong response sounds like"
                  maxLength={600}
                  rows={2}
                  className={textareaBase}
                />
              </div>
              <div>
                <FieldMeta label="Weak response" />
                <textarea
                  value={state.successWeak}
                  onChange={(e) => upd('successWeak', e.target.value)}
                  placeholder="What a weak response sounds like"
                  maxLength={600}
                  rows={2}
                  className={textareaBase}
                />
              </div>
            </div>
          </details>
        </div>
      )
    }

    const toggleReview = (id: string) => setReviewEdit((p) => (p === id ? null : id))
    const reviewModuleMax =
      brandNewHire && newHireScopeMode === 'custom'
        ? NEW_HIRE_EXTENDED_MODULE_COUNT
        : CUSTOM_COURSE_MAX_MODULE_COUNT
    const difficultyLabel =
      state.difficulty === 'foundational'
        ? 'Foundational'
        : state.difficulty === 'advanced'
          ? 'Advanced'
          : 'Standard'

    return (
      <div className="flex flex-col gap-6">
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Confirm your course details. Edit any row without leaving this step.
        </p>

        <div className="overflow-hidden rounded-lg border border-[color:var(--line2)]">
          <ReviewRow
            label="Audience"
            value={audienceLabel}
            editing={reviewEdit === 'audience'}
            onToggle={() => toggleReview('audience')}
          >
            <div role="radiogroup" className="flex flex-col gap-2">
              {AUDIENCE_OPTIONS.map((o) => (
                <AudienceCard
                  key={o.id}
                  option={o}
                  selected={state.audienceType === o.id && !showCustomAudience}
                  onClick={() => {
                    upd('audienceType', o.id)
                    setShowCustomAudience(false)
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
            </div>
          </ReviewRow>

          <ReviewRow
            label="Course name"
            value={state.courseName.trim()}
            editing={reviewEdit === 'name'}
            onToggle={() => toggleReview('name')}
          >
            <input
              value={state.courseName}
              onChange={(e) => upd('courseName', e.target.value)}
              maxLength={120}
              className={fieldBase}
            />
          </ReviewRow>

          <ReviewRow
            label="Goal"
            value={state.courseGoal}
            editing={reviewEdit === 'goal'}
            onToggle={() => toggleReview('goal')}
          >
            <textarea
              value={state.courseGoal}
              onChange={(e) => upd('courseGoal', e.target.value)}
              maxLength={600}
              rows={3}
              className={textareaBase}
            />
          </ReviewRow>

          <ReviewRow
            label="Expected outcomes"
            value={state.expectations}
            editing={reviewEdit === 'outcomes'}
            onToggle={() => toggleReview('outcomes')}
          >
            <textarea
              value={state.expectations}
              onChange={(e) => upd('expectations', e.target.value)}
              maxLength={600}
              rows={3}
              className={textareaBase}
            />
          </ReviewRow>

          <ReviewRow
            label="Difficulty"
            value={difficultyLabel}
            editing={reviewEdit === 'difficulty'}
            onToggle={() => toggleReview('difficulty')}
          >
            <div className="flex overflow-hidden rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)]">
              {(['foundational', 'standard', 'advanced'] as const).map((id, i) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => upd('difficulty', id)}
                  className={cn(
                    'flex-1 px-3 py-2 text-sn-sm capitalize transition-colors',
                    i > 0 && 'border-l border-[color:var(--line2)]',
                    state.difficulty === id
                      ? 'bg-[color:var(--blue)] font-medium text-white'
                      : 'text-[color:var(--t3)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]',
                  )}
                >
                  {id}
                </button>
              ))}
            </div>
          </ReviewRow>

          <ReviewRow
            label="Length"
            value={
              useStandardNewHireProgram
                ? standardNewHireScopeLabel()
                : customScopeLabel(state.numModules, state.lessonsPerModule, state.durationPerLesson)
            }
            editing={reviewEdit === 'length'}
            onToggle={() => toggleReview('length')}
          >
            <div className="flex flex-col gap-3">
              <CounterRow
                label="Modules"
                value={state.numModules}
                min={1}
                max={reviewModuleMax}
                unit=""
                onChange={(v) => {
                  setNewHireScopeMode('custom')
                  upd('numModules', v)
                }}
              />
              <CounterRow
                label="Lessons per module"
                value={state.lessonsPerModule}
                min={1}
                max={6}
                unit=""
                onChange={(v) => {
                  setNewHireScopeMode('custom')
                  upd('lessonsPerModule', v)
                }}
              />
              <CounterRow
                label="Minutes per lesson"
                value={state.durationPerLesson}
                min={5}
                max={30}
                unit="min"
                onChange={(v) => {
                  setNewHireScopeMode('custom')
                  upd('durationPerLesson', v)
                }}
              />
            </div>
          </ReviewRow>

          <ReviewRow
            label="Topics"
            value={state.learningFocus.join(', ')}
            editing={reviewEdit === 'topics'}
            onToggle={() => toggleReview('topics')}
          >
            <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
              {[...suggestions, ...state.learningFocus.filter((f) => !suggestions.includes(f))].map((label) => {
                const isSelected = state.learningFocus.includes(label)
                const atMax = state.learningFocus.length >= TOPIC_SELECT_MAX
                const disabled = !isSelected && atMax
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleTopic(label)}
                    className={cn(
                      'flex min-h-9 items-center gap-2.5 rounded-lg px-1 py-1.5 text-left hover:bg-[color:var(--s2)]',
                      disabled && 'cursor-not-allowed opacity-40',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-4 shrink-0 items-center justify-center rounded border',
                        isSelected
                          ? 'border-[color:var(--blue)] bg-[color:var(--blue)]'
                          : 'border-[color:var(--t3)]',
                      )}
                    >
                      {isSelected ? <Check className="size-3 text-white" aria-hidden /> : null}
                    </span>
                    <span className="text-sn-sm text-[color:var(--t1)]">{label}</span>
                  </button>
                )
              })}
            </div>
          </ReviewRow>

          <ReviewRow
            label="Notes"
            value={state.extraNotes}
            editing={reviewEdit === 'notes'}
            onToggle={() => toggleReview('notes')}
            isLast
          >
            <textarea
              value={state.extraNotes}
              onChange={(e) => upd('extraNotes', e.target.value)}
              maxLength={2000}
              rows={3}
              className={textareaBase}
            />
          </ReviewRow>
        </div>

        <div>
          <FieldMeta label="Generate as" />
          <div className="flex overflow-hidden rounded-lg border border-[color:var(--line2)]">
            {FORMAT_OPTIONS.map((f, i) => (
              <button
                key={f.id}
                type="button"
                onClick={() => upd('generateFormat', f.id)}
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
        </div>

        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-sn-sm text-[color:var(--blue)] hover:underline [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
            <span className="font-medium">Advanced</span>
            <span className="font-normal">Selling situation, skill focus, and context</span>
          </summary>
          <div className="mt-4 flex flex-col gap-4 rounded-lg border border-[color:var(--line2)] px-5 py-4">
            <div>
              <FieldMeta label="Selling situation" />
              <div className="flex flex-wrap gap-2">
                {SELLING_SITUATIONS.map((s) => {
                  const on = state.sellingSituations.includes(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleInList('sellingSituations', s)}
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
              </div>
            </div>
            <div>
              <FieldMeta label="Skill focus" />
              <div className="flex flex-wrap gap-2">
                {SKILL_FOCUS_OPTIONS.map((s) => {
                  const on = state.skillFocus.includes(s)
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleInList('skillFocus', s)}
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
              </div>
            </div>
            <div>
              <FieldMeta label="Product or offer" />
              <input value={state.ctxProduct} onChange={(e) => upd('ctxProduct', e.target.value)} maxLength={300} className={fieldBase} />
            </div>
            <div>
              <FieldMeta label="Prospect type" />
              <input value={state.ctxProspect} onChange={(e) => upd('ctxProspect', e.target.value)} maxLength={300} className={fieldBase} />
            </div>
            <div>
              <FieldMeta label="Objections" />
              <textarea value={state.ctxObjections} onChange={(e) => upd('ctxObjections', e.target.value)} maxLength={600} rows={2} className={textareaBase} />
            </div>
            <div>
              <FieldMeta label="Phrases" />
              <textarea value={state.ctxPhrases} onChange={(e) => upd('ctxPhrases', e.target.value)} maxLength={600} rows={2} className={textareaBase} />
            </div>
            <div>
              <FieldMeta label="Strong response" />
              <textarea value={state.successStrong} onChange={(e) => upd('successStrong', e.target.value)} maxLength={600} rows={2} className={textareaBase} />
            </div>
            <div>
              <FieldMeta label="Weak response" />
              <textarea value={state.successWeak} onChange={(e) => upd('successWeak', e.target.value)} maxLength={600} rows={2} className={textareaBase} />
            </div>
          </div>
        </details>

        {error ? (
          <div className="mt-4 rounded-lg border border-[color:var(--line2)] px-4 py-3 text-sn-sm text-[color:var(--r)]">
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
                      onClick={() => void generate()}
                      className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
                    >
                      Generate course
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
