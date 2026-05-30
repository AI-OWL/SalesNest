'use client'

import { BookOpen, CheckCircle2, Lightbulb, X } from 'lucide-react'
import { DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { getCrmConnectGuide, type CrmConnectGuide } from '@/features/crm/crmConnectGuides'
import { CrmModalShell } from '@/features/crm/components/CrmModalShell'

function renderStepText(step: string) {
  const parts = step.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-[color:var(--t1)]">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return part
  })
}

type CRMConnectGuideModalProps = {
  isOpen: boolean
  integrationId: string | null
  onClose: () => void
  onConnect?: () => void
}

export function CRMConnectGuideModal({
  isOpen,
  integrationId,
  onClose,
  onConnect,
}: CRMConnectGuideModalProps) {
  const guide: CrmConnectGuide | null = integrationId ? getCrmConnectGuide(integrationId) : null

  if (!guide) return null

  return (
    <CrmModalShell
      isOpen={isOpen}
      onClose={onClose}
      panelClassName="max-w-lg"
      ariaLabelledby="crm-connect-guide-title"
      ariaDescribedby="crm-connect-guide-summary"
    >
      <div className="flex max-h-[min(85vh,720px)] flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">
              Connection guide
            </p>
            <h2 id="crm-connect-guide-title" className="mt-1 text-lg font-semibold tracking-tight text-[color:var(--t1)]">
              {guide.title}
            </h2>
            <p id="crm-connect-guide-summary" className={cn('mt-2 text-[13px] leading-relaxed', DNA_CARD_MUTED)}>
              {guide.summary}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
            aria-label="Close guide"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="sn-scrollbar-none flex-1 overflow-y-auto px-6 py-5">
          <section className="mb-6">
            <h3 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-[color:var(--t1)]">
              <BookOpen className="size-4 text-[color:var(--blue)]" aria-hidden />
              How to connect
            </h3>
            <ol className="space-y-3">
              {guide.steps.map((step, index) => (
                <li key={step} className="flex gap-3 text-[13px] leading-relaxed">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[11px] font-bold tabular-nums text-[color:var(--t1)]">
                    {index + 1}
                  </span>
                  <span className={cn('pt-0.5', DNA_CARD_MUTED)}>{renderStepText(step)}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
            <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">
              What gets synced
            </h3>
            <ul className="space-y-1.5">
              {guide.whatSyncs.map((line) => (
                <li key={line} className={cn('flex items-start gap-2 text-[13px] leading-snug', DNA_CARD_MUTED)}>
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[color:var(--g)]" aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
          </section>

          {guide.tips && guide.tips.length > 0 ? (
            <section className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_20%,var(--line2))] bg-[color:var(--bt)]/40 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wider text-[color:var(--blue)]">
                <Lightbulb className="size-3.5" aria-hidden />
                Tips
              </h3>
              <ul className="space-y-2">
                {guide.tips.map((tip) => (
                  <li key={tip} className={cn('text-[13px] leading-snug', DNA_CARD_MUTED)}>
                    {tip}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--line2)] px-6 py-4">
          <Button type="button" variant="outline" size="sm" className="rounded-lg shadow-none" onClick={onClose}>
            Close
          </Button>
          {!guide.comingSoon && onConnect ? (
            <Button
              type="button"
              size="sm"
              className="rounded-lg border-0 bg-[color:var(--blue)] text-white shadow-none hover:opacity-95"
              onClick={() => {
                onClose()
                onConnect()
              }}
            >
              Connect now
            </Button>
          ) : null}
        </div>
      </div>
    </CrmModalShell>
  )
}
