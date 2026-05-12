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
          <DialogTitle className="text-[16px] font-semibold text-[color:var(--t1)]">Review your Company DNA snapshot</DialogTitle>
          <DialogDescription className="text-[13px] leading-relaxed text-[color:var(--t2)]">
            This is what we are using today for module ideas and practice. If something looks off, add sources or edit
            sections on the main Company DNA page — full scrape + LLM refinement continues there.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 px-5 py-4">
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Company</h3>
            <p className="mt-1 text-[14px] font-medium text-[color:var(--t1)]">{dna.company_name || '—'}</p>
            <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{clip(dna.industry, 120)}</p>
            <p className="mt-2 text-[12px] leading-relaxed text-[color:var(--t2)]">{clip(dna.product_description, 360)}</p>
          </section>
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">ICP & buyers</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">{clip(icp.description, 400)}</p>
            <p className="mt-1 text-[11px] text-[color:var(--t3)]">
              Role: {clip(icp.buyer_role, 80)} · Size: {clip(icp.company_size, 60)}
            </p>
          </section>
          {gaps.length > 0 ? (
            <section>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Suggested next steps</h3>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[12px] text-[color:var(--t2)]">
                {gaps.slice(0, 5).map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </section>
          ) : null}
          <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2">
            <p className="text-[11px] font-semibold text-[color:var(--t1)]">Health overview</p>
            <p className="mt-1 text-[12px] tabular-nums text-[color:var(--t2)]">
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
