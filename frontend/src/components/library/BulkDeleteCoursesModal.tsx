'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import type { LibraryCourse } from '@/types/module'
import {
  friendlyHatchCourseDeleteError,
  isLibraryCourseDeletable,
  isValidHatchCourseId,
} from '@/components/library/libraryCourseSearch'
import { invalidateLibraryCoursesListCache } from '@/lib/library/hatchCoursesForLibrary'
import { LIBRARY_DELETE_TIMEOUT_MS } from '@/lib/library/libraryApiTimeouts'

type BulkDeleteCoursesModalProps = {
  courses: LibraryCourse[]
  onClose: () => void
  onConfirmed: (removedIds: string[]) => void
}

export function BulkDeleteCoursesModal({ courses, onClose, onConfirmed }: BulkDeleteCoursesModalProps) {
  const deletable = courses.filter(isLibraryCourseDeletable)
  const skipped = courses.length - deletable.length
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const confirm = async () => {
    if (deletable.length === 0) return
    setLoading(true)
    setError(null)
    const removed: string[] = []
    const failures: string[] = []

    try {
      const targets = deletable
        .map((c) => ({ course: c, id: c.id.trim() }))
        .filter(({ id }) => isValidHatchCourseId(id))

      for (const course of deletable) {
        const id = course.id.trim()
        if (!isValidHatchCourseId(id)) {
          failures.push(`${course.title || 'Course'}: invalid course id`)
        }
      }

      const results = await Promise.all(
        targets.map(async ({ course, id }) => {
          const res = await authFetch<{ message?: string }>(
            `/api/library/courses/${encodeURIComponent(id)}`,
            { method: 'DELETE', timeoutMs: LIBRARY_DELETE_TIMEOUT_MS },
          )
          return { course, id, res }
        }),
      )

      for (const { course, id, res } of results) {
        if (res.error) {
          failures.push(
            `${course.title || 'Course'}: ${friendlyHatchCourseDeleteError(res.error, res.status)}`,
          )
          continue
        }
        removed.push(id)
      }

      if (removed.length > 0) {
        invalidateLibraryCoursesListCache()
        onConfirmed(removed)
      }

      if (failures.length > 0) {
        const headline =
          removed.length > 0
            ? `Deleted ${removed.length} course${removed.length === 1 ? '' : 's'}, but ${failures.length} failed.`
            : failures.length === 1
              ? failures[0]!
              : `${failures.length} courses could not be deleted.`
        setError(failures.length === 1 && removed.length === 0 ? failures[0]! : headline)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-delete-title"
    >
      <div className="w-full max-w-md rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden />
          <div>
            <h2 id="bulk-delete-title" className="text-lg font-bold text-[color:var(--t1)]">
              Delete {deletable.length} course{deletable.length === 1 ? '' : 's'}?
            </h2>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              This permanently removes draft courses and their module scaffolding. Live
              courses are not deleted.
            </p>
            {skipped > 0 ? (
              <p className="mt-2 text-sn-xs text-[color:var(--t3)]">
                {skipped} live course{skipped === 1 ? '' : 's'} will be skipped.
              </p>
            ) : null}
            {error ? <p className="mt-3 text-sn-sm text-red-500">{error}</p> : null}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-[color:var(--line)] px-4 py-2 text-sn-sm font-medium"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sn-sm font-semibold text-white disabled:opacity-50"
            disabled={loading || deletable.length === 0}
            onClick={() => void confirm()}
          >
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}
