'use client'

import type { LucideIcon } from 'lucide-react'
import { Award, Calendar, FileText, GraduationCap, Layers, Mic, Target, Users } from 'lucide-react'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { resolveCourseDuration, type CourseIncludes } from '@/lib/library/courseDetailDerivations'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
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
  /** When nested inside course detail — header already shows overview stats; render slim panel only. */
  inPanel?: boolean
}

const INCLUDE_STATS: {
  key: keyof CourseIncludes
  label: string
  sublabel: string
  icon: LucideIcon
  iconShell: string
}[] = [
  {
    key: 'rolePlays',
    label: 'Role plays',
    sublabel: 'Voice practice activities',
    icon: Mic,
    iconShell: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
  },
  {
    key: 'readings',
    label: 'Readings',
    sublabel: 'Learn and reference content',
    icon: FileText,
    iconShell: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  },
  {
    key: 'quizzes',
    label: 'Quizzes',
    sublabel: 'Knowledge checks',
    icon: Award,
    iconShell: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  },
  {
    key: 'assessments',
    label: 'Certifications',
    sublabel: 'Voice certification steps',
    icon: GraduationCap,
    iconShell: 'bg-amber-500/15 text-amber-700 ring-amber-500/35 dark:bg-yellow-500/10 dark:text-yellow-200 dark:ring-yellow-400/35',
  },
]

function WhatsIncludedKpiCards({ includes }: { includes: CourseIncludes }) {
  const stats = INCLUDE_STATS.map((item) => ({
    ...item,
    count: includes[item.key],
  }))
  const allZero = stats.every((s) => s.count === 0)

  if (allZero) {
    return (
      <section aria-label="What's included">
        <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
          What&apos;s included
        </p>
        <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
          Guided lessons, practice activities, and voice certification woven through each module —
          built from your company playbook.
        </p>
      </section>
    )
  }

  return (
    <section aria-label="What's included">
      <p className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
        What&apos;s included
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {stats.map((stat, index) => (
          <WorkspaceKpiStatisticCard
            key={stat.key}
            title={stat.label}
            valueDisplay={String(stat.count)}
            deltaDisplay="—"
            tone="neutral"
            comparisonLead=""
            priorDisplay={stat.sublabel}
            motionDelayMs={index * 55}
            headerIcon={stat.icon}
            headerIconShellClassName={stat.iconShell}
          />
        ))}
      </div>
    </section>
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
  includes,
  isRep = false,
  progress = null,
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
      {/* Standalone overview — omitted inPanel (header already shows this) */}
      {!inPanel ? (
        <div className="relative overflow-hidden rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_4px_24px_rgba(0,0,0,0.22)]">
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[color:var(--bt)] via-transparent to-[color:var(--s3)] opacity-80"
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

            <h2 className="text-[22px] font-bold tracking-[-0.03em] text-[color:var(--t1)] sm:text-[24px]">
              About this program
            </h2>
            <p className="mt-3 max-w-3xl text-[15px] leading-[1.65] text-[color:var(--t2)]">{description}</p>

            {updatedAt ? (
              <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/80 px-3 py-1.5 text-[12px] text-[color:var(--t3)]">
                <Calendar className="size-3.5 shrink-0" aria-hidden />
                Last updated {new Date(updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Rep progress — only data source for enrollment/progress on rep course detail */}
      {isRep && progressLoading ? (
        <div
          className="h-[120px] rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5 sn-sk"
          aria-busy="true"
        />
      ) : null}
      {showProgress ? (
        <div className="rounded-[var(--r-lg)] border border-[color:rgba(255,255,255,0.10)] bg-[color:var(--s3)] p-5">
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

      {/* Standalone metrics — omitted inPanel (header chips already show modules/lessons/duration/audience) */}
      {!inPanel ? (
        <div>
          <p className="mb-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
            Program at a glance
          </p>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Modules</dt>
              <dd className="mt-0.5 text-[20px] font-semibold text-[color:var(--t1)]">{sorted.length}</dd>
            </div>
            <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Lessons</dt>
              <dd className="mt-0.5 text-[20px] font-semibold text-[color:var(--t1)]">{totalLessons}</dd>
            </div>
            <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
                {duration.statLabel}
              </dt>
              <dd className="mt-0.5 text-[20px] font-semibold text-[color:var(--t1)]">
                {duration.statValue ?? '—'}
              </dd>
            </div>
            <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s3)] p-4">
              <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">Audience</dt>
              <dd className="mt-0.5 text-[20px] font-semibold text-[color:var(--t1)]">
                {audienceLabel ?? 'All reps'}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      <WhatsIncludedKpiCards includes={includes} />
    </div>
  )
}
