'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/store/authStore'
import { isOwnerRole } from '@/lib/auth/roles'
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MoreVertical,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  UserPlus,
} from 'lucide-react'
import type { LibraryCourse } from '@/types/module'
import { CourseCardHero } from '@/components/library/CourseCardHero'
import { ProjectCard } from '@/components/ui/project-card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { humanizeDisplayText } from '@/lib/copy/humanize'
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay'
import { prefetchLibraryCourseNav } from '@/lib/nav/prefetchMainNav'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import {
  libraryAudienceReviewLabel,
  normalizeLibraryAudienceTag,
} from '@/lib/library/libraryAudienceLabels'
import { hatchCourseEditorialStatusLabel } from '@/features/hatch-course/lib/moduleContentComplete'

function formatDurationMinutes(moduleCount: number): string {
  const mins = Math.max(moduleCount * 35, 35)
  if (mins < 60) return `~${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`
}

const pillClass =
  'rounded-md border border-[color:var(--line)] bg-[color:var(--s4)] px-2 py-0.5 text-sn-xs font-medium text-[color:var(--t1)]'

function statusBadge(status: string | undefined) {
  const s = (status || 'draft').toLowerCase()
  if (s === 'published') {
    return {
      label: 'Live',
      className: cn(
        pillClass,
        'border-transparent bg-[color:var(--gt)] text-[color:var(--g)]',
      ),
    }
  }
  if (s === 'archived') {
    return { label: 'Archived', className: pillClass }
  }
  return {
    label: 'Draft',
    className: cn(
      pillClass,
      'border-transparent bg-[color:var(--at)] text-[color:var(--a)]',
    ),
  }
}

export type LibraryCourseEnrollmentCardProps = {
  pathStatus: 'completed' | 'active' | 'locked' | 'previous'
  learnLabel: 'Start' | 'Continue' | 'Review'
  learnDisabled?: boolean
  onLearn?: () => void
  /** e.g. "3 of 8 modules" or "100% complete" */
  progressLabel?: string
  /** Optional path index label like "01" when shown on a road map */
  pathNumber?: string
}

type LibraryCourseGridCardProps = {
  course: LibraryCourse
  moduleCount: number
  moduleOutline?: { id: string; title: string }[]
  outlineIsPlanned?: boolean
  /** Admin/owner: full actions. Rep: browse-only card matching the same visual. */
  variant?: 'admin' | 'rep'
  /** Enrollment progress + learn CTA for rep home/programs. */
  enrollment?: LibraryCourseEnrollmentCardProps
  /** Runs before navigating to course detail (e.g. set active enrollment on home). */
  onOpenCourse?: () => void
  onRequestAssign?: () => void
  onRequestDelete?: () => void
  onRequestRestore?: () => void
  restoring?: boolean
  selected?: boolean
  onToggleSelect?: () => void
  selectionDisabled?: boolean
  selectionDisabledReason?: string
  /** Another course in this workspace shares the same normalized title. */
  hasDuplicateTitle?: boolean
}

export function LibraryCourseGridCard({
  course: c,
  moduleCount,
  moduleOutline,
  outlineIsPlanned = false,
  variant = 'admin',
  enrollment,
  onOpenCourse,
  onRequestAssign,
  onRequestDelete,
  onRequestRestore,
  restoring = false,
  selected = false,
  onToggleSelect,
  selectionDisabled = false,
  selectionDisabledReason,
  hasDuplicateTitle = false,
}: LibraryCourseGridCardProps) {
  const role = useAuthStore((s) => s.role)
  const isRep = variant === 'rep' || Boolean(enrollment)
  const assignCtaLabel = isOwnerRole(role) ? 'Assign learners' : 'Assign reps'
  const audLabel = libraryAudienceReviewLabel(c.library_audience)
  const audTag = normalizeLibraryAudienceTag(c.library_audience) ?? ''
  const isGenerating =
    c.generation_status === 'queued' || c.generation_status === 'running'
  const isFailed = c.generation_status === 'failed'
  const editorialStatus = hatchCourseEditorialStatusLabel({
    status: c.status,
    incompleteModuleCount: c.incomplete_module_count,
  })
  const status = isGenerating
    ? { label: 'Generating', className: cn(pillClass, 'text-[color:var(--blue)]') }
    : isFailed
      ? { label: 'Needs attention', className: cn(pillClass, 'text-[color:var(--r)]') }
      : editorialStatus.tone === 'needs'
        ? {
            label: editorialStatus.label,
            className: cn(
              pillClass,
              'border-transparent bg-[color:var(--at)] text-[color:var(--a)]',
            ),
          }
        : editorialStatus.tone === 'live'
          ? statusBadge('published')
          : editorialStatus.tone === 'archived'
            ? statusBadge('archived')
            : statusBadge(c.status)
  const isNewHire = audTag === 'new_hire'
  const showSelect = typeof onToggleSelect === 'function' && !isRep

  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)

  const detailHref = `/library/courses/${encodeURIComponent(c.id)}`
  const firstModuleId = moduleOutline?.[0]?.id?.trim()
  const hatchEdit = firstModuleId
    ? libraryModuleEditorHref(firstModuleId, c.id)
    : detailHref

  const warmCourseDetail = () => {
    router.prefetch(detailHref)
    prefetchLibraryCourseNav(c.id)
  }

  const modulePreview =
    !isRep && moduleOutline && moduleOutline.length > 0
      ? `Includes ${moduleOutline
          .slice(0, 3)
          .map((m) => m.title)
          .join(', ')}${moduleOutline.length > 3 ? `, and ${moduleOutline.length - 3} more` : ''}.`
      : !isRep && isGenerating
        ? (c.generation_step_label ||
            `Generating… ${c.generation_progress_pct != null ? `${c.generation_progress_pct}%` : ''}`.trim())
        : !isRep && isFailed
          ? (c.generation_warning ||
              'Generation did not finish. Open the course to generate lessons or try again.')
          : !isRep && outlineIsPlanned
            ? 'Module outline is being generated for this program.'
            : null

  const enrollmentBlurb = enrollment
    ? enrollment.pathStatus === 'completed'
      ? 'Finished — open anytime to review lessons and practice.'
      : enrollment.pathStatus === 'previous'
        ? 'Paused when a newer program was assigned. Progress was not marked complete.'
        : null
    : null

  const description =
    (isRep
      ? c.description?.trim() ||
        enrollmentBlurb ||
        'Guided lessons, practice calls, and certification checkpoints.'
      : null) ||
    modulePreview ||
    c.description?.trim() ||
    'Hatch training program with guided lessons, practice, and certification.'

  const durationLabel = formatDurationMinutes(moduleCount)
  const meta = [
    enrollment?.progressLabel,
    !isRep ? audLabel || 'Training program' : null,
    !enrollment ? `${moduleCount} module${moduleCount === 1 ? '' : 's'}` : null,
    durationLabel,
    !isRep && hasDuplicateTitle ? 'Duplicate name' : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const enrollmentDone = enrollment?.pathStatus === 'completed'
  const enrollmentActive = enrollment?.pathStatus === 'active'
  const enrollmentPrevious = enrollment?.pathStatus === 'previous'

  return (
    <ProjectCard
      className={cn(
        'h-full',
        !isRep && selected && 'ring-2 ring-[color:var(--blue)]',
        enrollmentActive && 'ring-1 ring-[color:var(--bb)]',
        (enrollment?.pathStatus === 'locked' || enrollmentPrevious) && 'opacity-[0.92]',
      )}
      headerClassName="!aspect-auto h-[112px]"
      role="link"
      tabIndex={0}
      onMouseEnter={warmCourseDetail}
      onFocus={warmCourseDetail}
      onClick={() => {
        onOpenCourse?.()
        router.push(detailHref)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpenCourse?.()
          router.push(detailHref)
        }
      }}
      headerSlot={<CourseCardHero audienceTag={audTag || null} />}
      title={formatLibraryCourseTitle(c.title)}
      meta={meta}
      description={isRep ? undefined : humanizeDisplayText(description)}
      link={detailHref}
      linkText={isRep ? 'View program' : 'View course'}
      headerOverlay={
        enrollment ? (
          <div className="flex items-start justify-between gap-2">
            {enrollment.pathNumber ? (
              <span className="font-mono text-sn-xs font-semibold tabular-nums tracking-widest text-[color:var(--t2)]">
                {enrollment.pathNumber}
              </span>
            ) : (
              <span />
            )}
            {enrollmentDone ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)] shadow-sm backdrop-blur-md">
                <CheckCircle2 className="h-3 w-3" strokeWidth={2.5} aria-hidden />
                Done
              </span>
            ) : enrollmentActive ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--blue)] shadow-sm backdrop-blur-md">
                <span className="size-1.5 rounded-full bg-[color:var(--blue)]" aria-hidden />
                Active
              </span>
            ) : enrollmentPrevious ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] px-2 py-0.5 text-sn-xs font-semibold text-[color:var(--t2)] shadow-sm backdrop-blur-md">
                Previous
              </span>
            ) : null}
          </div>
        ) : isRep ? undefined : (
          <div className="flex items-start justify-between gap-2">
            {showSelect ? (
              <label
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] shadow-sm backdrop-blur-md"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={selectionDisabled}
                  title={selectionDisabled ? selectionDisabledReason : 'Select course'}
                  className="size-4 rounded border-[color:var(--line2)] accent-[color:var(--blue)]"
                  onChange={() => {
                    if (!selectionDisabled) onToggleSelect?.()
                  }}
                />
              </label>
            ) : (
              <span />
            )}
            <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={cn(
                    'flex size-8 items-center justify-center rounded-lg border border-[color:var(--line2)]',
                    'bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] text-[color:var(--t1)] shadow-sm backdrop-blur-md',
                    'opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100',
                    menuOpen && 'opacity-100',
                  )}
                  aria-label="Course options"
                  onClick={(e) => {
                    e.stopPropagation()
                  }}
                >
                  <MoreVertical className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={6}
                className="z-50 w-40 border-[color:var(--line)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-[var(--shadow-modal)]"
                onClick={(e) => e.stopPropagation()}
              >
                <DropdownMenuItem asChild>
                  <Link
                    href={hatchEdit}
                    className="flex items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Pencil className="size-3.5 text-[color:var(--t2)]" />
                    Edit course
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    onRequestDelete?.()
                  }}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )
      }
      badges={
        enrollment ? (
          <>
            {audLabel ? <span className={pillClass}>{audLabel}</span> : null}
            {enrollmentDone ? (
              <span className={cn(pillClass, 'border-transparent bg-[color:var(--gt)] text-[color:var(--g)]')}>
                Completed
              </span>
            ) : enrollmentActive ? (
              <span className={cn(pillClass, 'border-transparent bg-[color:var(--bt)] text-[color:var(--blue)]')}>
                In progress
              </span>
            ) : enrollmentPrevious ? (
              <span className={pillClass}>Previous program</span>
            ) : (
              <span className={pillClass}>Up next</span>
            )}
          </>
        ) : isRep ? (
          <>
            {audLabel ? <span className={pillClass}>{audLabel}</span> : null}
            {isNewHire ? <span className={pillClass}>Sales ramp</span> : null}
          </>
        ) : (
          <>
            {audLabel ? <span className={pillClass}>{audLabel}</span> : null}
            {isNewHire ? <span className={pillClass}>Sales ramp</span> : null}
            <span className={status.className}>{status.label}</span>
            {c.status === 'published' ? (
              <span className={pillClass}>Assignable</span>
            ) : null}
            {/* Count from API: modules where lesson blocks are missing or still placeholder copy */}
            {(c.incomplete_module_count ?? 0) > 0 && c.status === 'draft' ? (
              <span
                className={cn(
                  pillClass,
                  'border-transparent bg-[color:var(--at)] text-[color:var(--a)]',
                )}
              >
                {c.incomplete_module_count} need lessons
              </span>
            ) : null}
            {hasDuplicateTitle ? (
              <span
                className={cn(
                  pillClass,
                  'inline-flex items-center gap-1 text-amber-800 dark:text-amber-200',
                )}
              >
                <AlertTriangle className="size-3 shrink-0" aria-hidden />
                Duplicate name
              </span>
            ) : null}
          </>
        )
      }
      footerSlot={
        enrollment ? (
          enrollmentPrevious ? (
            <p className="text-sn-sm leading-snug text-[color:var(--t2)]">
              Not completed — replaced by a newer assigned program.
            </p>
          ) : (
            <button
              type="button"
              disabled={enrollment.learnDisabled}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-50"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (!enrollment.learnDisabled) enrollment.onLearn?.()
              }}
            >
              <Play className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden />
              {enrollment.learnLabel}
            </button>
          )
        ) : !isRep && c.status === 'archived' && onRequestRestore ? (
          <button
            type="button"
            disabled={restoring}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)] hover:underline disabled:pointer-events-none disabled:opacity-60"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onRequestRestore()
            }}
          >
            {restoring ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <RotateCcw className="size-4" aria-hidden />
            )}
            {restoring ? 'Restoring…' : 'Restore to draft'}
          </button>
        ) : isRep || !onRequestAssign || c.status === 'archived' ? undefined : (
        <button
          type="button"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--blue)] transition-colors hover:text-[color:var(--blue-h)] hover:underline"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onRequestAssign()
          }}
        >
          <UserPlus className="size-4" aria-hidden />
          {assignCtaLabel}
        </button>
        )
      }
    />
  )
}
