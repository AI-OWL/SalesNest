'use client'

import Link from 'next/link'
import { BookOpen, Layers, UserPlus } from 'lucide-react'
import type { LibraryCourse } from '@/types/module'
import { cn } from '@/lib/utils'

function courseAccentFromId(id: string): { from: string; to: string } {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  const a = h % 360
  const b = (h * 7 + 140) % 360
  return {
    from: `hsl(${a} 52% 36%)`,
    to: `hsl(${b} 48% 22%)`,
  }
}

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
  if (tag === 'new_hire') return 'bg-emerald-500/20 text-emerald-100'
  if (tag === 'experienced') return 'bg-sky-500/20 text-sky-100'
  if (tag === 'existing') return 'bg-violet-500/20 text-violet-100'
  if (tag === 'manager') return 'bg-amber-500/20 text-amber-100'
  if (tag === 'all_reps') return 'bg-white/10 text-white/90'
  return 'bg-white/10 text-white/80'
}

type LibraryCourseGridCardProps = {
  course: LibraryCourse
  moduleCount: number
  onRequestAssign: () => void
}

export function LibraryCourseGridCard({ course: c, moduleCount, onRequestAssign }: LibraryCourseGridCardProps) {
  const accent = courseAccentFromId(c.id)
  const audLabel = libraryAudienceLabel(c.library_audience)
  const audTag = c.library_audience?.trim()
  const detailHref = `/library/courses/${encodeURIComponent(c.id)}`
  const hatchEdit = `/hatch/admin/course/edit?courseId=${encodeURIComponent(c.id)}`

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl bg-[color:var(--s2)]',
        'shadow-[0_1px_0_rgba(255,255,255,0.04)_inset] ring-1 ring-white/[0.06] transition-shadow hover:shadow-lg hover:ring-white/[0.09]',
      )}
    >
      <Link href={detailHref} className="absolute inset-0 z-0 rounded-2xl" aria-label={`Open ${c.title}`} />
      <div className="relative z-[1] pointer-events-none aspect-[16/9] w-full overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(145deg, ${accent.from}, ${accent.to})`,
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
          <span className="rounded-md bg-black/35 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white/95 backdrop-blur-sm">
            {c.status}
          </span>
          {audLabel && audTag ? (
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide backdrop-blur-sm ${audienceBadgeClass(audTag)}`}
            >
              {audLabel}
            </span>
          ) : null}
        </div>
        <div className="absolute bottom-3 left-3 flex items-center gap-2 text-white/90">
          <BookOpen className="size-5 opacity-90" aria-hidden />
        </div>
      </div>

      <div className="relative z-[1] flex min-h-0 flex-1 flex-col p-4 pt-3 pointer-events-auto">
        <h3 className="line-clamp-2 min-h-[2.5rem] text-[15px] font-semibold leading-snug text-[color:var(--t1)]">
          {c.title}
        </h3>
        {c.description ? (
          <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{c.description}</p>
        ) : (
          <p className="mt-1 text-[12px] text-[color:var(--t3)]">Program container in Hatch</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[color:var(--t2)]">
          <span className="inline-flex items-center gap-1">
            <Layers className="size-3.5 text-[color:var(--blue)]" aria-hidden />
            {moduleCount} module{moduleCount === 1 ? '' : 's'}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className="relative z-[2] inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-95"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onRequestAssign()
            }}
          >
            <UserPlus className="size-3.5" aria-hidden />
            Assign
          </button>
          <Link
            href={hatchEdit}
            className="relative z-[2] inline-flex items-center rounded-lg bg-[color:var(--s3)] px-3 py-2 text-[12px] font-medium text-[color:var(--t1)] ring-1 ring-white/[0.08] hover:bg-[color:var(--bt)]"
            onClick={(e) => e.stopPropagation()}
          >
            Edit in Hatch
          </Link>
        </div>
      </div>
    </div>
  )
}
