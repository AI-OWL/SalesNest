'use client'

import type { LucideIcon } from 'lucide-react'
import { Award, Calendar, FileText, GraduationCap, Layers, Mic, Users } from 'lucide-react'
import type { ModuleSummary, ProgressOverview } from '@/features/hatch-learning/api'
import { resolveLearnerLessonProgressDisplay } from '@/features/home/repHomeLessonProgress'
import { resolveCourseDuration, type CourseIncludes } from '@/lib/library/courseDetailDerivations'
import type { CurriculumModule } from '@/components/library/LibraryCourseCurriculum'
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1'
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens'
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
  /** Required for rep lesson-weighted progress (local learn flow sync). */
  courseId?: string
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
    iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
  },
  {
    key: 'readings',
    label: 'Readings',
    sublabel: 'Learn and reference content',
    icon: FileText,
    iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
  },
  {
    key: 'quizzes',
    label: 'Quizzes',
    sublabel: 'Knowledge checks',
    icon: Award,
    iconShell: WORKSPACE_KPI_ICON_SHELL.orange,
  },
  {
    key: 'assessments',
    label: 'Certifications',
    sublabel: 'Voice certification steps',
    icon: GraduationCap,
    iconShell: WORKSPACE_KPI_ICON_SHELL.yellow,
  },
]

const INCLUDE_MEANING: Partial<Record<keyof CourseIncludes, string>> = {
  rolePlays: 'Practice calls where reps talk to an AI buyer and get feedback.',
  readings: 'Lessons reps read to learn the material.',
  quizzes: 'Short questions that check reps understood the lesson.',
  assessments: 'Scored voice calls reps must pass to certify on a module.',
}

function WhatsIncludedKpiCards({ includes }: { includes: CourseIncludes }) {
  const stats = INCLUDE_STATS.map((item) => ({
    ...item,
    count: includes[item.key],
  }))
  const allZero = stats.every((s) => s.count === 0)

  if (allZero) {
    return (
      <section aria-label="What's included">
        <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
          What&apos;s included
        </p>
        <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Guided lessons, practice activities, and voice certification woven through each module —
          built from your company playbook.
        </p>
      </section>
    )
  }

  return (
    <section aria-label="What's included">
      <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
        What&apos;s included
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {stats.map((stat, index) => (
          <WorkspaceKpiStatisticCard
            key={stat.key}
            title={stat.label}
            valueDisplay={String(stat.count)}
            priorDisplay={stat.sublabel}
            motionDelayMs={index * 55}
            explain={{
              meaning: INCLUDE_MEANING[stat.key] ?? stat.sublabel,
              calculation: 'Counted across every module in this course.',
            }}
            headerIcon={stat.icon}
            headerIconShellClassName={stat.iconShell}
            className="min-h-[132px] [&>div]:min-h-[132px]"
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
  courseId,
  progress = null,
  progressModules,
  progressLoading = false,
  inPanel = false,
}: LibraryCourseAboutTabProps) {
  const sorted = [...modules].sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
  const duration = resolveCourseDuration(sorted)
  const timeSpentSec = progress?.total_time_spent_seconds ?? 0
  const lessonProgress =
    isRep && courseId
      ? resolveLearnerLessonProgressDisplay({
          courseId,
          outlineModules: sorted,
          progressModules: progressModules ?? progress?.modules ?? null,
          enrollmentStatus: progress?.status,
          completedAt: progress?.completed_at,
        })
      : null
  const progressPercent = lessonProgress?.pct ?? 0
  const completedLessons = lessonProgress?.completedLessons ?? 0
  const lessonTotal = lessonProgress?.totalLessons ?? totalLessons
  const completedModules = lessonProgress?.completedModules ?? progress?.completed_modules ?? 0
  const totalModules = lessonProgress?.totalModules ?? progress?.total_modules ?? sorted.length
  const showProgress = Boolean(isRep && progress && (totalModules > 0 || lessonTotal > 0))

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
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--bb)] bg-[color:var(--bt)] px-2.5 py-1 text-sn-xs font-bold uppercase tracking-[0.08em] text-[color:var(--blue)]">
                {isNewHire ? (
                  <GraduationCap className="size-3" aria-hidden />
                ) : (
                  <Layers className="size-3" aria-hidden />
                )}
                {isNewHire ? 'Sales ramp' : 'Training program'}
              </span>
              {audienceLabel ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s3)] px-2.5 py-1 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                  <Users className="size-3" aria-hidden />
                  {audienceLabel}
                </span>
              ) : null}
              {!isRep ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sn-xs font-bold uppercase tracking-wide',
                    statusClassName,
                  )}
                >
                  <span className="size-1.5 rounded-full bg-current" aria-hidden />
                  {statusLabel}
                </span>
              ) : null}
            </div>

            <h2 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)] sm:text-sn-xl">
              About this program
            </h2>
            <p className="mt-3 max-w-3xl text-sn-base leading-[1.65] text-[color:var(--t2)]">{description}</p>

            {updatedAt ? (
              <p className="mt-5 inline-flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)]/80 px-3 py-1.5 text-sn-xs text-[color:var(--t3)]">
                <Calendar className="size-3.5 shrink-0" aria-hidden />
                Last updated {new Date(updatedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Standalone metrics — omitted inPanel (header chips already show modules/lessons/duration/audience) */}
      {!inPanel ? (
        <div>
          <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.06em] text-[color:var(--t1)]">
            Program at a glance
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            <WorkspaceKpiStatisticCard
              title="Modules"
              valueDisplay={String(sorted.length)}
              tone="neutral"
              comparisonLead=""
              priorDisplay="Training modules"
              priorMuted
              headerIcon={Layers}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.blue}
              className="min-h-[132px] [&>div]:min-h-[132px]"
            />
            <WorkspaceKpiStatisticCard
              title="Lessons"
              valueDisplay={String(totalLessons)}
              tone="neutral"
              comparisonLead=""
              priorDisplay="Total lesson steps"
              priorMuted
              headerIcon={FileText}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.violet}
              className="min-h-[132px] [&>div]:min-h-[132px]"
            />
            <WorkspaceKpiStatisticCard
              title={duration.statLabel}
              valueDisplay={duration.statValue ?? '0'}
              tone="neutral"
              comparisonLead=""
              priorDisplay="Estimated completion time"
              priorMuted
              headerIcon={Calendar}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.emerald}
              className="min-h-[132px] [&>div]:min-h-[132px]"
            />
            <WorkspaceKpiStatisticCard
              title="Audience"
              valueDisplay={audienceLabel ?? 'All reps'}
              tone="neutral"
              comparisonLead=""
              priorDisplay="Who this program is for"
              priorMuted
              headerIcon={Users}
              headerIconShellClassName={WORKSPACE_KPI_ICON_SHELL.neutral}
              className="min-h-[132px] [&>div]:min-h-[132px]"
            />
          </div>
        </div>
      ) : null}

      <WhatsIncludedKpiCards includes={includes} />

      {/* Rep progress — below what's-included KPIs */}
      {isRep && progressLoading ? (
        <div className="space-y-3 pt-1" aria-busy="true">
          <div className="h-3 w-28 sn-sk rounded" />
          <div className="h-1.5 w-full max-w-xl sn-sk rounded-full" />
        </div>
      ) : null}
      {showProgress ? (
        <section className="space-y-3 border-t border-[color:var(--line2)] pt-6" aria-label="Your progress">
          <div className="min-w-0">
            <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Your progress
            </p>
            <p className="mt-1.5 text-sn-base font-medium text-[color:var(--t1)]">
              {lessonTotal > 0
                ? `${completedLessons} of ${lessonTotal} lessons completed`
                : `${completedModules} of ${totalModules} modules completed`}
            </p>
            {lessonTotal > 0 && totalModules > 0 ? (
              <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
                {completedModules} of {totalModules} modules finished
                {timeSpentSec > 0 ? ` · ${formatTimeSpent(timeSpentSec)} spent` : ''}
              </p>
            ) : timeSpentSec > 0 ? (
              <p className="mt-0.5 text-sn-sm text-[color:var(--t2)]">
                {formatTimeSpent(timeSpentSec)} spent learning
              </p>
            ) : null}
          </div>
          <div className="h-2 max-w-md overflow-hidden rounded-full bg-[color:var(--s4)]">
            <div
              className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500 ease-out"
              style={{ width: `${progressPercent}%` }}
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
              role="progressbar"
              aria-label={`${progressPercent}% complete`}
            />
          </div>
        </section>
      ) : isRep && !progressLoading && !progress ? (
        <p className="border-t border-[color:var(--line2)] pt-6 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          You are not enrolled in this program yet. Your manager can assign it from the library.
        </p>
      ) : null}
    </div>
  )
}
