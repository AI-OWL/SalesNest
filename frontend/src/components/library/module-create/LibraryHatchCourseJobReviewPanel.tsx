'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  generateHatchModuleContent,
  pollHatchGenerationStatus,
} from '@/lib/library/courseAdminApi'
import { useHatchCourseStore } from '@/store/hatchCourseStore'
import { libraryAudienceReviewLabel } from '@/lib/library/libraryAudienceLabels'
import {
  LIBRARY_COURSE_EDITOR_LABEL,
  LIBRARY_COURSE_EDITOR_OPEN_TITLE,
  libraryCourseEditorOpenAriaLabel,
} from '@/lib/library/libraryCourseDisplay'

type LibraryHatchCourseJobReviewPanelProps = {
  courseId: string
  /** Fires when user follows a primary navigation link (library prefetch / parent state). */
  onNavigateAway?: () => void | Promise<void>
  /** Regenerate belongs in the course editor, not first-run completion screens. */
  showRegenerate?: boolean
}

export function LibraryHatchCourseJobReviewPanel({
  courseId,
  onNavigateAway,
  showRegenerate = false,
}: LibraryHatchCourseJobReviewPanelProps) {
  const fetchHatchCourse = useHatchCourseStore((s) => s.fetchCourse)
  const hatchCourseForReview = useHatchCourseStore((s) => s.course)
  const hatchCourseLoading = useHatchCourseStore((s) => s.loading)

  useEffect(() => {
    void fetchHatchCourse(courseId)
  }, [courseId, fetchHatchCourse])

  const reviewCourse = hatchCourseForReview?.id === courseId ? hatchCourseForReview : null
  const sortedMods = reviewCourse?.modules
    ? [...reviewCourse.modules].sort((a, b) => a.order_index - b.order_index)
    : []
  const aud = libraryAudienceReviewLabel(reviewCourse?.library_audience ?? null)
  const editHref = `/hatch/admin/course/edit?courseId=${encodeURIComponent(courseId)}`
  const [regenerating, setRegenerating] = useState(false)
  const [regenError, setRegenError] = useState<string | null>(null)

  const handleRegenerateCourse = useCallback(async () => {
    if (regenerating) return
    setRegenerating(true)
    setRegenError(null)
    const started = await generateHatchModuleContent(courseId)
    if (!started.ok) {
      setRegenerating(false)
      setRegenError(started.error ?? 'Could not start regeneration.')
      return
    }
    for (let i = 0; i < 90; i++) {
      const st = await pollHatchGenerationStatus(courseId)
      if (st.error) {
        setRegenerating(false)
        setRegenError(st.error)
        return
      }
      if (st.status === 'complete') {
        setRegenerating(false)
        void fetchHatchCourse(courseId)
        window.dispatchEvent(new CustomEvent('library-modules-changed'))
        return
      }
      await new Promise((r) => setTimeout(r, 2000))
    }
    setRegenerating(false)
    setRegenError('Regeneration is taking longer than expected. Open the course to check progress.')
  }, [courseId, fetchHatchCourse, regenerating])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-block rounded-md bg-[color:var(--bt)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--blue)]">
          Hatch course
        </span>
        {aud ? (
          <span className="inline-block rounded-md border border-[color:var(--line)] bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--t2)]">
            {aud}
          </span>
        ) : null}
      </div>
      <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
        Draft modules are saved on this Hatch course. Open the editor to add blocks, publish, or assign reps. The library
        <span className="text-[color:var(--t1)]"> Courses </span>
        tab shows this program with the audience badge above.
      </p>
      {hatchCourseLoading && !reviewCourse ? (
        <div className="flex items-center gap-2 text-[13px] text-[color:var(--t2)]">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading course outline…
        </div>
      ) : null}
      {reviewCourse ? (
        <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Outline</p>
          <p className="mt-1 text-[15px] font-semibold text-[color:var(--t1)]">{reviewCourse.title}</p>
          {reviewCourse.description ? (
            <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{reviewCourse.description}</p>
          ) : null}
          {sortedMods.length > 0 ? (
            <ol className="mt-3 list-decimal space-y-1 pl-4 text-[13px] text-[color:var(--t2)]">
              {sortedMods.map((m) => (
                <li key={m.id}>
                  <span className="text-[color:var(--t1)]">{m.title}</span>
                  {m.description ? <span className="block text-[11px] text-[color:var(--t3)]">{m.description}</span> : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-[12px] text-[color:var(--t3)]">No modules listed yet — open Hatch to confirm structure.</p>
          )}
        </div>
      ) : null}
      {regenError ? (
        <p className="text-[13px] text-[color:var(--r)]" role="alert">
          {regenError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {showRegenerate ? (
          <button
            type="button"
            disabled={regenerating}
            onClick={() => void handleRegenerateCourse()}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] ring-1 ring-[color:var(--line)] transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', regenerating && 'animate-spin')} aria-hidden />
            {regenerating ? 'Regenerating…' : 'Regenerate course'}
          </button>
        ) : null}
        <Link
          href="/library?tab=courses"
          className="inline-flex items-center justify-center rounded-full bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-90"
          onClick={() => void onNavigateAway?.()}
        >
          Open library — courses
        </Link>
        <Link
          href={editHref}
          title={LIBRARY_COURSE_EDITOR_OPEN_TITLE}
          aria-label={libraryCourseEditorOpenAriaLabel()}
          className="inline-flex items-center justify-center rounded-full bg-[color:var(--s3)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t1)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s4)]"
          onClick={() => void onNavigateAway?.()}
        >
          {LIBRARY_COURSE_EDITOR_LABEL}
        </Link>
        <Link
          href="/analytics"
          className="inline-flex items-center justify-center rounded-full bg-[color:var(--s3)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t1)] ring-1 ring-[color:var(--line)] hover:bg-[color:var(--s4)]"
        >
          Analytics
        </Link>
      </div>
    </div>
  )
}
