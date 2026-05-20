'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import type { LibraryCourse } from '@/types/module'
import { isLibraryCourseDeletable } from '@/components/library/libraryCourseSearch'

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
    try {
      for (const c of deletable) {
        const res = await authFetch<{ message?: string }>(
          `/api/library/courses/${encodeURIComponent(c.id)}`,
          { method: 'DELETE' },
        )
        if (res.error) {
          setError(res.error)
          break
        }
        removed.push(c.id)
      }
      if (removed.length > 0) onConfirmed(removed)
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
            <p className="mt-2 text-[13px] leading-relaxed text-[color:var(--t2)]">
              This permanently removes draft courses and their module scaffolding. Published
              courses are not deleted.
            </p>
            {skipped > 0 ? (
              <p className="mt-2 text-[12px] text-[color:var(--t3)]">
                {skipped} published course{skipped === 1 ? '' : 's'} will be skipped.
              </p>
            ) : null}
            {error ? <p className="mt-3 text-[13px] text-red-500">{error}</p> : null}
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            className="rounded-lg border border-[color:var(--line)] px-4 py-2 text-[13px] font-medium"
            disabled={loading}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50"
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
