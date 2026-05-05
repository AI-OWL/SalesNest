'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Upload, X } from 'lucide-react'
import type { TrainingModule } from '@/types/module'

type ImportModalProps = {
  onClose: () => void
  onImported: (modules: TrainingModule[]) => void
}

export function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [file, setFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const runImport = async () => {
    if (!file) return
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/modules/import', { method: 'POST', body: fd })
      if (res.ok) {
        const body = (await res.json()) as { modules: TrainingModule[] }
        onImported(body.modules ?? [])
        onClose()
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.55)' }} onClick={onClose}>
      <div
        className="w-full max-w-[440px] overflow-hidden border"
        style={{
          background: 'var(--s1)',
          borderColor: 'var(--line2)',
          borderRadius: 12,
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <header className="flex items-start justify-between border-b px-[18px] py-4" style={{ borderColor: 'var(--line)' }}>
          <div>
            <h2 className="font-semibold tracking-tight" style={{ fontSize: 14, color: 'var(--t1)' }}>
              Import modules
            </h2>
            <p className="mt-1" style={{ fontSize: 11, color: 'var(--t3)' }}>
              Upload a CSV or JSON export from another workspace.
            </p>
          </div>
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
        <div className="p-[18px]">
          <input ref={inputRef} type="file" accept=".json,.csv,application/json,text/csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <button
            type="button"
            className="w-full border border-dashed py-8 text-center transition-colors"
            style={{
              borderRadius: 8,
              background: 'var(--s2)',
              borderColor: 'var(--line2)',
            }}
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const f = e.dataTransfer.files[0]
              if (f) setFile(f)
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--blue)'
              e.currentTarget.style.background = 'var(--bt)'
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--line2)'
              e.currentTarget.style.background = 'var(--s2)'
            }}
          >
            <Upload className="mx-auto size-6" style={{ color: 'var(--t3)' }} aria-hidden />
            <p className="mt-2" style={{ fontSize: 12, color: 'var(--t2)' }}>
              Drop your file here or click to browse
            </p>
            <p className="mt-1" style={{ fontSize: 11, color: 'var(--t3)' }}>
              Supports .csv and .json
            </p>
          </button>
          {file ? (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5" style={{ borderColor: 'var(--line)', background: 'var(--s2)' }}>
              <span className="min-w-0 truncate text-xs" style={{ color: 'var(--t1)' }}>
                {file.name}
              </span>
              <button type="button" aria-label="Remove file" onClick={() => setFile(null)}>
                <X className="size-4" style={{ color: 'var(--t3)' }} />
              </button>
            </div>
          ) : null}
        </div>
        <footer className="flex gap-2 border-t px-[18px] py-3" style={{ borderColor: 'var(--line)' }}>
          <button
            type="button"
            className="flex-1 border bg-transparent font-medium"
            style={{ fontSize: 12, padding: '8px 0', borderRadius: 7, borderColor: 'var(--line2)', color: 'var(--t2)' }}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!file || loading}
            className="flex-1 border-0 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            style={{ fontSize: 12, padding: '8px 0', borderRadius: 7, background: 'var(--blue)', color: 'var(--color-primary-text)' }}
            onClick={() => void runImport()}
          >
            {loading ? <Loader2 className="mx-auto size-4 animate-spin" aria-hidden /> : 'Import'}
          </button>
        </footer>
      </div>
    </div>
  )
}
