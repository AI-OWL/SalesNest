'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import type { TrainingModule } from '@/types/module'
import { PageHeader } from '@/components/ui/PageHeader'
import { libraryModuleEditorHref } from '@/lib/library/moduleEditorHref'
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'

function statusLabel(status: TrainingModule['status']): string {
  if (status === 'live') return 'Live'
  if (status === 'in_review') return 'In review'
  if (status === 'draft') return 'Draft'
  return 'Archived'
}

export function LibraryModuleDetailPage({ moduleId }: { moduleId: string }) {
  const [mod, setMod] = useState<TrainingModule | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setErr(null)
    try {
      const res = await fetch(`/api/modules/${encodeURIComponent(moduleId)}`)
      if (!res.ok) {
        setMod(null)
        setErr(res.status === 404 ? 'Module not found' : 'Could not load this module.')
        return
      }
      setMod((await res.json()) as TrainingModule)
    } catch {
      setMod(null)
      setErr('Could not load this module.')
    } finally {
      setLoading(false)
    }
  }, [moduleId])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        <div className="flex flex-1 items-center justify-center p-12">
          <div
            className="size-9 animate-spin rounded-full border-2 border-[color:var(--line2)] border-t-[color:var(--blue)]"
            aria-hidden
          />
          <span className="sr-only">Loading module</span>
        </div>
      </div>
    )
  }

  if (err || !mod) {
    return (
      <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
          <p className="max-w-md text-[15px] text-[color:var(--t1)]/[0.75]">{err ?? 'Module not found'}</p>
          <Link
            href="/library"
            className="text-sm font-semibold text-[color:var(--blue)] underline-offset-4 hover:underline"
          >
            ← Back to library
          </Link>
        </div>
      </div>
    )
  }

  const hatchEditor = libraryModuleEditorHref(mod.id)

  return (
    <div className="sn-library-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none min-h-0 flex-1 overflow-y-auto">
        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          overline="Module"
          title={mod.title}
          description={`${mod.type_label} · ${mod.lesson_count} lesson${mod.lesson_count === 1 ? '' : 's'} · ~${mod.estimated_minutes} min · ${mod.assigned_reps.length} rep${mod.assigned_reps.length === 1 ? '' : 's'} assigned`}
          backHref="/library"
          backLabel="Back to library"
          actions={
            <>
              <span className="rounded-md border border-[color:var(--line)] bg-[color:var(--s3)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--t1)]/[0.8]">
                {statusLabel(mod.status)}
              </span>
              <Link href={hatchEditor} className="btn-ghost text-[12px] font-medium">
                Hatch editor
              </Link>
            </>
          }
        />

        {mod.built_from_dna_at ? (
          <div className="mx-auto max-w-3xl px-7 pt-6">
            <div
              className="rounded-lg border px-4 py-3 text-[12px] leading-relaxed text-[color:var(--t1)]/[0.85]"
              style={{
                borderColor: 'rgba(79,142,247,0.22)',
                background: 'rgba(79,142,247,0.09)',
              }}
            >
              <span className="font-semibold text-[color:var(--blue)]">Built from DNA</span>{' '}
              <span className="text-[color:var(--t2)]">
                snapshot {new Date(mod.built_from_dna_at).toLocaleString()} — modules keep this context until you regenerate.
              </span>
            </div>
          </div>
        ) : null}

        {mod.status === 'draft' && mod.dna_stale ? (
          <div className="mx-auto max-w-3xl px-7 pt-4">
            <div
              className="rounded-lg border px-4 py-3 text-[12px]"
              style={{
                borderColor: 'rgba(255,159,10,0.22)',
                background: 'rgba(255,159,10,0.10)',
                color: 'var(--t1)',
              }}
            >
              <p className="font-semibold text-[#FF9F0A]">Your DNA improved since this was built.</p>
              <p className="mt-1 text-[color:var(--t2)]">Regenerate in the library editor flow to pull the latest company profile.</p>
            </div>
          </div>
        ) : null}

        <div className="mx-auto max-w-3xl px-7 py-8">
          <p className="text-[15px] leading-relaxed text-[color:var(--t1)]/[0.72]">{mod.description}</p>

          <section className="mt-8">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--blue)]">Lessons</h3>
            {mod.lessons.length === 0 ? (
              <p className="mt-3 text-[14px] text-[color:var(--t1)]/[0.55]">
                No lessons yet. Add structure in the Hatch editor when your course is connected, or keep building from the library.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {mod.lessons.map((lesson, i) => (
                  <li
                    key={lesson.id}
                    className={cn(WORKSPACE_CARD_CLASS, 'flex items-center justify-between gap-3 px-4 py-3 text-left')}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[color:var(--t1)]">
                        {i + 1}. {lesson.title}
                      </p>
                      <p className="text-[11px] text-[color:var(--t1)]/[0.5]">{lesson.type.replace(/_/g, ' ')}</p>
                    </div>
                    <span className="shrink-0 text-[11px] tabular-nums text-[color:var(--t1)]/[0.45]">
                      {lesson.duration_minutes} min
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="mt-10 flex flex-wrap gap-3">
            <Link href="/library" className="btn-ghost text-[12px] font-medium">
              ← Library
            </Link>
            <Link href={hatchEditor} className="btn-primary text-[12px] font-semibold">
              Open in Hatch editor
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
