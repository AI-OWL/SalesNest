'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Copy, MoreHorizontal, Pencil, Trash2, UserPlus } from 'lucide-react'
import type { ModuleStatus, TrainingModule } from '@/types/module'
import { ModuleCategoryArt } from '@/components/library/ModuleCategoryArt'
import { libraryCategoryHeroBackground } from '@/components/library/libraryCardArt'
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens'
import { libraryModuleDetailHref } from '@/lib/library/moduleEditorHref'
import { getModuleProxyAuthHeaders } from '@/lib/library/moduleProxyAuth'
import { cn } from '@/lib/utils'

type ModuleCardProps = {
  module: TrainingModule
  onAssign: (m: TrainingModule) => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onModuleUpdate: (m: TrainingModule) => void
  onModuleAdd: (m: TrainingModule) => void
}

function statusDotColor(status: ModuleStatus): string {
  if (status === 'draft') return 'var(--blue)'
  if (status === 'in_review') return 'var(--a)'
  if (status === 'live') return 'var(--g)'
  return 'var(--t3)'
}

function statusBadge(status: ModuleStatus): { bg: string; fg: string; label: string } {
  if (status === 'draft') return { bg: 'var(--bt)', fg: 'var(--blue)', label: 'Draft' }
  if (status === 'in_review') return { bg: 'var(--at)', fg: 'var(--a)', label: 'In review' }
  if (status === 'live') return { bg: 'var(--gt)', fg: 'var(--g)', label: 'Live' }
  return { bg: 'var(--s4)', fg: 'var(--t3)', label: 'Archived' }
}

export function ModuleCard({ module, onAssign, onEdit, onDelete, onModuleUpdate, onModuleAdd }: ModuleCardProps) {
  const router = useRouter()
  const [menuOpen, setMenuOpen] = useState(false)
  const [subOpen, setSubOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const closeAll = useCallback(() => {
    setMenuOpen(false)
    setSubOpen(false)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll()
    }
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) closeAll()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDoc)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDoc)
    }
  }, [menuOpen, closeAll])

  const patchStatus = async (status: ModuleStatus) => {
    const courseId = module.hatch_course_id ?? module.id
    const res = await fetch(`/api/modules/${encodeURIComponent(courseId)}`, {
      method: 'PATCH',
      headers: await getModuleProxyAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ status }),
    })
    if (res.ok) {
      const next = (await res.json()) as TrainingModule
      onModuleUpdate(next)
    }
    closeAll()
  }

  const duplicate = async () => {
    const res = await fetch(`/api/modules/${module.id}/duplicate`, { method: 'POST' })
    if (res.ok) {
      const copy = (await res.json()) as TrainingModule
      onModuleAdd(copy)
    }
    closeAll()
  }

  const goDetail = () => {
    router.push(libraryModuleDetailHref(module.id))
  }

  const badge = statusBadge(module.status)

  return (
    <div
      role="button"
      tabIndex={0}
      className={cn(
        WORKSPACE_CARD_CLASS,
        'cursor-pointer overflow-hidden transition-[border-color,box-shadow] duration-200 hover:border-[color:var(--bb)] hover:shadow-[0_8px_28px_-12px_rgba(0,0,0,0.45)]',
      )}
      onClick={goDetail}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          goDetail()
        }
      }}
    >
      <div
        className="relative flex h-[5.5rem] items-center justify-center overflow-hidden border-b border-[color:var(--line)]"
        style={{ background: libraryCategoryHeroBackground(module.category) }}
      >
        <span
          className="absolute right-3.5 top-3 size-2.5 rounded-full ring-2 ring-[color:var(--s3)]"
          style={{ background: statusDotColor(module.status) }}
          aria-hidden
        />
        <div className="relative z-[1]">
          <ModuleCategoryArt category={module.category} visualTone="elevated" />
        </div>
      </div>

      <div className="px-5 pb-4 pt-5">
        <p className="mb-2 inline-flex rounded-md border border-[color:var(--line)] bg-[color:var(--s2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]/[0.72]">
          {module.type_label}
        </p>
        <h3 className="mb-2 line-clamp-1 text-[16px] font-semibold leading-snug tracking-tight text-[color:var(--t1)]">
          {module.title}
        </h3>
        <p className="mb-4 line-clamp-2 text-[14px] leading-relaxed text-[color:var(--t1)]/[0.68]">{module.description}</p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12px] text-[color:var(--t1)]/[0.52]">
          <span
            className="rounded font-semibold"
            style={{
              padding: '3px 8px',
              background: badge.bg,
              color: badge.fg,
            }}
          >
            {badge.label}
          </span>
          <span className="text-[color:var(--t3)]">·</span>
          <span>
            {module.lesson_count} lesson{module.lesson_count === 1 ? '' : 's'}
          </span>
          <span>·</span>
          <span>~{module.estimated_minutes} min</span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-[color:var(--line)] bg-[color:var(--s2)] px-5 py-3.5">
        <div className="flex min-w-0 items-center">
          {module.assigned_reps.length > 0 ? (
            <>
              <div className="flex items-center">
                {module.assigned_reps.slice(0, 3).map((r, i) => (
                  <span
                    key={r.id}
                    className="flex size-[22px] items-center justify-center rounded-full border-2 border-[color:var(--s3)] bg-[color:var(--s4)] text-[9px] font-bold text-[color:var(--t1)]/[0.75]"
                    style={{ marginLeft: i ? -6 : 0 }}
                  >
                    {r.initials}
                  </span>
                ))}
              </div>
              {module.assigned_reps.length > 3 ? (
                <span className="ml-1 shrink-0 text-[11px] font-semibold text-[color:var(--t1)]/[0.55]">
                  +{module.assigned_reps.length - 3}
                </span>
              ) : null}
              <span className="ml-2 shrink-0 text-[11px] text-[color:var(--t1)]/[0.5]">
                {module.assigned_reps.length} rep{module.assigned_reps.length === 1 ? '' : 's'}
              </span>
            </>
          ) : (
            <span className="text-[11px] text-[color:var(--t1)]/[0.5]">Not assigned</span>
          )}
        </div>

        <div className="flex items-center gap-2" ref={menuRef}>
          <div className="relative">
            <button
              type="button"
              aria-label="Module options"
              className="inline-flex size-8 items-center justify-center rounded-md border border-[color:var(--line)] bg-transparent text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)]"
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen((v) => !v)
              }}
            >
              <MoreHorizontal className="size-4" />
            </button>
            {menuOpen ? (
              <div
                className="absolute bottom-[calc(100%+6px)] right-0 z-50 min-w-[160px] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-lg"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEdit(module.id)
                    closeAll()
                  }}
                >
                  <Pencil className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                  Edit module
                </button>
                {module.status === 'live' ? (
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                    onClick={(e) => {
                      e.stopPropagation()
                      onAssign(module)
                      closeAll()
                    }}
                  >
                    <UserPlus className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                    Assign to reps
                  </button>
                ) : null}
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                  onClick={(e) => {
                    e.stopPropagation()
                    void duplicate()
                  }}
                >
                  <Copy className="size-3.5 shrink-0 text-[color:var(--t2)]" aria-hidden />
                  Duplicate
                </button>
                <div className="relative" onMouseEnter={() => setSubOpen(true)} onMouseLeave={() => setSubOpen(false)}>
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Change status
                    <span aria-hidden>›</span>
                  </button>
                  {subOpen ? (
                    <div className="absolute left-[calc(100%-4px)] top-0 z-[60] min-w-[160px] rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-1 shadow-lg">
                      {(
                        [
                          ['live', 'Set as live'],
                          ['draft', 'Move to draft'],
                          ['in_review', 'Send for review'],
                          ['archived', 'Archive'],
                        ] as const
                      ).map(([st, label]) => (
                        <button
                          key={st}
                          type="button"
                          className="block w-full cursor-pointer rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--t1)] hover:bg-[color:var(--s3)]"
                          onClick={(e) => {
                            e.stopPropagation()
                            void patchStatus(st)
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="my-1 h-px bg-[color:var(--line)]" />
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-left text-[13px] text-[color:var(--r)] hover:bg-[color:var(--s3)]"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete(module.id)
                    closeAll()
                  }}
                >
                  <Trash2 className="size-3.5 shrink-0" aria-hidden />
                  Delete
                </button>
              </div>
            ) : null}
          </div>

          {module.status === 'live' ? (
            <button
              type="button"
              className="btn-primary rounded-md px-3 py-1.5 text-[11px] font-semibold"
              onClick={(e) => {
                e.stopPropagation()
                onAssign(module)
              }}
            >
              Assign
            </button>
          ) : module.status === 'archived' ? (
            <button
              type="button"
              className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)]"
              onClick={(e) => {
                e.stopPropagation()
                void patchStatus('draft')
              }}
            >
              Restore
            </button>
          ) : (
            <button
              type="button"
              className="rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[11px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)]"
              onClick={(e) => {
                e.stopPropagation()
                onEdit(module.id)
              }}
            >
              Edit
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
