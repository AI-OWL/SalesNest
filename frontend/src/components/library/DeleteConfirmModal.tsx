'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'

type DeleteConfirmModalProps = {
  moduleId: string
  onClose: () => void
  onConfirmed: () => void
}

export function DeleteConfirmModal({ moduleId, onClose, onConfirmed }: DeleteConfirmModalProps) {
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const del = async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/modules/${moduleId}`, { method: 'DELETE' })
      if (res.ok) onConfirmed()
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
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
          Delete this course?
        </h2>
        <p className="mb-[18px] mt-1.5 text-center" style={{ fontSize: 12, color: 'var(--t3)', lineHeight: 1.6 }}>
          This will permanently remove the course and unassign it from all reps. This cannot be undone.
        </p>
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
            Keep course
          </button>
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
        </div>
      </div>
    </div>
  )
}
