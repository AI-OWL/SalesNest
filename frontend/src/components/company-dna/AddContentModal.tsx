'use client'

import { useCallback, useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { analyzeDnaFile, addDnaUrl } from '@/lib/api/companyDna'
import type { CompanyDnaWire } from '@/types/companyDna'
import { FileText, Link2, Plug, Upload } from 'lucide-react'

type AddContentTab = 'url' | 'file' | 'crm'

type Props = {
  open: boolean
  onClose: () => void
  onUpdated: (dna: CompanyDnaWire) => void
  initialTab?: AddContentTab
}

export function AddContentModal({ open, onClose, onUpdated, initialTab = 'url' }: Props) {
  const rid = useId()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [tab, setTab] = useState<AddContentTab>(initialTab)
  const [busy, setBusy] = useState(false)
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [steps, setSteps] = useState<string[]>([])

  useEffect(() => setMounted(true), [])
  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setError(null)
      setSteps([])
    }
  }, [initialTab, open])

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

  const onUrlSubmit = useCallback(async () => {
    const trimmed = url.trim()
    if (!/^https?:\/\/.+\..+/.test(trimmed)) {
      setError('Enter a full website URL, starting with https://')
      return
    }
    setBusy(true)
    setError(null)
    setSteps(['Reading website…', 'Extracting positioning and buyer context…', 'Updating your DNA profile…'])
    try {
      const r = await addDnaUrl(trimmed)
      if (r.data) onUpdated(r.data)
      if (r.error) setError(r.error)
      else onClose()
    } finally {
      setBusy(false)
      setSteps([])
    }
  }, [onClose, onUpdated, url])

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
        className="flex max-h-[90vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] shadow-2xl"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[color:var(--line)] px-5 py-4">
          <h2 id={`${rid}-t`} className="text-[16px] font-semibold text-[color:var(--t1)]">
            Add a knowledge source
          </h2>
          <p className="mt-1 text-[12px] text-[color:var(--t2)]">
            Company DNA learns from your website, documents, and CRM so modules stay specific to this team.
          </p>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-3 gap-2">
            {(['url', 'file', 'crm'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition-colors ${
                  tab === k
                    ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                    : 'border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t3)] hover:text-[color:var(--t1)]'
                }`}
              >
                {k === 'url' ? <Link2 className="size-3.5" aria-hidden /> : null}
                {k === 'file' ? <FileText className="size-3.5" aria-hidden /> : null}
                {k === 'crm' ? <Plug className="size-3.5" aria-hidden /> : null}
                {k === 'url' ? 'Website' : k === 'file' ? 'Documents' : 'CRM'}
              </button>
            ))}
          </div>

          {tab === 'url' ? (
            <div className="mt-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
              <label htmlFor={`${rid}-url`} className="text-[12px] font-semibold text-[color:var(--t1)]">
                Company website or product page
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  id={`${rid}-url`}
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  inputMode="url"
                  className="min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[13px] text-[color:var(--t1)] outline-none focus:border-[color:var(--bb)]"
                  placeholder="https://company.com"
                  disabled={busy}
                />
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[12px] font-semibold text-white disabled:opacity-50"
                  onClick={() => void onUrlSubmit()}
                >
                  {busy ? 'Reading…' : 'Read website'}
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[color:var(--t3)]">
                Best for product narrative, positioning, ICP language, and public proof points.
              </p>
              {error ? <p className="mt-3 text-[11px] font-medium text-[color:var(--r)]">{error}</p> : null}
              {steps.length ? (
                <ul className="mt-3 space-y-1 text-[11px] text-[color:var(--blue)]">
                  {steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {tab === 'file' ? (
            <label className="mt-4 flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:var(--s2)] px-5 py-10 text-center transition-colors hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]">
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
              <span className="mb-2 flex size-9 items-center justify-center rounded-lg bg-[color:var(--s3)]">
                <Upload className="size-4 text-[color:var(--blue)]" />
              </span>
              <span className="text-[13px] font-semibold text-[color:var(--t1)]">Drop PDF or Word files here</span>
              <span className="mt-1 text-[11px] text-[color:var(--t3)]">Pitch decks, playbooks, objection docs, call notes</span>
              {steps.length ? (
                <ul className="mt-4 w-full space-y-1 text-left text-[11px] text-[color:var(--blue)]">
                  {steps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              ) : null}
            </label>
          ) : null}

          {tab === 'crm' ? (
            <div className="mt-4 rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">Connect your CRM</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
                Bring in real pipeline context, deal stages, contacts, and call data so the report card can produce better hire modules.
              </p>
            </div>
          ) : null}
        </div>
        <div className="flex items-center justify-between border-t border-[color:var(--line)] px-5 py-3">
          <button type="button" className="text-[12px] text-[color:var(--t3)] hover:text-[color:var(--t2)]" onClick={onClose}>
            Cancel
          </button>
          {tab === 'crm' ? (
            <button
              type="button"
              className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white"
              onClick={() => router.push('/settings/integrations')}
            >
              Connect CRM
            </button>
          ) : (
            <span className="text-[11px] text-[color:var(--t3)]">
              {busy ? 'Processing…' : tab === 'file' ? 'Choose a file above' : 'Website data updates your DNA automatically'}
            </span>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
