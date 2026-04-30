'use client'

import { useRouter } from 'next/navigation'
import type { LearningTrack } from '@/types/module'
import { ModuleCategoryArt } from '@/components/library/ModuleCategoryArt'
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens'
import { cn } from '@/lib/utils'
import { Route } from 'lucide-react'

type TracksSectionProps = {
  tracks: LearningTrack[]
  onEditTrack: (id: string) => void
}

export function TracksSection({ tracks, onEditTrack }: TracksSectionProps) {
  const router = useRouter()

  if (tracks.length === 0) {
    return (
      <section className="border-t border-[color:var(--line)] bg-[color:var(--bg)] px-7 py-14">
        <div className="text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)]">
            <Route className="size-6 text-[color:var(--blue)]" aria-hidden />
          </div>
          <p className="text-[15px] font-semibold text-[color:var(--t1)]">No tracks yet</p>
          <p className="mx-auto mt-2 max-w-md text-[14px] leading-relaxed text-[color:var(--t1)]/[0.65]">
            Bundle modules into a path so reps progress together with one assignment.
          </p>
          <button
            type="button"
            className="mt-6 text-[13px] font-semibold text-[color:var(--blue)] underline-offset-4 hover:underline"
            onClick={() => router.push('/library/tracks/new')}
          >
            + Create your first track
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="border-t border-[color:var(--line)] bg-[color:var(--bg)] px-7 pb-12 pt-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--blue)]">
            Learning paths
          </span>
          <h2 className="text-[18px] font-bold tracking-tight text-[color:var(--t1)]">Tracks</h2>
          <p className="mt-1 max-w-lg text-[15px] leading-relaxed text-[color:var(--t1)]/[0.68]">
            Completion rolls up by track — open one to edit structure or assignments.
          </p>
        </div>
        <button
          type="button"
          className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--blue)] transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)]"
          onClick={() => router.push('/library/tracks')}
        >
          Manage tracks →
        </button>
      </div>
      <div className="flex flex-col gap-3">
        {tracks.map((track) => {
          const modCount = track.modules.length
          const lessonCount = track.modules.reduce((a, m) => a + m.lesson_count, 0)
          return (
            <div
              key={track.id}
              role="button"
              tabIndex={0}
              className={cn(
                WORKSPACE_CARD_CLASS,
                'flex cursor-pointer items-center gap-4 px-4 py-4 transition-[border-color,box-shadow] duration-200 hover:border-[color:var(--bb)] hover:shadow-[0_8px_28px_-12px_rgba(0,0,0,0.4)]',
              )}
              onClick={() => router.push(`/library/tracks/${track.id}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  router.push(`/library/tracks/${track.id}`)
                }
              }}
            >
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]">
                <div className="scale-95">
                  <ModuleCategoryArt category={track.category} visualTone="elevated" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold leading-snug text-[color:var(--t1)]">{track.name}</p>
                <p className="mt-1 text-[13px] text-[color:var(--t1)]/[0.55]">
                  {modCount} modules · {lessonCount} lessons · {track.assigned_rep_count} reps assigned
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center sm:gap-4">
                <div className="flex flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
                  <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[color:var(--s4)]">
                    <div
                      className="h-full rounded-full bg-[color:var(--blue)]"
                      style={{ width: `${Math.min(100, track.avg_completion_pct)}%` }}
                    />
                  </div>
                  <span className="text-[12px] font-bold tabular-nums text-[color:var(--blue)]">{track.avg_completion_pct}%</span>
                  <span className="hidden text-[11px] text-[color:var(--t1)]/[0.48] sm:inline">avg completion</span>
                </div>
                <button
                  type="button"
                  className="shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[11px] font-semibold text-[color:var(--t1)]/[0.8] transition-colors hover:border-[color:var(--bb)] hover:text-[color:var(--t1)]"
                  onClick={(e) => {
                    e.stopPropagation()
                    onEditTrack(track.id)
                  }}
                >
                  Edit track
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
