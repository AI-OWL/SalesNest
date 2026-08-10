'use client'

/**
 * CourseCreationWizard , renders inside the normal workspace layout.
 * App sidebar remains visible. Steps shown via a horizontal top progress strip.
 * All colours from app CSS tokens (var(--bg), var(--s1)…) to match workspace theme.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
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
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens'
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
  /** Company context Q&A (optional , supplements Company DNA). */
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
  'Follow-up after demo',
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
  'Follow-up',
  'Confidence',
  'Active listening',
]

const FORMAT_OPTIONS: { id: GenerateFormat; label: string; desc: string }[] = [
  { id: 'quiz', label: 'Quiz', desc: 'Knowledge checks' },
  { id: 'roleplay', label: 'Roleplay', desc: 'Live voice practice' },
  { id: 'drill', label: 'Written drill', desc: 'Typed response reps' },
  { id: 'all', label: 'All of them', desc: 'Quiz + roleplay + drill' },
]

const STEPS = [
  { short: 'Audience', full: 'Who is this for?' },
  { short: 'Details', full: 'Name & goal' },
  { short: 'Scope', full: 'Course scope' },
  { short: 'Topics', full: 'Practice topics' },
  { short: 'Review', full: 'Review & generate' },
]

const AUDIENCE_OPTIONS = [
  {
    id: 'new_hire',
    label: 'New hire',
    desc: 'Brand new to the company and the role , needs complete onboarding from day one.',
    tag: 'Foundations + culture',
    icon: '🌱',
  },
  {
    id: 'experienced_new_hire',
    label: 'Experienced new hire',
    desc: 'Industry veteran joining this company , skip generic basics, go straight to company depth.',
    tag: 'Company-specific',
    icon: '⚡',
  },
  {
    id: 'existing_employee',
    label: 'Existing employee',
    desc: 'Already on the team , needs upskilling, a new product, or a role transition.',
    tag: 'Upskill & grow',
    icon: '📈',
  },
]

const TEAM_OPTIONS = [
  {
    id: 'sales',
    label: 'Sales',
    desc: 'Prospecting, discovery, objections, and closing , tailored to your sales team.',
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
      className={cn(
        'flex w-full flex-col gap-2 rounded-[var(--r-lg)] border p-4 text-left transition-colors',
        'border-[color:var(--line2)] bg-[color:var(--s2)] hover:border-[color:var(--blue)] hover:bg-[color:var(--s3)]',
      )}
    >
      <span className="text-[13px] font-semibold text-[color:var(--t1)]">{option.label}</span>
      <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">{option.description}</p>
      <div
        className="mt-1 flex flex-wrap items-center gap-2 rounded-[var(--r-md)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-[11px] tabular-nums"
        aria-label={`Preview: ${option.beforeLabel} becomes ${option.afterLabel}`}
      >
        <span className="font-medium text-[color:var(--t3)]">{option.beforeLabel}</span>
        <ArrowRight className="size-3 shrink-0 text-[color:var(--t3)]" aria-hidden />
        <span className="font-semibold text-[color:var(--blue)]">{option.afterLabel}</span>
      </div>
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

function TopicPill({
  label,
  selected,
  onToggle,
  disabled = false,
  disabledHint,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  disabled?: boolean
  disabledHint?: string
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-disabled={disabled}
      aria-pressed={selected}
      title={disabled ? disabledHint : undefined}
      className={cn(
        'flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-all duration-150',
        selected
          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)]'
          : 'border-[color:var(--line2)] bg-transparent text-[color:var(--t2)] hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
        disabled &&
          'cursor-not-allowed opacity-40 hover:border-[color:var(--line2)] hover:bg-transparent hover:text-[color:var(--t2)]',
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
          {value || '·'}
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
    title: 'Outline saved , lessons missing',
    body: (name, mc) =>
      `“${name}” has ${mc} module outline${mc === 1 ? '' : 's'}, but no lesson content was generated yet.`,
  },
  partial: {
    eyebrow: 'Needs attention',
    title: 'Course saved , some lessons missing',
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
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[color:var(--r)]">
          Generation failed
        </p>
        <h2 className="text-[24px] font-semibold tracking-tight text-[color:var(--t1)]">
          We couldn&apos;t finish your course
        </h2>
        <p className="text-left text-[14px] leading-relaxed text-[color:var(--t2)]">{message}</p>
      </div>
      <div className="flex w-full max-w-lg flex-col gap-3 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={onBackToCourses}
          className="flex flex-1 items-center justify-center rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
        >
          Back to courses
        </button>
        <button
          type="button"
          onClick={onTryAgain}
          className="flex flex-1 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3 text-[14px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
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
            'text-[11px] font-semibold uppercase tracking-[0.12em]',
            isSuccess ? 'text-[color:var(--blue)]' : 'text-[color:var(--r)]',
          )}
        >
          {copy.eyebrow}
        </p>
        <h2 className="text-[24px] font-semibold tracking-tight text-[color:var(--t1)]">{copy.title}</h2>
        <p className="text-[14px] leading-relaxed text-[color:var(--t2)]">
          {copy.body(courseName, moduleCount, modulesWithLessons)}
        </p>
      </div>
      {warning ? (
        <div className="w-full max-w-lg rounded-[var(--r-lg)] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3 text-left text-[13px] leading-relaxed text-[color:var(--t2)]">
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
              className="flex flex-1 items-center justify-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-3 text-[14px] font-semibold text-white shadow-[0_4px_16px_rgba(79,142,247,0.28)] transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-wait disabled:opacity-70"
            >
              {openingCourse ? 'Opening course…' : 'Open course'}
              {!openingCourse ? <ArrowRight className="size-4" aria-hidden /> : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onBackToLibrary}
            className={cn(
              'flex flex-1 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-3 text-[14px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
              !canOpenCourse && 'bg-[color:var(--blue)] text-white hover:bg-[color:var(--blue-h)] hover:text-white',
            )}
          >
            {canOpenCourse ? 'Back to library' : 'Go to library'}
          </button>
        </div>
        {canOpenCourse && !isSuccess ? (
          <p className="text-center text-[12px] leading-relaxed text-[color:var(--t3)]">
            Open the course to generate lessons on empty modules. Regenerate is available inside the course editor.
          </p>
        ) : null}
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
<<<<<<< HEAD
    return company ? `${company} , ${audienceCustom.trim().slice(0, 48)}` : audienceCustom.trim().slice(0, 80)
=======
    return company ? `${company}: ${audienceCustom.trim().slice(0, 48)}` : audienceCustom.trim().slice(0, 80)
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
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
  companyName?: string,
) {
  setState((p) => ({
    ...p,
    audienceType: 'new_hire',
    team: 'sales',
    numModules: STANDARD_NEW_HIRE_MODULE_COUNT,
    lessonsPerModule: NEW_HIRE_STANDARD_LESSONS_PER_MODULE,
    durationPerLesson: NEW_HIRE_STANDARD_MINUTES_PER_LESSON,
    courseName:
      p.courseName.trim().length >= 3
        ? p.courseName
        : suggestedCourseName(companyName, 'new_hire', ''),
    courseGoal:
      p.courseGoal.trim() ||
      'Ramp new hires from Company DNA through live-call readiness with voice checks on every module.',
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

  // Seed practice topics from Company DNA when the user reaches the topics step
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

  // Post-onboarding: land in wizard with Sales Ramp defaults (uses answers already in Company DNA)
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
    setOnboardingRampNote('Building your Sales Ramp from Company DNA…')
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
          'Your Sales Ramp is generating in the background. Review or customize the outline below , you can continue without waiting.',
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
            : 'This course is not in your library yet. Return to the Library , it may still be generating.',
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

  const advance = () => {
    if (!canProceed()) return
    if (step === 0) {
      if (showCustomAudience && customAudienceText.trim()) {
        upd('audienceCustom', customAudienceText.trim())
      }
      upd('team', 'sales')
      if (state.courseName.trim().length < 3) {
        setState((p) => ({
          ...p,
          courseName: suggestedCourseName(dna?.company_name, p.audienceType, p.audienceCustom),
          team: 'sales',
        }))
      }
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
      `Practice format: ${state.generateFormat === 'all' ? 'quiz, roleplay, and written drill' : state.generateFormat}`,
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

    if (step === 0) return (
      <div className="flex flex-col gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Who is this course for?"
          sub="The content adapts to the learner , new hires get full foundations, existing reps get targeted depth."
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
      <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Name your lesson"
          sub="Give it a clear title and describe the outcome you want reps to achieve."
        />
        <div>
          <FieldLabel>Lesson name</FieldLabel>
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
            placeholder="e.g. Run discovery, handle the top 3 objections, and book a next step without manager support."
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
        <div>
          <FieldLabel>Selling situation</FieldLabel>
          <p className="-mt-1 mb-2 text-[11px] text-[color:var(--t3)]">
            Which conversations should reps practice? Pick any that apply.
          </p>
          <div className="flex flex-wrap gap-2">
            {SELLING_SITUATIONS.map((s) => {
              const on = state.sellingSituations.includes(s)
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleInList('sellingSituations', s)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors',
                    on
                      ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  {s}
                </button>
              )
            })}
          </div>
        </div>
        <div>
          <FieldLabel>Skill focus</FieldLabel>
          <p className="-mt-1 mb-2 text-[11px] text-[color:var(--t3)]">Which skills should this lesson build?</p>
          <div className="flex flex-wrap gap-2">
            {SKILL_FOCUS_OPTIONS.map((s) => {
              const on = state.skillFocus.includes(s)
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => toggleInList('skillFocus', s)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors',
                    on
                      ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  {s}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )

    if (step === 2) {
      const moduleMax =
        brandNewHire && newHireScopeMode === 'custom'
          ? NEW_HIRE_EXTENDED_MODULE_COUNT
          : CUSTOM_COURSE_MAX_MODULE_COUNT

      if (useStandardNewHireProgram) {
        return (
          <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
            <StepHeading
              title="Standard new hire program"
              sub="Your org’s Sales Ramp , a fixed 13-module path from Company DNA through voice readiness."
            />
            <div className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-4">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">
                Included in Sales Ramp
              </p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed text-[color:var(--t2)]">
                <li>Company DNA, role, ICP, product, objections, and methodology</li>
                <li>Learning reads, examples, guided practice, and a voice check per module</li>
                <li>Content generated from your Company DNA , edit any module after creation</li>
              </ul>
            </div>
            <div className="flex items-center gap-3 rounded-[var(--r-lg)] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3">
              <Layers className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              <p className="text-[13px] text-[color:var(--t2)]">
                <span className="font-semibold text-[color:var(--t1)]">
                  {STANDARD_NEW_HIRE_MODULE_COUNT} modules
                </span>
                {' · guided practice and voice readiness on each module'}
              </p>
            </div>
            <div className="rounded-[var(--r-xl)] border border-dashed border-[color:var(--line2)] bg-[color:var(--s1)] p-4">
              <p className="text-[12px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">
                Optional adjustments
              </p>
              <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
                Need something different? Pick an option below , each shows what changes before you continue.
              </p>
              <div className="mt-3 grid gap-2 sm:grid-cols-1">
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
        <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Course scope"
          sub={
            brandNewHire
              ? 'Custom structure for this course. The standard 13-module Sales Ramp is recommended for most new hires.'
              : 'Set the size and structure. You can edit individual modules after the course is created.'
          }
        />

        {brandNewHire ? (
          <button
            type="button"
            onClick={() => {
              applyStandardNewHireDefaults(setState, dna?.company_name)
              setNewHireScopeMode('standard')
            }}
            className="self-start text-[13px] font-medium text-[color:var(--blue)] hover:underline"
          >
            ← Use standard {STANDARD_NEW_HIRE_MODULE_COUNT}-module Sales Ramp instead
          </button>
        ) : null}

        <div className="overflow-hidden rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s2)]">
          <CounterRow
            label="Modules"
            hint="How many modules in this course?"
            value={state.numModules}
            min={1}
            max={moduleMax}
            unit=""
            onChange={(v) => upd('numModules', v)}
          />
          <CounterRow
            label="Lessons per module"
            hint="Number of lessons inside each module"
            value={state.lessonsPerModule}
            min={1}
            max={6}
            unit=""
            onChange={(v) => upd('lessonsPerModule', v)}
          />
          <CounterRow
            label="Minutes per lesson"
            hint="Estimated length of each lesson"
            value={state.durationPerLesson}
            min={5}
            max={30}
            unit="min"
            onChange={(v) => upd('durationPerLesson', v)}
            isLast
          />
        </div>

        <div className="flex items-center gap-3 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3">
          <Layers className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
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
    }

    if (step === 3) {
      const customTopics = state.learningFocus.filter((f) => !suggestions.includes(f))
      const topicCount = state.learningFocus.length
      const atTopicMax = topicCount >= TOPIC_SELECT_MAX
      const topicLimitHint = `You can pick up to ${TOPIC_SELECT_MAX} skill areas. Deselect one to choose another.`
      return (
        <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
          {/* Heading with a live "X / 5 selected" counter next to the subtitle */}
          <div className="mb-6">
            <h2 className="text-[22px] font-bold tracking-tight text-[color:var(--t1)]">
              What should reps practice?
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
                Pick {TOPIC_SELECT_MIN} to {TOPIC_SELECT_MAX} skill areas for lessons and roleplay drills.
              </p>
              <span
                role="status"
                aria-live="polite"
                title={atTopicMax ? topicLimitHint : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums transition-colors',
                  atTopicMax
                    ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)]',
                )}
              >
                {topicCount} / {TOPIC_SELECT_MAX} selected
              </span>
            </div>
            {atTopicMax && (
              <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[color:var(--t3)]">
                <Dna className="size-3 text-[color:var(--blue)]" aria-hidden />
                {topicLimitHint}
              </p>
            )}
          </div>

          {/* Topic chips , suggestions pre-selected, custom topics appended */}
          <div className="flex flex-col gap-3">
            {suggestions.length > 0 && (
              <div className="flex items-center gap-1.5 pb-0.5">
                <Dna className="size-3 text-[color:var(--blue)]" aria-hidden />
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">
                  Suggested from your Company DNA
                </span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => {
                const isSelected = state.learningFocus.includes(s)
                return (
                  <TopicPill
                    key={s}
                    label={s}
                    selected={isSelected}
                    onToggle={() => toggleTopic(s)}
                    disabled={!isSelected && atTopicMax}
                    disabledHint={topicLimitHint}
                  />
                )
              })}
              {/* Custom topics inline , same row, visually distinct */}
              {customTopics.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => toggleTopic(f)}
                  aria-pressed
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

          {/* Add custom topic , inline pill-style input */}
          <div className="flex flex-col gap-2">
            <FieldLabel>Add a custom topic</FieldLabel>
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
                placeholder={atTopicMax ? topicLimitHint : 'e.g. Cold email frameworks, Discovery call structure…'}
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
                className="flex items-center gap-1.5 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="size-4" aria-hidden />
                Add
              </button>
            </div>
          </div>

          {/* Notes , low-key, clearly optional */}
          <div className="flex flex-col gap-2">
            <FieldLabel>
              Additional notes{' '}
              <span className="font-normal text-[color:var(--t3)]">, optional</span>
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

          <div className="border-t border-[color:var(--line)]" />

          {/* Company context , supplements Company DNA for this lesson */}
          <div className="flex flex-col gap-3">
            <FieldLabel>
              Company context{' '}
              <span className="font-normal text-[color:var(--t3)]">, optional, pulls from Company DNA otherwise</span>
            </FieldLabel>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">What product, service, or offer should this reference?</p>
              <input
                value={state.ctxProduct}
                onChange={(e) => upd('ctxProduct', e.target.value)}
                placeholder="e.g. our mid-market onboarding package"
                maxLength={300}
                className={fieldBase}
              />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">What prospect type should reps practice with?</p>
              <input
                value={state.ctxProspect}
                onChange={(e) => upd('ctxProspect', e.target.value)}
                placeholder="e.g. skeptical VP of Ops at a 200-person manufacturer"
                maxLength={300}
                className={fieldBase}
              />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">What objections or questions should be included?</p>
              <textarea
                value={state.ctxObjections}
                onChange={(e) => upd('ctxObjections', e.target.value)}
                placeholder="e.g. 'You're too expensive', 'We already use a competitor', 'Now isn't a good time'"
                maxLength={600}
                rows={2}
                className={cn(fieldBase, 'resize-none')}
              />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">Any phrases reps should use or avoid?</p>
              <textarea
                value={state.ctxPhrases}
                onChange={(e) => upd('ctxPhrases', e.target.value)}
                placeholder="e.g. Use 'partner', avoid 'cheap' or guaranteeing results"
                maxLength={600}
                rows={2}
                className={cn(fieldBase, 'resize-none')}
              />
            </div>
          </div>

          <div className="border-t border-[color:var(--line)]" />

          {/* Success criteria , sharpens how the AI grades responses */}
          <div className="flex flex-col gap-3">
            <FieldLabel>
              Success criteria{' '}
              <span className="font-normal text-[color:var(--t3)]">, optional, sharpens grading</span>
            </FieldLabel>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">What a STRONG response sounds like</p>
              <textarea
                value={state.successStrong}
                onChange={(e) => upd('successStrong', e.target.value)}
                placeholder="e.g. Acknowledges the concern, reframes to value, and proposes a clear next step."
                maxLength={600}
                rows={2}
                className={cn(fieldBase, 'resize-none')}
              />
            </div>
            <div>
              <p className="mb-1 text-[11px] text-[color:var(--t3)]">What a WEAK response sounds like</p>
              <textarea
                value={state.successWeak}
                onChange={(e) => upd('successWeak', e.target.value)}
                placeholder="e.g. Gets defensive, discounts immediately, or talks over the prospect."
                maxLength={600}
                rows={2}
                className={cn(fieldBase, 'resize-none')}
              />
            </div>
          </div>

          {/* Generate-as format */}
          <div className="flex flex-col gap-2">
            <FieldLabel>Generate as</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {FORMAT_OPTIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => upd('generateFormat', f.id)}
                  className={cn(
                    'rounded-[var(--r-lg)] border px-4 py-2.5 text-left transition-colors',
                    state.generateFormat === f.id
                      ? 'border-[color:var(--blue)] bg-[color:var(--bt)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{f.label}</p>
                  <p className="text-[11px] text-[color:var(--t3)]">{f.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )
    }

    // Step 5 , Review
    return (
      <div className="flex flex-col gap-5 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <StepHeading
          title="Review your course"
          sub="Everything look good? Generate the course , or go back to edit any section."
        />

        <div className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-5">
          <ReviewRow label="Audience" value={audienceLabel} onEdit={() => setStep(0)} />
          <ReviewRow label="Course name" value={state.courseName.trim() || '·'} onEdit={() => setStep(1)} />
          <ReviewRow label="Goal" value={state.courseGoal} onEdit={() => setStep(1)} />
          {state.expectations.trim() ? (
            <ReviewRow label="Expected outcomes" value={state.expectations} onEdit={() => setStep(1)} />
          ) : null}
          <ReviewRow
            label="Scope"
            value={
              useStandardNewHireProgram
                ? standardNewHireScopeLabel()
                : customScopeLabel(
                    state.numModules,
                    state.lessonsPerModule,
                    state.durationPerLesson,
                  )
            }
            onEdit={() => setStep(2)}
          />
          {state.sellingSituations.length > 0 ? (
            <ReviewRow label="Selling situations" value={state.sellingSituations.join(', ')} onEdit={() => setStep(1)} />
          ) : null}
          {state.skillFocus.length > 0 ? (
            <ReviewRow label="Skill focus" value={state.skillFocus.join(', ')} onEdit={() => setStep(1)} />
          ) : null}
          {state.learningFocus.length > 0 ? (
            <ReviewRow label="Practice topics" value={state.learningFocus.join(', ')} onEdit={() => setStep(3)} />
          ) : null}
          {state.ctxProduct || state.ctxProspect || state.ctxObjections || state.ctxPhrases ? (
            <ReviewRow
              label="Company context"
              value={[
                state.ctxProduct && `Offer: ${state.ctxProduct}`,
                state.ctxProspect && `Prospect: ${state.ctxProspect}`,
                state.ctxObjections && `Objections: ${state.ctxObjections}`,
                state.ctxPhrases && `Phrasing: ${state.ctxPhrases}`,
              ]
                .filter(Boolean)
                .join('  ·  ')}
              onEdit={() => setStep(3)}
            />
          ) : null}
          {state.successStrong || state.successWeak ? (
            <ReviewRow
              label="Success criteria"
              value={[
                state.successStrong && `Strong: ${state.successStrong}`,
                state.successWeak && `Weak: ${state.successWeak}`,
              ]
                .filter(Boolean)
                .join('  ·  ')}
              onEdit={() => setStep(3)}
            />
          ) : null}
          <ReviewRow
            label="Format"
            value={FORMAT_OPTIONS.find((f) => f.id === state.generateFormat)?.label ?? 'All of them'}
            onEdit={() => setStep(3)}
          />
          {state.extraNotes ? (
            <ReviewRow label="Extra notes" value={state.extraNotes} onEdit={() => setStep(3)} />
          ) : null}
        </div>

        {dna && (
          <div className="flex items-start gap-3 rounded-[var(--r-xl)] border border-[color:var(--bb)] bg-[color:var(--bt)] p-4">
            <Dna className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Lessons pull from your Company DNA , product, ICP, objections, competitors, and methodology , so content fits{' '}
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
    // Renders inside the workspace layout , app sidebar stays visible.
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
              onClick={handleClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Library
              </p>
              <h1 className="text-[18px] font-bold tracking-tight text-[color:var(--t1)]">
                Create lesson
              </h1>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={handleClose}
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
          {!building && !completedCourseId && !fatalGenerationError && (
            <div className="mb-8">
              <StepStrip step={step} total={STEPS.length} />
            </div>
          )}

          {onboardingRampNote && !building && !completedCourseId && !fatalGenerationError ? (
            <div className="mb-6 flex items-start gap-3 rounded-[var(--r-lg)] border border-[color:var(--bb)] bg-[color:var(--bt)] px-4 py-3">
              <Dna className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{onboardingRampNote}</p>
            </div>
          ) : null}

          {/* Step content card */}
          <div className="rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-8 sm:px-8">
            {renderStep()}
          </div>
        </div>
      </div>

      {/* ── Footer bar (sibling of scroll region, not sticky-over-content) ─ */}
      {!building && !completedCourseId && !fatalGenerationError && (
        <footer className="shrink-0 border-t border-[color:var(--line)] bg-[color:var(--bg)] py-4">
          <div
            className={cn(
              'mx-auto flex w-full items-center justify-between gap-4 px-5 sm:px-8',
              WORKSPACE_CONTENT_MAX,
            )}
          >
            <button
              type="button"
              onClick={step === 0 ? handleClose : () => setStep((s) => Math.max(0, s - 1) as WizardStep)}
              className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
              {step === 0 ? 'Cancel' : 'Back'}
            </button>

            {step < 4 ? (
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
                <Layers className="size-4" aria-hidden />
                Generate course
              </button>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}
