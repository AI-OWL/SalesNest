'use client'

import type { ReactNode } from 'react'
import {
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  GraduationCap,
  Layers,
  Mic,
  Sparkles,
  Target,
  Users,
} from 'lucide-react'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { resolveCourseDuration, type CourseIncludes } from '@/lib/library/courseDetailDerivations'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { cn } from '@/lib/utils'

type LibraryCourseAboutTabProps = {
  description: string
  updatedAt?: string
  audienceLabel: string | null
  isNewHire: boolean
  statusLabel: string
  statusClassName: string
  modules: CurriculumModule[]
  totalLessons: number
  /** @deprecated Prefer deriving from `modules` via resolveCourseDuration. */
  totalMinutes?: number
  includes: CourseIncludes
  isRep?: boolean
  progress?: ProgressOverview | null
  progressModules?: ModuleSummary[]
  progressLoading?: boolean
  /** When nested inside course detail About panel — skip duplicate page title. */
  inPanel?: boolean
}

function AboutMetric({
  icon,
  label,
  value,
  sub,
  accent = 'blue',
}: {
  icon: ReactNode
  label: string
  value: string
  sub?: string
  accent?: 'blue' | 'green' | 'purple' | 'amber'
}) {
  const accentRing =
    accent === 'green'
      ? 'bg-[color:var(--gt)] text-[color:var(--g)] ring-[color:color-mix(in_oklab,var(--g)_35%,transparent)]'
      : accent === 'purple'
        ? 'bg-[color:var(--put)] text-[color:var(--pu)] ring-[color:color-mix(in_oklab,var(--pu)_35%,transparent)]'
        : accent === 'amber'
          ? 'bg-[color:var(--at)] text-[color:var(--a)] ring-[color:color-mix(in_oklab,var(--a)_35%,transparent)]'
          : 'bg-[color:var(--bt)] text-[color:var(--blue)] ring-[color:color-mix(in_oklab,var(--blue)_35%,transparent)]'

  return (
    <div className="flex flex-col gap-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4 shadow-[0_2px_12px_rgba(0,0,0,0.2)] transition-[border-color,box-shadow] duration-200 hover:border-[color:rgba(255,255,255,0.1)] hover:shadow-[0_4px_16px_rgba(0,0,0,0.26)]">
      <div
        className={cn(
          'flex size-9 items-center justify-center rounded-xl ring-1 ring-inset',
          accentRing,
        )}
        aria-hidden
      >
        {icon}
      </div>
      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">{label}</p>
        <p className="mt-0.5 text-[20px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{value}</p>
        {sub ? <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{sub}</p> : null}
      </div>
    </div>
  )
}

function IncludePill({ icon, label, count }: { icon: ReactNode; label: string; count: number }) {
  if (count <= 0) return null
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t1)]">
      <span className="text-[color:var(--blue)]" aria-hidden>
        {icon}
      </span>
      <span>
        {count} {label}
      </span>
    </span>
  )
}

export function LibraryCourseAboutTab({
  description,
  updatedAt,
  audienceLabel,
  isNewHire,
  statusLabel,
  statusClassName,
  modules,
  totalLessons,
  totalMinutes,
  includes,
  isRep = false,
  progress = null,
  progressModules = [],
  progressLoading = false,
  inPanel = false,
}: LibraryCourseAboutTabProps) {
  const sorted = [...modules].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  const duration = resolveCourseDuration(sorted)
  const progressPercent = progress?.progress_percent
  const completedModules = progress?.completed_modules ?? 0
  const totalModules = progress?.total_modules ?? sorted.length
  const timeSpentSec = progress?.total_time_spent_seconds ?? 0
  const enrollmentStatus = progress?.status
  const showProgress = isRep && progress && totalModules > 0
  const progressById = new Map(
    (progressModules.length > 0 ? progressModules : progress?.modules ?? []).map((m) => [
      String(m.id),
      m,
    ]),
  )

  const formatTimeSpent = (seconds: number) => {
    if (seconds < 60) return `${seconds}s`
    const m = Math.floor(seconds / 60)
    if (m < 60) return `${m} min`
    const h = Math.floor(m / 60)
    const rem = m % 60
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`
  }

  return (
    <div className={cn('space-y-6', inPanel ? 'pb-0' : 'pb-2')}>
      {/* Overview hero */}
      <div
        className={cn(
          'relative overflow-hidden border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)]',
          inPanel ? 'rounded-[var(--r-lg)]' : 'rounded-[14px] border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_4px_24px_rgba(0,0,0,0.22)]',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color:var(--bt)] via-transparent to-[color:var(--s3)] opacity-80"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] blur-3xl"
          aria-hidden
        />
        <div className="relative px-6 py-6 sm:px-8 sm:py-7">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--bb)] bg-[color:var(--bt)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              {isNewHire ? (
                <GraduationCap className="size-3" aria-hidden />
              ) : (
                <Layers className="size-3" aria-hidden />
              )}
              {isNewHire ? 'Sales ramp' : 'Training program'}
            </span>
            {audienceLabel ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                <Users className="size-3" aria-hidden />
                {audienceLabel}
              </span>
            ) : null}
            {!isRep ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide',
                  statusClassName,
                )}
              >
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                {statusLabel}
              </span>
            ) : null}
          </div>

          {!inPanel ? (
            <h2 className="text-[22px] font-bold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[24px]">
              About this program
            </h2>
          ) : null}
          <p
            className={cn(
              'max-w-3xl text-[15px] leading-[1.65] text-[color:var(--t2)]',
              inPanel ? 'mt-0' : 'mt-3',
            )}
          >
            {description}
          </p>

          {updatedAt ? (
            <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/80 px-3 py-1.5 text-[12px] text-[color:var(--t3)]">
              <Calendar className="size-3.5 shrink-0" aria-hidden />
              Last updated {new Date(updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
            </p>
          ) : null}
        </div>
      </div>

      {/* Rep progress — from Hatch learn API */}
      {isRep && progressLoading ? (
        <div
          className={cn(
            'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5 sn-sk h-[120px]',
            inPanel && 'border-[color:rgba(255,255,255,0.10)]',
          )}
          aria-busy="true"
        />
      ) : null}
      {showProgress ? (
        <div
          className={cn(
            'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5',
            !inPanel && 'border-[color:var(--line2)] shadow-[0_2px_12px_rgba(0,0,0,0.2)]',
          )}
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                Your progress
              </p>
              <p className="mt-1 text-[28px] font-bold tabular-nums tracking-[-0.04em] text-[color:var(--t1)]">
                {Math.round(progressPercent ?? 0)}%
              </p>
              <p className="mt-0.5 text-[13px] text-[color:var(--t2)]">
                {completedModules} of {totalModules} modules completed
                {timeSpentSec > 0 ? ` · ${formatTimeSpent(timeSpentSec)} spent` : ''}
              </p>
              {enrollmentStatus ? (
                <p className="mt-1 text-[11px] capitalize text-[color:var(--t3)]">
                  Enrollment: {enrollmentStatus.replace(/_/g, ' ')}
                </p>
              ) : null}
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--bt)] px-3 py-1 text-[12px] font-semibold text-[color:var(--blue)]">
              <Target className="size-3.5" aria-hidden />
              Sequential unlock
            </span>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[color:var(--blue)] to-[color:color-mix(in_oklab,var(--blue)_70%,var(--pu))] transition-[width] duration-500"
              style={{ width: `${Math.min(100, Math.max(0, progressPercent ?? 0))}%` }}
            />
          </div>
        </div>
      ) : isRep && !progressLoading && !progress ? (
        <p className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-4 py-3 text-[13px] text-[color:var(--t2)]">
          You are not enrolled in this program yet. Your manager can assign it from the library.
        </p>
      ) : null}

      {/* Key metrics */}
      <div>
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          Program at a glance
        </p>
        <dl className={cn('grid grid-cols-2 gap-3', inPanel ? 'sm:grid-cols-2 lg:grid-cols-4' : 'lg:grid-cols-4')}>
          <AboutMetric
            icon={<BookOpen className="size-4" />}
            label="Modules"
            value={String(sorted.length)}
            sub="Structured sections"
          />
          <AboutMetric
            icon={<FileText className="size-4" />}
            label="Lessons"
            value={String(totalLessons)}
            sub="Steps to complete"
            accent="purple"
          />
          <AboutMetric
            icon={<Clock className="size-4" />}
            label={duration.statLabel}
            value={duration.statValue ?? '—'}
            sub={duration.isEstimate ? 'Planned from module scope' : duration.statValue ? 'Self-paced' : 'Generate lessons to estimate'}
            accent="amber"
          />
          <AboutMetric
            icon={<Users className="size-4" />}
            label="Audience"
            value={audienceLabel ?? 'All reps'}
            accent="green"
          />
        </dl>
      </div>

      {/* What's included */}
      <div
        className={cn(
          'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5 sm:p-6',
          !inPanel && 'border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_12px_rgba(0,0,0,0.18)]',
        )}
      >
        <div className="mb-4 flex items-center gap-2">
          <Sparkles className="size-4 text-[color:var(--blue)]" aria-hidden />
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            What&apos;s included
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <IncludePill icon={<Mic className="size-3.5" />} label="role plays" count={includes.rolePlays} />
          <IncludePill
            icon={<FileText className="size-3.5" />}
            label="readings"
            count={includes.readings}
          />
          <IncludePill
            icon={<Award className="size-3.5" />}
            label="quizzes"
            count={includes.quizzes}
          />
          <IncludePill
            icon={<GraduationCap className="size-3.5" />}
            label="certifications"
            count={includes.assessments}
          />
          {includes.rolePlays === 0 &&
          includes.readings === 0 &&
          includes.quizzes === 0 &&
          includes.assessments === 0 ? (
            <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
              Guided lessons, practice activities, and voice certification woven through each module —
              built from your company playbook.
            </p>
          ) : null}
        </div>
      </div>

      {/* Module outline */}
      {sorted.length > 0 ? (
        <div
          className={cn(
            'rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5 sm:p-6',
            !inPanel && 'border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_12px_rgba(0,0,0,0.18)]',
          )}
        >
          <h3 className="text-[15px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            Module journey
          </h3>
          <p className="mt-1 text-[13px] text-[color:var(--t2)]">
            Complete modules in order — each lesson unlocks after the previous one.
          </p>
          <ol className="mt-5 space-y-0">
            {sorted.map((mod, i) => {
              const lessonCount = mod.content_blocks?.length ?? 0
              const prog = progressById.get(String(mod.id))
              const done = prog?.progress_status === 'completed'
              const inProg = prog?.progress_status === 'in_progress'
              const isLast = i === sorted.length - 1

              return (
                <li key={mod.id} className="relative flex gap-4 pb-5 last:pb-0">
                  {!isLast ? (
                    <span
                      className="absolute left-[15px] top-8 bottom-0 w-px bg-[color:var(--line2)]"
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      'relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold tabular-nums',
                      done
                        ? 'border-[color:var(--g)] bg-[color:var(--gt)] text-[color:var(--g)]'
                        : inProg
                          ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                          : 'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t2)]',
                    )}
                  >
                    {done ? <CheckCircle2 className="size-4" aria-hidden /> : i + 1}
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="text-[14px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                      {mod.title}
                    </p>
                    <p className="mt-0.5 text-[12px] text-[color:var(--t3)]">
                      {lessonCount > 0
                        ? `${lessonCount} ${lessonCount === 1 ? 'lesson' : 'lessons'}`
                        : 'Lessons coming soon'}
                      {prog && isRep
                        ? ` · ${done ? 'Completed' : inProg ? 'In progress' : 'Not started'}`
                        : null}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      ) : null}
    </div>
  )
}
