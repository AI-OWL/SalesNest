'use client'

import { useState } from 'react'
import { ChevronDown, FileText, Link2 } from 'lucide-react'
import { cn } from '@/lib/utils'

export type CompanyDnaPlaybookPanelProps = {
  playbook: string | null | undefined
  salesMethodology?: string | null
  onAddUrl: () => void
  onAddFile: () => void
}

const PREVIEW_CHARS = 2200

export function CompanyDnaPlaybookPanel({
  playbook,
  salesMethodology,
  onAddUrl,
  onAddFile,
}: CompanyDnaPlaybookPanelProps) {
  const [expanded, setExpanded] = useState(false)
  const trimmedPlaybook = (playbook ?? '').trim()
  const trimmedMethod = (salesMethodology ?? '').trim()

  if (!trimmedPlaybook && !trimmedMethod) return null

  const long = trimmedPlaybook.length > PREVIEW_CHARS
  const shownPlaybook =
    expanded || !long ? trimmedPlaybook : `${trimmedPlaybook.slice(0, PREVIEW_CHARS).trimEnd()}…`

  return (
    <section
      className="mb-6 rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_12px_40px_-24px_rgba(0,0,0,0.55)] sm:mb-7"
      aria-labelledby="company-dna-playbook-heading"
    >
      <div className="border-b border-[color:var(--line)] px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="company-dna-playbook-heading"
              className="text-[17px] font-semibold tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg"
            >
              Company playbook
            </h2>
            <p className="mt-1 max-w-[62ch] text-[12px] leading-relaxed text-[color:var(--t2)]">
              This is what you told us during onboarding — organized for reps and AI modules. Scores below still reward
              files and live URLs for evidence; add those when you want drills to feel even closer to the field.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={onAddUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
            >
              <Link2 className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              Add website
            </button>
            <button
              type="button"
              onClick={onAddFile}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)]"
            >
              <FileText className="size-3.5 text-[color:var(--blue)]" aria-hidden />
              Add document
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 py-4 sm:px-6 sm:py-5">
        {trimmedMethod ? (
          <div className="mb-5 rounded-xl border border-[color:color-mix(in_oklab,var(--line)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_3%,transparent)] px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Voice & culture</p>
            <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-[color:var(--t1)]">{trimmedMethod}</p>
          </div>
        ) : null}

        {trimmedPlaybook ? (
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Structured answers</p>
            <div
              className={cn(
                'mt-2 max-h-[min(28rem,55vh)] overflow-y-auto rounded-xl border border-[color:color-mix(in_oklab,var(--line)_40%,transparent)]',
                'bg-[color:color-mix(in_oklab,var(--t1)_2.5%,var(--s1))] px-4 py-3 sm:px-5 sm:py-4',
              )}
            >
              <pre className="whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-[color:var(--t1)] [word-break:break-word]">
                {shownPlaybook}
              </pre>
            </div>
            {long ? (
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
              >
                <ChevronDown className={cn('size-4 transition', expanded && 'rotate-180')} aria-hidden />
                {expanded ? 'Show less' : 'Show full playbook'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  )
}
