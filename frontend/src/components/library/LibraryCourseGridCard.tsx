'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, MoreVertical, Pencil, RotateCcw, Trash2, UserPlus } from 'lucide-react'
import type { LibraryCourse } from '@/types/module'
import { CourseCardHero } from '@/components/library/CourseCardHero'
import { ProjectCard } from '@/components/ui/project-card'
import { cn } from '@/lib/utils'
import { prefetchLibraryCourseNav } from '@/lib/nav/prefetchMainNav'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import {
  libraryAudienceReviewLabel,
  normalizeLibraryAudienceTag,
} from '@/lib/library/libraryAudienceLabels'

function formatDurationMinutes(moduleCount: number): string {
  const mins = Math.max(moduleCount * 35, 35)
  if (mins < 60) return `~${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `~${h}h ${m}m` : `~${h}h`
}

const pillClass =
  'rounded-md border border-[color:var(--line)] bg-[color:var(--s4)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--t2)]'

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

type LibraryCourseGridCardProps = {
  course: LibraryCourse
  moduleCount: number
  moduleOutline?: { id: string; title: string }[]
  outlineIsPlanned?: boolean
  /** Admin/owner: full actions. Rep: browse-only card matching the same visual. */
  variant?: 'admin' | 'rep'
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
  const isRep = variant === 'rep'
  const audLabel = libraryAudienceReviewLabel(c.library_audience)
  const audTag = normalizeLibraryAudienceTag(c.library_audience) ?? ''
  const isGenerating =
    c.generation_status === 'queued' || c.generation_status === 'running'
  const isFailed = c.generation_status === 'failed'
  const status = isGenerating
    ? { label: 'Generating', className: cn(pillClass, 'text-[color:var(--blue)]') }
    : isFailed
      ? { label: 'Needs attention', className: cn(pillClass, 'text-[color:var(--r)]') }
      : statusBadge(c.status)
  const isNewHire = audTag === 'new_hire'
  const showSelect = typeof onToggleSelect === 'function'

  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    if (menuOpen) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [menuOpen])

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
    moduleOutline && moduleOutline.length > 0
      ? `Includes ${moduleOutline
          .slice(0, 3)
          .map((m) => m.title)
          .join(', ')}${moduleOutline.length > 3 ? `, and ${moduleOutline.length - 3} more` : ''}.`
      : isGenerating
        ? (c.generation_step_label ||
            `Generating… ${c.generation_progress_pct != null ? `${c.generation_progress_pct}%` : ''}`.trim())
        : isFailed
          ? (c.generation_warning ||
              'Generation did not finish. Open the course to generate lessons or try again.')
          : outlineIsPlanned
          ? 'Module outline is being generated for this program.'
          : null

  const description =
    modulePreview ||
    c.description?.trim() ||
    'Hatch training program with guided lessons, practice, and certification.'

  const durationLabel = formatDurationMinutes(moduleCount)
  const meta = [
    ...(isRep ? [] : [audLabel || 'Training program']),
    `${moduleCount} module${moduleCount === 1 ? '' : 's'}`,
    durationLabel,
    !isRep && c.dna_stale && c.status === 'draft' ? 'DNA update needed' : null,
    !isRep && hasDuplicateTitle ? 'Duplicate name' : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <ProjectCard
      className={cn('h-full', !isRep && selected && 'ring-2 ring-[color:var(--blue)]')}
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
      title={c.title}
      meta={meta}
      description={description}
      link={detailHref}
      linkText={isRep ? 'View program' : 'View course'}
      headerOverlay={
        isRep ? undefined : (
        <>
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
            <div ref={menuRef} className="relative">
              <button
                type="button"
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border border-[color:var(--line2)]',
                  'bg-[color:color-mix(in_oklab,var(--s1)_92%,transparent)] text-[color:var(--t1)] shadow-sm backdrop-blur-md',
                  'opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100',
                  menuOpen && 'opacity-100',
                )}
                aria-label="Course options"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setMenuOpen((v) => !v)
                }}
              >
                <MoreVertical className="size-4" />
              </button>
              {menuOpen ? (
                <div className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] p-1 shadow-lg">
                  <Link
                    href={hatchEdit}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                    onClick={(e) => {
                      e.stopPropagation()
                      setMenuOpen(false)
                    }}
                  >
                    <Pencil className="size-3.5 text-[color:var(--t2)]" />
                    Edit course
                  </Link>
                  <div className="my-1 h-px bg-[color:var(--line)]" />
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-[color:var(--r)] hover:bg-[color:var(--rt)]"
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      setMenuOpen(false)
                      onRequestDelete?.()
                    }}
                  >
                    <Trash2 className="size-3.5" />
                    Delete
                  </button>
                </div>
              ) : null}
            </div>
          </div>
          {(isNewHire || (c.dna_stale && c.status === 'draft') || hasDuplicateTitle) ? (
            <div className="flex flex-wrap gap-1.5">
              {isNewHire ? (
                <span className={pillClass}>Sales ramp</span>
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
              {c.dna_stale && c.status === 'draft' ? (
                <span className={cn(pillClass, 'inline-flex items-center gap-1')}>
                  <AlertTriangle className="size-3 shrink-0" aria-hidden />
                  DNA stale
                </span>
              ) : null}
            </div>
          ) : (
            <span />
          )}
        </>
        )
      }
      badges={
        isRep ? (
          <>
            {audLabel ? <span className={pillClass}>{audLabel}</span> : null}
            {isNewHire ? <span className={pillClass}>Sales ramp</span> : null}
          </>
        ) : (
          <>
            {audLabel && !isNewHire ? <span className={pillClass}>{audLabel}</span> : null}
            <span className={status.className}>{status.label}</span>
            {c.status === 'published' ? <span className={pillClass}>Assignable</span> : null}
          </>
        )
      }
      footerSlot={
        !isRep && c.status === 'archived' && onRequestRestore ? (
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
        ) : isRep || !onRequestAssign || c.status !== 'published' ? undefined : (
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
          Assign reps
        </button>
        )
      }
    />
  )
}
