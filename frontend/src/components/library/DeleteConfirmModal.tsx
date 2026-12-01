'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { authFetch } from '@/lib/api/authFetch'
import { friendlyHatchCourseDeleteError, isValidHatchCourseId } from '@/components/library/libraryCourseSearch'
import { invalidateLibraryCoursesListCache } from '@/lib/library/hatchCoursesForLibrary'
import { LIBRARY_DELETE_TIMEOUT_MS } from '@/lib/library/libraryApiTimeouts'

type DeleteConfirmModalProps =
  | {
      target: 'course'
      courseId: string
      courseTitle?: string
      /** When published, Hatch API rejects deletion. */
      courseStatus?: string
      onClose: () => void
      onConfirmed: () => void
      /** Called when optimistic removal must be rolled back after API failure. */
      onFailed?: (message: string) => void
    }
  | {
      target: 'module'
      moduleId: string
      onClose: () => void
      onConfirmed: () => void
    }

export function DeleteConfirmModal(props: DeleteConfirmModalProps) {
  const { onClose, onConfirmed } = props
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isCourse = props.target === 'course'
  const isPublishedCourse = isCourse && props.courseStatus === 'published'
  const courseLabel =
    isCourse && props.courseTitle?.trim() ? props.courseTitle.trim() : 'this course'
  const dialogTitle = isCourse ? 'Delete this course?' : 'Delete this module?'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const del = async () => {
    if (isPublishedCourse) return
    setLoading(true)
    setError(null)
    try {
      if (isCourse) {
        const courseId = props.courseId.trim()
        if (!isValidHatchCourseId(courseId)) {
          setError('This course cannot be deleted from the library (invalid id). Refresh and try again.')
          return
        }

        const res = await authFetch<{ message?: string }>(
          `/api/library/courses/${encodeURIComponent(courseId)}`,
          { method: 'DELETE', timeoutMs: LIBRARY_DELETE_TIMEOUT_MS },
        )
        if (res.error) {
          const message = friendlyHatchCourseDeleteError(res.error, res.status)
          setError(message)
          props.onFailed?.(message)
          return
        }
        invalidateLibraryCoursesListCache()
        onConfirmed()
        return
      }
      const res = await fetch(`/api/modules/${props.moduleId}`, { method: 'DELETE' })
      if (res.ok) onConfirmed()
      else setError('Could not delete module. Try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-[360px] border p-6"
        style={{
          background: 'var(--s1)',
          borderColor: 'var(--line2)',
          borderRadius: 12,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="del-mod-title"
      >
        <div
          className="mx-auto flex size-10 items-center justify-center rounded-full"
          style={{ background: 'var(--rt)' }}
        >
          <AlertTriangle className="size-5" style={{ color: 'var(--r)' }} aria-hidden />
        </div>
        <h2 id="del-mod-title" className="mt-[14px] text-center font-semibold" style={{ fontSize: 15, color: 'var(--t1)' }}>
          {dialogTitle}
        </h2>
        <p className="mb-[18px] mt-1.5 text-center" style={{ fontSize: 12, color: 'var(--t3)', lineHeight: 1.6 }}>
          {isPublishedCourse ? (
            <>
              <span className="font-medium text-[color:var(--t1)]">{courseLabel}</span> is live. Archive it or move
              it to draft before deleting.
            </>
          ) : isCourse ? (
            <>
              Permanently remove <span className="font-medium text-[color:var(--t1)]">{courseLabel}</span> and its
              modules. This cannot be undone.
            </>
          ) : (
            'This will permanently remove the module and unassign it from all reps. This cannot be undone.'
          )}
        </p>
        {error ? (
          <p className="mb-3 text-center text-sn-xs font-medium" style={{ color: 'var(--r)' }}>
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 border bg-transparent font-medium"
            style={{
              borderRadius: 7,
              borderColor: 'var(--line2)',
              color: 'var(--t2)',
              padding: '8px 0',
              fontSize: 12,
            }}
            onClick={onClose}
          >
            {isPublishedCourse ? 'Close' : 'Keep'}
          </button>
          {!isPublishedCourse ? (
            <button
              type="button"
              disabled={loading}
              className="flex-1 border-0 font-semibold disabled:opacity-50"
              style={{
                borderRadius: 7,
                background: 'var(--r)',
                color: 'var(--t1)',
                padding: '8px 0',
                fontSize: 12,
              }}
              onClick={() => void del()}
            >
              {loading ? <Loader2 className="mx-auto size-4 animate-spin" aria-hidden /> : 'Yes, delete'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
