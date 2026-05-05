'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { AssignedRep, TrainingModule } from '@/types/module'

type AssignModalProps = {
  module: TrainingModule
  onClose: () => void
  onAssigned: (updated: TrainingModule) => void
}

export function AssignModal({ module, onClose, onAssigned }: AssignModalProps) {
  const [selectedRepIds, setSelectedRepIds] = useState<string[]>(() => module.assigned_reps.map((r) => r.id))
  const [searchRep, setSearchRep] = useState('')
  const [loading, setLoading] = useState(false)
  const [allReps, setAllReps] = useState<AssignedRep[]>([])
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const res = await fetch('/api/reps')
      if (!res.ok || cancelled) return
      const data = (await res.json()) as AssignedRep[]
      if (!cancelled) setAllReps(data)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => {
      panelRef.current?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus()
    }, 0)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
    }
  }, [onClose])

  const toggle = (id: string) => {
    setSelectedRepIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const filtered = allReps.filter((r) => r.name.toLowerCase().includes(searchRep.trim().toLowerCase()))

  const assignLabel =
    selectedRepIds.length === 0
      ? 'Select reps'
      : selectedRepIds.length === 1
        ? 'Assign to 1 rep'
        : `Assign to ${selectedRepIds.length} reps`

  const submit = useCallback(async () => {
    if (selectedRepIds.length === 0) return
    setLoading(true)
    try {
      const res = await fetch(`/api/modules/${module.id}/assign`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rep_ids: selectedRepIds }),
      })
      if (res.ok) {
        const updated = (await res.json()) as TrainingModule
        onAssigned(updated)
      }
    } finally {
      setLoading(false)
    }
  }, [module.id, onAssigned, selectedRepIds])

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.55)' }}
      onClick={onClose}
      role="presentation"
    >
      <div
        ref={panelRef}
        className="w-full max-w-[400px] overflow-hidden border"
        style={{
          background: 'var(--s1)',
          borderColor: 'var(--line2)',
          borderRadius: 12,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-modal-title"
      >
        <header className="flex items-start justify-between border-b px-[18px] py-4" style={{ borderColor: 'var(--line)' }}>
          <h2 id="assign-modal-title" className="pr-6 font-semibold tracking-tight" style={{ fontSize: 14, color: 'var(--t1)' }}>
            Assign &ldquo;{module.title}&rdquo;
          </h2>
          <button
            type="button"
            className="inline-flex size-[22px] items-center justify-center border transition-colors"
            style={{ borderRadius: 5, borderColor: 'var(--line)', color: 'var(--t2)' }}
            aria-label="Close"
            onClick={onClose}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--s2)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
            }}
          >
            ×
          </button>
        </header>
        <div className="px-[18px] py-[14px]">
          <p className="mb-3" style={{ fontSize: 11, color: 'var(--t3)' }}>
            Select reps — they&apos;ll be notified.
          </p>
          <div
            className="mb-[10px] flex h-[34px] w-full items-center gap-2 rounded-[8px] border px-3"
            style={{ background: 'var(--s2)', borderColor: 'var(--line)' }}
          >
            <input
              value={searchRep}
              onChange={(e) => setSearchRep(e.target.value)}
              placeholder="Search reps…"
              className="min-w-0 flex-1 border-0 bg-transparent outline-none"
              style={{ fontSize: 12, color: 'var(--t1)' }}
            />
          </div>
          <ul className="max-h-[240px] space-y-1 overflow-y-auto" role="list">
            {filtered.map((r) => {
              const sel = selectedRepIds.includes(r.id)
              return (
                <li key={r.id} role="listitem">
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-[10px] rounded-[7px] px-[10px] py-2 text-left transition-colors"
                    style={{ background: sel ? 'var(--bt)' : 'transparent' }}
                    aria-pressed={sel}
                    onClick={() => toggle(r.id)}
                    onMouseEnter={(e) => {
                      if (!sel) e.currentTarget.style.background = 'var(--s2)'
                    }}
                    onMouseLeave={(e) => {
                      if (!sel) e.currentTarget.style.background = 'transparent'
                    }}
                  >
                    <span
                      className="flex size-[26px] shrink-0 items-center justify-center rounded-full font-bold"
                      style={{ background: 'var(--s3)', color: 'var(--t2)', fontSize: 10 }}
                    >
                      {r.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium" style={{ fontSize: 12, color: 'var(--t1)' }}>
                        {r.name}
                      </span>
                      <span className="block" style={{ fontSize: 10, color: 'var(--t3)' }}>
                        {r.completion_pct}% complete
                      </span>
                    </span>
                    <span
                      className="flex size-4 shrink-0 items-center justify-center rounded border"
                      style={{
                        borderWidth: 1.5,
                        borderColor: sel ? 'var(--blue)' : 'var(--line2)',
                        background: sel ? 'var(--blue)' : 'transparent',
                      }}
                      aria-hidden
                    >
                      {sel ? (
                        <svg width="10" height="8" viewBox="0 0 10 8" fill="none" aria-hidden>
                          <path d="M1 4l2.5 2.5L9 1" stroke="var(--t1)" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      ) : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
        <footer className="flex gap-2 border-t px-[18px] py-3" style={{ borderColor: 'var(--line)' }}>
          <button
            type="button"
            className="flex-1 border bg-transparent font-medium transition-colors"
            style={{
              fontSize: 12,
              padding: '8px 0',
              borderRadius: 7,
              borderColor: 'var(--line2)',
              color: 'var(--t2)',
            }}
            onClick={onClose}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'var(--s2)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent'
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedRepIds.length === 0 || loading}
            className="flex-1 border-0 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            style={{
              fontSize: 12,
              padding: '8px 0',
              borderRadius: 7,
              background: 'var(--blue)',
              color: 'var(--color-primary-text)',
            }}
            onClick={() => void submit()}
          >
            {loading ? <Loader2 className="mx-auto size-4 animate-spin" aria-hidden /> : assignLabel}
          </button>
        </footer>
      </div>
    </div>
  )
}
