'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authFetch } from '@/lib/api/authFetch'

export function CourseEngineWizard({ onClose }: { onClose?: () => void }) {
  const router = useRouter()
  const [query, setQuery] = useState('2026 Honda Accord')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function generate() {
    setBusy(true)
    setError(null)
    const res = await authFetch<{ course_id: string }>('/api/courses/generate', {
      method: 'POST',
      timeoutMs: 120_000,
      body: JSON.stringify({
        vehicleQuery: query.trim(),
        pastedText: notes.trim() || undefined,
        courseTitle: `${query.trim()} sales training`,
      }),
    })
    setBusy(false)
    if (res.error || !res.data?.course_id) {
      setError(res.error || 'Could not generate the course')
      return
    }
    router.push(`/library/courses/${res.data.course_id}`)
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div>
        <h1 className="text-sn-xl font-bold tracking-[-0.03em] text-[color:var(--t1)]">Generate a vehicle course</h1>
        <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
          One engine builds modules, multi-lesson tabs, policy guardrails, and practice for any year, make, or model.
        </p>
      </div>
      <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
        Vehicle
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="mt-1 h-10 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sn-sm text-[color:var(--t1)]"
          placeholder="2026 Honda Accord"
        />
      </label>
      <label className="block text-sn-xs font-semibold text-[color:var(--t2)]">
        Internal notes or pasted policy (optional)
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className="mt-1 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm text-[color:var(--t1)]"
        />
      </label>
      {error ? <p className="text-sn-sm text-[color:var(--r)]">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || query.trim().length < 2}
          onClick={() => void generate()}
          className="h-10 rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          {busy ? 'Generating…' : 'Generate course'}
        </button>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg px-3 text-sn-sm font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
          >
            Cancel
          </button>
        ) : null}
      </div>
    </div>
  )
}
