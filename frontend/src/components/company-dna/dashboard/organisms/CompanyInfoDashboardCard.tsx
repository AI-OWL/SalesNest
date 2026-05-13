'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { ChevronDown, ExternalLink, FileSearch } from 'lucide-react'
import type { CompanyProfileView } from '@/types/dnaDashboard'
import { cn } from '@/lib/utils'

const CompanyIntelModal = dynamic(
  () => import('@/components/company-dna/dashboard/CompanyIntelModal').then((m) => m.CompanyIntelModal),
  { ssr: false, loading: () => null },
)

export type CompanyInfoDashboardCardProps = {
  profile: CompanyProfileView
  onUpdateProfile: () => void
  className?: string
  intelDisabled?: boolean
}

export function CompanyInfoDashboardCard({
  profile,
  onUpdateProfile,
  className,
  intelDisabled,
}: CompanyInfoDashboardCardProps) {
  const [intelOpen, setIntelOpen] = useState(false)
  const src = profile.primarySource
  const intel = (profile.intelSummary ?? '').trim()
  const summary =
    src.kind === 'none' && intel
      ? `${profile.companyName} — ${intel}`
      : src.kind === 'none'
        ? `${profile.companyName} — add a primary source when ready`
        : `${profile.companyName} · ${src.label}`

  return (
    <>
      <details
        className={cn(
          'group rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_3%,transparent)] [&_summary::-webkit-details-marker]:hidden',
          className,
        )}
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-left marker:content-none">
          <div className="min-w-0 flex-1">
            <p id="company-info-heading" className="text-[12px] font-semibold text-[color:var(--t1)]">
              Company profile
            </p>
            <p className="mt-0.5 truncate text-[12px] text-slate-400">{summary}</p>
          </div>
          <ChevronDown
            className="size-4 shrink-0 text-slate-500 transition group-open:rotate-180"
            aria-hidden
          />
        </summary>

        <div className="border-t border-[color:color-mix(in_oklab,var(--line)_40%,transparent)] px-4 pb-4 pt-3">
          <p className="text-[12px] text-slate-500">Primary source in use</p>
          <div className="mt-2 flex min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{src.kind}</span>
            <span className="min-w-0 truncate text-[13px] font-medium text-[color:var(--t1)]" title={src.label}>
              {src.label}
            </span>
            {src.url ? (
              <a
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#3B82F6] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              >
                Open
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            ) : null}
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              disabled={intelDisabled}
              onClick={() => setIntelOpen(true)}
              className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-[color:var(--t1)] transition hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45 disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
            >
              <FileSearch className="size-4" aria-hidden />
              Review company intel
            </button>
            <button
              type="button"
              onClick={onUpdateProfile}
              className="flex min-h-10 w-full items-center justify-center rounded-lg bg-[#3B82F6] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-blue-600 active:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 sm:w-auto"
            >
              Update company profile
            </button>
          </div>
        </div>
      </details>

      {intelOpen ? <CompanyIntelModal open={intelOpen} onOpenChange={setIntelOpen} profile={profile} /> : null}
    </>
  )
}
