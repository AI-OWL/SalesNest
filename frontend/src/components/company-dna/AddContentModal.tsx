'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { analyzeDnaFile, addDnaText } from '@/lib/api/companyDna'
import type { CompanyDnaWire } from '@/types/companyDna'
import { Upload } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
  onUpdated: (dna: CompanyDnaWire) => void
}

export function AddContentModal({ open, onClose, onUpdated }: Props) {
  const rid = useId()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [tab, setTab] = useState<'file' | 'paste' | 'crm'>('file')
  const [busy, setBusy] = useState(false)
  const [paste, setPaste] = useState('')
  const [label, setLabel] = useState('')
  const [steps, setSteps] = useState<string[]>([])

  useEffect(() => setMounted(true), [])

  const onFile = useCallback(
    async (f: File) => {
      setBusy(true)
      setSteps(['Extracting content…', 'Finding objections and positioning…', 'Updating your DNA profile…'])
      try {
        const r = await analyzeDnaFile(f)
        if (r.data?.company_dna) onUpdated(r.data.company_dna)
        onClose()
      } finally {
        setBusy(false)
        setSteps([])
      }
    },
    [onClose, onUpdated],
  )

  const onPasteSubmit = useCallback(async () => {
    if (paste.trim().length < 8) return
    setBusy(true)
    try {
      const r = await addDnaText(paste.trim(), label.trim() || undefined)
      if (r.data) onUpdated(r.data)
      onClose()
    } finally {
      setBusy(false)
    }
  }, [label, onClose, onUpdated, paste])

  if (!mounted || !open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${rid}-t`}
        className="flex max-h-[90vh] w-full max-w-[520px] flex-col overflow-hidden rounded-xl border border-[rgba(255,255,255,0.11)] bg-[#1C1C1F] shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[rgba(255,255,255,0.06)] px-5 py-4">
          <h2 id={`${rid}-t`} className="text-[16px] font-semibold text-[color:var(--t1)]">
            Add content to your company DNA
          </h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            Upload files or paste content — AI extracts and merges it into your profile automatically.
          </p>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="flex gap-2">
            {(['file', 'paste', 'crm'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium ${
                  tab === k ? 'bg-[rgba(79,142,247,0.12)] text-[#4F8EF7]' : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]'
                }`}
              >
                {k === 'file' ? 'Upload' : k === 'paste' ? 'Paste' : 'CRM'}
              </button>
            ))}
          </div>

          {tab === 'file' ? (
            <label className="mt-4 flex cursor-pointer flex-col items-center rounded-[10px] border border-dashed border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-5 py-10 text-center">
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void onFile(f)
                }}
              />
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-[#303036]">
                <Upload className="size-4 text-[color:var(--t2)]" />
              </span>
              <span className="text-[13px] font-medium text-[color:var(--t1)]">Drop PDF or Word or click</span>
              <span className="mt-1 text-[11px] text-[#505058]">.pdf · .docx (server extract)</span>
              {steps.length ? (
                <ul className="mt-4 w-full space-y-1 text-left text-[11px] text-[#4F8EF7]">
                  {steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : null}
            </label>
          ) : null}

          {tab === 'paste' ? (
            <div className="mt-4 space-y-2">
              <textarea
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                rows={6}
                className="w-full resize-y rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[13px] text-[color:var(--t1)] outline-none focus:border-[rgba(79,142,247,0.35)]"
                placeholder="Paste call transcript, playbook, or notes…"
              />
              <input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-lg border border-[rgba(255,255,255,0.11)] bg-[#2A2A2F] px-3 py-2 text-[12px] text-[color:var(--t1)]"
                placeholder="Label (optional), e.g. Win call — enterprise"
              />
            </div>
          ) : null}

          {tab === 'crm' ? (
            <p className="mt-4 text-[12px] text-[color:var(--t2)]">
              Connect HubSpot or Salesforce from Integrations to sync call recordings into DNA.
            </p>
          ) : null}
        </div>
        <div className="flex items-center justify-between border-t border-[rgba(255,255,255,0.06)] px-5 py-3">
          <button type="button" className="text-[12px] text-[#505058] hover:text-[color:var(--t2)]" onClick={onClose}>
            Cancel
          </button>
          {tab === 'paste' ? (
            <button
              type="button"
              disabled={busy || paste.trim().length < 8}
              className="rounded-md bg-[#4F8EF7] px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-40"
              onClick={() => void onPasteSubmit()}
            >
              Process content →
            </button>
          ) : tab === 'crm' ? (
            <button
              type="button"
              className="rounded-md bg-[#4F8EF7] px-3 py-2 text-[12px] font-semibold text-white"
              onClick={() => router.push('/settings/integrations')}
            >
              Open integrations
            </button>
          ) : (
            <span className="text-[11px] text-[#505058]">{busy ? 'Processing…' : 'Choose a file above'}</span>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
