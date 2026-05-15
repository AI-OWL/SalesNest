'use client'

import Link from 'next/link'
import { BookOpen, Layers, UserPlus } from 'lucide-react'
import type { LibraryCourse } from '@/types/module'
import { cn } from '@/lib/utils'

function libraryAudienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire: 'New hires',
    experienced: 'Experienced reps',
    existing: 'Existing reps',
    manager: 'Managers',
    all_reps: 'All reps',
    mixed: 'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

function audienceBadgeClass(tag: string): string {
  if (tag === 'new_hire') return 'bg-emerald-500/10 text-emerald-500 dark:text-emerald-400'
  if (tag === 'experienced') return 'bg-sky-500/10 text-sky-500 dark:text-sky-400'
  if (tag === 'existing') return 'bg-violet-500/10 text-violet-500 dark:text-violet-400'
  if (tag === 'manager') return 'bg-amber-500/10 text-amber-500 dark:text-amber-400'
  if (tag === 'all_reps') return 'bg-[color:var(--bt)] text-[color:var(--blue)]'
  return 'bg-[color:var(--s4)] text-[color:var(--t2)]'
}

type LibraryCourseGridCardProps = {
  course: LibraryCourse
  moduleCount: number
  onRequestAssign: () => void
}

export function LibraryCourseGridCard({ course: c, moduleCount, onRequestAssign }: LibraryCourseGridCardProps) {
  const audLabel = libraryAudienceLabel(c.library_audience)
  const audTag = c.library_audience?.trim()
  const detailHref = `/library/courses/${encodeURIComponent(c.id)}`
  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(c.id)}`

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-xl bg-[color:var(--s2)]',
        'border border-[color:var(--line)] shadow-sm transition-all hover:shadow-md hover:border-[color:var(--line2)]',
      )}
    >
      <Link href={detailHref} className="absolute inset-0 z-0" aria-label={`Open ${c.title}`} />
      
      {/* HEADER BANNER - CLEAN B2B LOOK */}
      <div className="relative z-[1] pointer-events-none h-28 w-full shrink-0 overflow-hidden bg-gradient-to-br from-[color:var(--s3)] to-[color:var(--s2)]">
        {/* Subtle Watermark Icon */}
        <BookOpen 
          className="absolute -bottom-4 -right-4 size-32 text-[color:var(--line)] opacity-30" 
          aria-hidden 
        />
        
        {/* TOP LEFT BADGES */}
        <div className="absolute left-4 top-4 flex flex-wrap items-center gap-2">
          <span className="rounded-md border border-[color:var(--line)] bg-[color:var(--s2)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--t2)] shadow-sm">
            {c.status}
          </span>
          {audLabel && audTag ? (
            <span
              className={`rounded-md border border-[color:var(--line)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider shadow-sm ${audienceBadgeClass(audTag)}`}
            >
              {audLabel}
            </span>
          ) : null}
        </div>
      </div>

      {/* CONTENT BODY */}
      <div className="relative z-[1] flex min-h-0 flex-1 flex-col p-5 pointer-events-auto">
        <h3 className="line-clamp-2 min-h-[2.75rem] text-[16px] font-bold leading-snug text-[color:var(--t1)]">
          {c.title}
        </h3>
        
        {c.description ? (
          <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
            {c.description}
          </p>
        ) : (
          <p className="mt-1.5 text-[13px] text-[color:var(--t3)] italic">
            Program container in Hatch
          </p>
        )}
        
        <div className="mt-4 flex items-center gap-x-2 text-[13px] font-semibold text-[color:var(--t2)]">
          <Layers className="size-4 text-[color:var(--blue)]" aria-hidden />
          {moduleCount} course{moduleCount === 1 ? '' : 's'}
        </div>

        {/* ACTIONS */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[color:var(--line)] pt-4">
          <button
            type="button"
            className="relative z-[2] inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[13px] font-medium text-white shadow-sm transition-opacity hover:opacity-90 active:scale-95"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onRequestAssign()
            }}
          >
            <UserPlus className="size-4" aria-hidden />
            Assign
          </button>
          <Link
            href={hatchEdit}
            className="relative z-[2] inline-flex flex-1 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-2 text-[13px] font-medium text-[color:var(--t1)] shadow-sm transition-colors hover:bg-[color:var(--s3)] active:scale-95"
            onClick={(e) => e.stopPropagation()}
          >
            Edit in Hatch
          </Link>
        </div>
      </div>
    </div>
  )
}