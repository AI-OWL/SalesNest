'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { AlertTriangle, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import type { LibraryCourse } from '@/types/module'
import { cn } from '@/lib/utils'

function libraryAudienceLabel(tag: string | null | undefined): string | null {
  if (!tag) return null
  const map: Record<string, string> = {
    new_hire:    'New hires',
    experienced: 'Experienced reps',
    existing:    'Existing reps',
    manager:     'Managers',
    all_reps:    'All reps',
    mixed:       'Mixed audience',
  }
  return map[tag] ?? tag.replace(/_/g, ' ')
}

// Restored the color palette specifically for the tags
const PALETTE = [
  { pillBg: '#25204a', pillText: '#8b7cf8' }, // muted violet
  { pillBg: '#2e1c0a', pillText: '#c47a3a' }, // muted amber-orange
  { pillBg: '#0e2233', pillText: '#4a90b8' }, // muted sky
  { pillBg: '#2a1e0a', pillText: '#b8864a' }, // muted amber
  { pillBg: '#2a1020', pillText: '#b06090' }, // muted pink
  { pillBg: '#181d3a', pillText: '#6b7fc4' }, // muted indigo
]

function hashIndex(str: string): number {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h % PALETTE.length
}

function getColors(tag: string | null | undefined) {
  if (!tag) return PALETTE[0]
  return PALETTE[hashIndex(tag)]
}

type LibraryCourseGridCardProps = {
  course: LibraryCourse
  moduleCount: number
  onRequestAssign: () => void
  onRequestDelete?: () => void
}

export function LibraryCourseGridCard({
  course: c,
  moduleCount,
  onRequestAssign,
  onRequestDelete,
}: LibraryCourseGridCardProps) {
  const audLabel = libraryAudienceLabel(c.library_audience)
  const audTag   = c.library_audience?.trim() ?? ''
  const colors   = getColors(audTag)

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
  const hatchEdit  = `/hatch/admin/course/edit?courseId=${encodeURIComponent(c.id)}`

  return (
    <div
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-xl', // h-full ensures equal height in a grid
        'bg-[color:var(--s2)] border border-[color:var(--line)]',
        'shadow-sm transition-all duration-200',
        'hover:border-[color:var(--line2)] hover:shadow-md'
      )}
    >
      {/* ── HEADER & BODY ──────────────────────────────────── */}
      <div className="flex flex-1 flex-col p-5">
        
        {/* Top Row: Colored Tag & Menu */}
        <div className="mb-4 flex items-start justify-between">
          {audLabel ? (
            <span 
              className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow-sm"
              style={{ backgroundColor: colors.pillBg, color: colors.pillText }}
            >
              {audLabel}
            </span>
          ) : (
             <div className="h-5" /> // Spacer to keep title aligned if no tag exists
          )}

          {/* Three-dot menu */}
          <div ref={menuRef} className="relative -mr-2 -mt-2">
            <button
              type="button"
              className={cn(
                'flex size-8 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                menuOpen && 'bg-[color:var(--s3)] text-[color:var(--t1)]'
              )}
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuOpen(v => !v) }}
            >
              <MoreVertical className="size-4" />
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-9 z-20 w-36 overflow-hidden rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] p-1 shadow-lg backdrop-blur-sm animate-in fade-in zoom-in-95 duration-100">
                <Link
                  href={hatchEdit}
                  className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-[12px] font-medium text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                  onClick={(e) => { e.stopPropagation(); setMenuOpen(false) }}
                >
                  <Pencil className="size-3.5 text-[color:var(--t2)]" />
                  Edit
                </Link>
                <div className="my-1 h-px bg-[color:var(--line)]" />
                <button
                  type="button"
                  className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-[12px] font-medium text-red-500 hover:bg-red-500/10"
                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenuOpen(false); onRequestDelete?.() }}
                >
                  <Trash2 className="size-3.5" />
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <div className="mb-2 flex flex-wrap items-start gap-2">
          <h3 className="line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-snug text-[color:var(--t1)] transition-colors group-hover:text-[color:var(--blue)]">
            {c.title}
          </h3>
          {c.dna_stale && c.status === 'draft' ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[color:color-mix(in_oklab,var(--a)_14%,var(--s3))] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--a)]">
              <AlertTriangle className="size-3" aria-hidden />
              DNA stale
            </span>
          ) : null}
        </div>

        <p className="mb-4 line-clamp-2 flex-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
          {c.description || <span className="italic text-[color:var(--t3)]">No description provided.</span>}
        </p>
      </div>

      {/* ── FOOTER: METADATA & ACTIONS ─────────────────────── */}
      <div className="mt-auto flex flex-col border-t border-[color:var(--line)] bg-[color:var(--s1)]/50 p-5">
        
        {/* Metadata */}
        <div className="mb-5 flex items-center justify-between text-[12px] font-medium text-[color:var(--t2)]">
          <div className="flex items-center gap-2">
            <span>{moduleCount} module{moduleCount === 1 ? '' : 's'}</span>
          </div>
          
          <div className="flex items-center gap-1.5">
            {/* Status Indicator */}
            <span 
              className={cn(
                "size-1.5 rounded-full",
                c.status?.toLowerCase() === 'draft' ? "bg-amber-500" : "bg-emerald-500"
              )} 
            />
            <span className="text-[11px] uppercase tracking-wider text-[color:var(--t2)]">{c.status}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3">
          <Link
            href={detailHref}
            className="flex flex-1 items-center justify-center rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-2 text-[13px] font-medium text-[color:var(--t1)] shadow-sm transition-colors hover:bg-[color:var(--s3)] hover:border-[color:var(--line2)] active:scale-[0.98]"
          >
            Open
          </Link>
          <button
            type="button"
            className="flex flex-1 items-center justify-center rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition-all hover:brightness-110 active:scale-[0.98]"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onRequestAssign() }}
          >
            Assign
          </button>
        </div>
      </div>
    </div>
  )
}