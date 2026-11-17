'use client'

/**
 * Optional context on Audience: paste notes or upload a doc for this course.
 * Asks whether to also save into Company Information. Documents are RAG-ingested
 * so plan/generate can retrieve grounded chunks.
 */

import { useRef, useState } from 'react'
import { FileUp, Loader2, Plus, X } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { addDnaText, analyzeDnaFile, postLibraryHatchWizardExtractDocument } from '@/lib/api/companyDna'
import { getOnboardingRagSessionId } from '@/features/onboarding/rag/onboardingRagSession'
import { ingestOnboardingDocuments } from '@/features/onboarding/rag/onboardingRagApi'

export type AudienceContextAttachment = {
  id: string
  kind: 'text' | 'file'
  label: string
  excerpt: string
  savedToCompanyInfo: boolean
}

type Pending =
  | { kind: 'text'; text: string }
  | { kind: 'file'; file: File; excerpt: string }

export function AudienceExtraContext({
  attachments,
  onChange,
  className,
}: {
  attachments: AudienceContextAttachment[]
  onChange: (next: AudienceContextAttachment[]) => void
  className?: string
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)

  const askCi = (p: Pending) => {
    setPending(p)
  }

  const commit = async (saveToCi: boolean) => {
    if (!pending) return
    setBusy(true)
    setError(null)
    try {
      const id = `ctx-${Date.now()}`
      let excerpt = ''
      let label = ''
      let kind: 'text' | 'file' = 'text'

      if (pending.kind === 'text') {
        excerpt = pending.text.trim()
        label = 'Pasted notes'
        kind = 'text'
        if (saveToCi) {
          const r = await addDnaText(excerpt, 'Course create — audience context')
          if (r.error) throw new Error(r.error)
        }
        // Notes also go into RAG session as text for retrieval during plan/generate
        const sessionId = getOnboardingRagSessionId()
        void ingestOnboardingDocuments({ sessionId, notes: excerpt, files: [] })
      } else {
        excerpt = pending.excerpt
        label = pending.file.name
        kind = 'file'
        if (saveToCi) {
          const r = await analyzeDnaFile(pending.file)
          if (r.error) throw new Error(r.error)
        }
        const sessionId = getOnboardingRagSessionId()
        void ingestOnboardingDocuments({ sessionId, files: [pending.file] })
      }

      onChange([
        ...attachments,
        { id, kind, label, excerpt, savedToCompanyInfo: saveToCi },
      ])
      setPending(null)
      setPasteOpen(false)
      setPasteText('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add context')
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const r = await postLibraryHatchWizardExtractDocument(file)
      if (r.error || !r.data?.excerpt?.trim()) {
        throw new Error(r.error ?? 'Could not read that file')
      }
      askCi({ kind: 'file', file, excerpt: r.data.excerpt.trim() })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div>
        <p className="text-sn-sm font-medium text-[color:var(--t1)]">Extra context (optional)</p>
        <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t3)]">
          Add notes or a document for this course only. We will ask if you also want it in Company
          Information. Documents are indexed for grounded generation.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => setPasteOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-2 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)] disabled:opacity-40"
        >
          <Plus className="size-3.5" aria-hidden />
          Paste notes
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[color:var(--line2)] px-3 py-2 text-sn-xs font-medium text-[color:var(--t2)] transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)] disabled:opacity-40"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
          ) : (
            <FileUp className="size-3.5" aria-hidden />
          )}
          Upload document
        </button>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.txt,.md,.csv,.ppt,.pptx"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>

      {attachments.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {attachments.map((a) => (
            <li
              key={a.id}
              className="flex items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-3 py-2"
            >
              <span className="min-w-0 flex-1 truncate text-sn-xs text-[color:var(--t1)]">
                {a.label}
                {a.savedToCompanyInfo ? (
                  <span className="ml-1.5 text-[color:var(--t3)]">· in Company Information</span>
                ) : (
                  <span className="ml-1.5 text-[color:var(--t3)]">· this course only</span>
                )}
              </span>
              <button
                type="button"
                aria-label={`Remove ${a.label}`}
                onClick={() => onChange(attachments.filter((x) => x.id !== a.id))}
                className="rounded-md p-1 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <p className="text-sn-xs text-[color:var(--r)]" role="alert">
          {error}
        </p>
      ) : null}

      {/* Paste modal */}
      <Dialog open={pasteOpen && !pending} onOpenChange={(o) => !busy && setPasteOpen(o)}>
        <DialogContent className="max-w-md gap-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 text-[color:var(--t1)]">
          <div>
            <p className="text-sn-base font-semibold">Paste course context</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Policies, talk tracks, or notes that should shape this course.
            </p>
          </div>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value.slice(0, 8000))}
            rows={6}
            className="w-full resize-none rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sn-sm text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
            placeholder="Paste text here…"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPasteOpen(false)}
              className="rounded-lg border border-[color:var(--line2)] px-3 py-2 text-sn-sm text-[color:var(--t2)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!pasteText.trim()}
              onClick={() => askCi({ kind: 'text', text: pasteText })}
              className="rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white disabled:opacity-40"
            >
              Continue
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Company Information opt-in */}
      <Dialog open={Boolean(pending)} onOpenChange={(o) => !busy && !o && setPending(null)}>
        <DialogContent className="max-w-md gap-4 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5 text-[color:var(--t1)]">
          <div>
            <p className="text-sn-base font-semibold">Add to Company Information?</p>
            <p className="mt-1.5 text-sn-sm leading-relaxed text-[color:var(--t2)]">
              This context will always shape <span className="font-medium text-[color:var(--t1)]">this course</span>.
              Save it to Company Information too if it should train every future course and practice.
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void commit(false)}
              className="rounded-lg border border-[color:var(--line2)] px-3 py-2 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] disabled:opacity-40"
            >
              This course only
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void commit(true)}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-40"
            >
              {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
              Also save to Company Information
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/** Merge attachments into pasted_text / notes for plan + generate. */
export function mergeAudienceContextIntoNotes(
  existingNotes: string,
  attachments: AudienceContextAttachment[],
): string {
  if (!attachments.length) return existingNotes
  const blocks = attachments.map((a) => {
    const tag = a.kind === 'file' ? `From ${a.label}` : a.label
    return `--- ${tag} ---\n${a.excerpt.trim()}`
  })
  const joined = blocks.join('\n\n')
  return existingNotes.trim() ? `${existingNotes.trim()}\n\n${joined}` : joined
}
