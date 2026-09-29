'use client'

import type { CompanyDnaWire } from '@/types/companyDna'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DNA_LABEL_UPPER, DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'

function clip(s: string | null | undefined, max: number): string {
  const t = (s ?? '').trim()
  if (!t) return '—'
  return t.length > max ? `${t.slice(0, max)}…` : t
}

export type DnaProfileReviewModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  dna: CompanyDnaWire | null
  onAddSources: () => void
}

/**
 * Phase 2 “review what we pulled”: read-only snapshot + clear next steps (full edit flows stay on DNA page).
 */
export function DnaProfileReviewModal({ open, onOpenChange, dna, onAddSources }: DnaProfileReviewModalProps) {
  if (!dna) return null

  const icp = dna.icp as { description?: string; buyer_role?: string; company_size?: string }
  const gaps = Array.isArray(dna.admin_gaps) ? dna.admin_gaps.filter(Boolean) : []

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-[color:var(--line)] px-5 py-4 text-left">
          <DialogTitle className="text-sn-md font-semibold text-[color:var(--t1)]">Review your Company Information snapshot</DialogTitle>
          <DialogDescription className={cn('text-sn-sm leading-relaxed', DNA_CARD_MUTED)}>
            This is what we are using today for module ideas and practice. If something looks off, add sources or edit
            sections on the main Company Information page — full scrape + LLM refinement continues there.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 py-4">
          <section>
            <h3 className={DNA_LABEL_UPPER}>Company</h3>
            <p className="mt-1 text-sn-base font-medium text-[color:var(--t1)]">{dna.company_name || '—'}</p>
            <p className={cn('mt-0.5 text-sn-xs', DNA_CARD_MUTED)}>{clip(dna.industry, 120)}</p>
            <p className={cn('mt-2 text-sn-xs leading-relaxed', DNA_CARD_MUTED)}>{clip(dna.product_description, 360)}</p>
          </section>
          <section>
            <h3 className={DNA_LABEL_UPPER}>ICP & buyers</h3>
            <p className={cn('mt-1 text-sn-xs leading-relaxed', DNA_CARD_MUTED)}>{clip(icp.description, 400)}</p>
            <p className={cn('mt-1 text-sn-xs', DNA_CARD_MUTED)}>
              Role: {clip(icp.buyer_role, 80)} · Size: {clip(icp.company_size, 60)}
            </p>
          </section>
          {gaps.length > 0 ? (
            <section>
              <h3 className={DNA_LABEL_UPPER}>Suggested next steps</h3>
              <ul className={cn('mt-1 list-disc space-y-1 pl-4 text-sn-xs', DNA_CARD_MUTED)}>
                {gaps.slice(0, 5).map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2">
            <p className={DNA_LABEL_UPPER}>Health overview</p>
            <p className={cn('mt-1 text-sn-xs tabular-nums', DNA_CARD_MUTED)}>
              Overall {Math.round(Number(dna.health_scores.overall) || 0)}% · Product{' '}
              {Math.round(Number(dna.health_scores.product) || 0)}% · ICP {Math.round(Number(dna.health_scores.icp) || 0)}%
            </p>
          </section>
        </div>
        <div className={cn('flex flex-wrap gap-2 border-t border-[color:var(--line)] px-5 py-4')}>
          <Button
            type="button"
            variant="outline"
            className="rounded-xl"
            onClick={() => {
              onOpenChange(false)
              onAddSources()
            }}
          >
            Add or fix sources
          </Button>
          <Button type="button" className="rounded-xl bg-[color:var(--blue)] text-white" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
