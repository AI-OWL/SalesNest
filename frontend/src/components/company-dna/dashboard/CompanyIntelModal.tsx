'use client'

import { CheckCircle2, CircleAlert, CircleHelp, X } from 'lucide-react'
import type { CompanyProfileView, DnaValidationRow } from '@/types/dnaDashboard'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

function ValidationIcon({ status }: { status: DnaValidationRow['status'] }) {
  if (status === 'verified') {
    return <CheckCircle2 className="size-5 shrink-0 text-emerald-400" aria-hidden />
  }
  if (status === 'needs_check') {
    return <CircleAlert className="size-5 shrink-0 text-amber-400" aria-hidden />
  }
  return <CircleHelp className="size-5 shrink-0 text-slate-500" aria-hidden />
}

export type CompanyIntelModalProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: CompanyProfileView
}

export function CompanyIntelModal({ open, onOpenChange, profile }: CompanyIntelModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className="max-h-[min(90vh,720px)] w-full max-w-lg gap-0 overflow-y-auto rounded-xl border border-[color:var(--line2)] bg-[#121316] p-0 text-[color:var(--t1)] shadow-2xl sm:max-w-xl"
      >
        <DialogHeader className="sticky top-0 z-[1] flex flex-row items-start justify-between gap-3 border-b border-[color:var(--line)] bg-[#121316]/95 px-5 py-4 backdrop-blur-sm sm:px-6">
          <DialogTitle className="text-left text-[17px] font-semibold leading-snug tracking-tight">
            Pulled company intel: {profile.companyName}
          </DialogTitle>
          <DialogClose asChild>
            <button
              type="button"
              aria-label="Close company intel dialog"
              className="rounded-lg border border-transparent p-2 text-slate-400 transition hover:border-[color:var(--line2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[#121316] active:scale-95"
            >
              <X className="size-5" aria-hidden strokeWidth={2} />
            </button>
          </DialogClose>
        </DialogHeader>

        <div className="space-y-6 px-5 py-5 sm:px-6 sm:py-6">
          <section aria-labelledby="intel-overview">
            <h3 id="intel-overview" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Profile overview
            </h3>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-300">{profile.profileOverview}</p>
          </section>

          <section aria-labelledby="intel-keywords">
            <h3 id="intel-keywords" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Extracted keywords
            </h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {profile.keywords.length === 0 ? (
                <span className="text-[13px] text-slate-500">No keywords yet — add sources.</span>
              ) : (
                profile.keywords.map((k) => (
                  <span
                    key={k}
                    className="inline-flex rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1 text-[12px] font-medium text-slate-200"
                  >
                    {k}
                  </span>
                ))
              )}
            </div>
          </section>

          <section aria-labelledby="intel-validation">
            <h3 id="intel-validation" className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
              Data validation
            </h3>
            <ul className="mt-3 space-y-3">
              {profile.validation.map((row) => (
                <li
                  key={row.id}
                  className={cn(
                    'flex gap-3 rounded-lg border px-3 py-2.5',
                    row.status === 'verified' && 'border-emerald-500/25 bg-emerald-500/5',
                    row.status === 'needs_check' && 'border-amber-500/25 bg-amber-500/5',
                    row.status === 'missing' && 'border-[color:var(--line2)] bg-[color:var(--s2)]',
                  )}
                >
                  <ValidationIcon status={row.status} />
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{row.label}</p>
                    {row.detail ? (
                      <p className="mt-0.5 text-[12px] leading-snug text-slate-400">{row.detail}</p>
                    ) : null}
                    <p className="sr-only">
                      Status:{' '}
                      {row.status === 'verified'
                        ? 'Verified'
                        : row.status === 'needs_check'
                          ? 'Needs check'
                          : 'Missing'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  )
}
