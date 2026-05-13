'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronDown, ChevronLeft, Lock, MoreHorizontal } from 'lucide-react'
import type { CompanyDnaWire } from '@/types/companyDna'
import type { CompanyProfileView, DnaGapItem } from '@/types/dnaDashboard'
import { buildCompanyProfileView } from '@/lib/dnaDashboard/buildCompanyProfileView'
import { CriticalGapsCard } from '@/components/company-dna/dashboard/organisms/CriticalGapsCard'
import type { GapSourceAction } from '@/components/company-dna/dashboard/molecules/CriticalGapRow'
import { CompanyInfoDashboardCard } from '@/components/company-dna/dashboard/organisms/CompanyInfoDashboardCard'
import { CompanyDnaInnerToolbar } from '@/components/company-dna/dashboard/organisms/CompanyDnaInnerToolbar'
import { CompanyDnaAdminGapsStrip } from '@/components/company-dna/CompanyDnaAdminGapsStrip'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

const MODULE_SCORE_MIN = 40

type DnaSourceTab = 'url' | 'file' | 'crm'

/** Shown above the checklist so “locked modules” reads as one clear path, not scattered paragraphs. */
export type ModuleProgressInfo = {
  overallScore: number
  threshold: number
  /** Distinct saved sources (URL, doc, CRM, etc.) — for the “ideas” footnote only. */
  sourceTotal: number
  /** How many more source *types* are suggested before tailored ideas surface (0 if satisfied). */
  needSourcesForIdeas: number
  suggestionReady: number
  suggestionTotal: number
}

export type CompanyDnaDashboardShellProps = {
  dna: CompanyDnaWire | null
  isLoading: boolean
  showBack: boolean
  onBack: () => void
  /** When null (e.g. loading), panel shows a short skeleton. */
  moduleProgress: ModuleProgressInfo | null
  onRefresh: () => void
  openSourceModal: (tab: DnaSourceTab, opts?: { fileSubview?: 'upload' | 'paste' }) => void
  onOpenRegenerate: () => void
  /** Optional: opens profile review modal (phase 2 UX). */
  onOpenProfileReview?: () => void
  /** When true, banner copy reflects onboarding-first DNA (playbook on page). */
  playbookReady?: boolean
}

function ModulePathPanel({
  info,
  canBuildModules,
  onRefresh,
  openSourceModal,
  priorityGapTitles,
  embedded,
}: {
  info: ModuleProgressInfo
  canBuildModules: boolean
  onRefresh: () => void
  openSourceModal: CompanyDnaDashboardShellProps['openSourceModal']
  priorityGapTitles: string[]
  /** When true, sits inside a parent card (no full-width bottom rule). */
  embedded?: boolean
}) {
  const { overallScore, threshold, sourceTotal, needSourcesForIdeas, suggestionReady, suggestionTotal } =
    info
  const barPct = Math.min(100, Math.round((overallScore / threshold) * 100))

  const showIdeasAside =
    suggestionReady > 0 || needSourcesForIdeas > 0 || (suggestionTotal > 0 && !canBuildModules)

  const outlineBtn =
    'inline-flex min-h-10 items-center justify-center rounded-lg border border-[color:color-mix(in_oklab,var(--line)_55%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_3%,transparent)] px-4 py-2 text-[12px] font-semibold text-slate-200 transition hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45'

  return (
    <section
      className={cn(
        embedded ? 'm-0 border-0 p-0' : 'mb-6 border-b border-[color:color-mix(in_oklab,var(--line)_40%,transparent)] pb-6',
      )}
      aria-labelledby="dna-module-path-title"
    >
      {canBuildModules ? (
        <>
          <h2 id="dna-module-path-title" className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
            Ready to build modules
          </h2>
          <p className="mt-1 text-[13px] text-slate-400">
            {overallScore}% overall — use <span className="font-medium text-slate-300">Start building modules</span>{' '}
            below to open the library.
          </p>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 id="dna-module-path-title" className="text-[15px] font-semibold tracking-tight text-[color:var(--t1)]">
              Raise your score to build modules
            </h2>
            <p className="text-[13px] tabular-nums text-slate-400">
              <span className="font-semibold text-[color:var(--t1)]">{overallScore}%</span>
              <span className="mx-1.5 text-slate-600">→</span>
              <span className="text-slate-500">unlock above {threshold}%</span>
            </p>
          </div>

          <div id="dna-what-to-add">
            <p className="mt-3 text-[12px] font-medium uppercase tracking-wide text-slate-500">
              What’s holding the % down
            </p>
            {priorityGapTitles.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-[13px] text-slate-200 marker:text-[#3B82F6]">
                {priorityGapTitles.slice(0, 5).map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] text-slate-400">
                Nothing flagged yet — add links, files, or pasted notes, then{' '}
                <button
                  type="button"
                  className="font-semibold text-[#3B82F6] underline-offset-4 hover:underline"
                  onClick={() => void onRefresh()}
                >
                  refresh
                </button>
                .
              </p>
            )}
          </div>

          <div
            className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]"
            aria-hidden
          >
            <div
              className="h-full rounded-full bg-[#3B82F6]/90 transition-[width] duration-500"
              style={{ width: `${barPct}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-slate-600">Overall strength — not one topic alone</p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center rounded-lg bg-[#3B82F6] px-4 py-2 text-[12px] font-semibold text-white transition hover:bg-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
              onClick={() => openSourceModal('url')}
            >
              Add source
            </button>
            <button type="button" className={outlineBtn} onClick={() => openSourceModal('file', { fileSubview: 'paste' })}>
              Paste text
            </button>
            <button type="button" className={outlineBtn} onClick={() => void onRefresh()}>
              Refresh score
            </button>
          </div>

          <p className="mt-3 text-[12px] text-slate-500 lg:hidden">
            <a
              href="#company-dna-fill-gaps"
              className="font-semibold text-[#3B82F6] underline-offset-4 hover:underline"
            >
              Jump to gap checklist
            </a>
          </p>
        </>
      )}

      {showIdeasAside ? (
        <details
          className={cn(canBuildModules ? 'mt-5' : 'mt-5', '[&_summary::-webkit-details-marker]:hidden')}
        >
          <summary className="cursor-pointer list-none text-[12px] font-medium text-slate-500 marker:content-none hover:text-slate-400">
            Suggested module ideas (different rule than {threshold}%)
          </summary>
          <div className="mt-2 text-[12px] leading-snug text-slate-500">
            {suggestionReady > 0 ? (
              <p>
                {suggestionReady} ready — see <span className="text-slate-400">Suggested modules for your courses</span> below.
              </p>
            ) : needSourcesForIdeas > 0 ? (
              <p>
                Tailored ideas: add {needSourcesForIdeas} more saved source style{needSourcesForIdeas === 1 ? '' : 's'} (you have {sourceTotal}). Does not unlock the builder.
              </p>
            ) : suggestionTotal > 0 ? (
              <p>
                {suggestionTotal} idea{suggestionTotal === 1 ? '' : 's'} listed — satisfy each gate to enable.
              </p>
            ) : (
              <p>More varied sources usually surface ideas here.</p>
            )}
          </div>
        </details>
      ) : null}
    </section>
  )
}

export function CompanyDnaDashboardShell({
  dna,
  isLoading,
  showBack,
  onBack,
  moduleProgress,
  onRefresh,
  openSourceModal,
  onOpenRegenerate,
  onOpenProfileReview,
  playbookReady,
}: CompanyDnaDashboardShellProps) {
  const router = useRouter()
  const view: CompanyProfileView | null = dna ? buildCompanyProfileView(dna) : null
  const score = view?.score ?? 0
  const canBuildModules = score > MODULE_SCORE_MIN

  const onGapAction = (gap: DnaGapItem, action: GapSourceAction) => {
    if (action === 'crm') {
      router.push('/settings/integrations')
      return
    }
    if (action === 'link') {
      openSourceModal('url')
      return
    }
    if (action === 'upload') {
      openSourceModal('file', { fileSubview: 'upload' })
      return
    }
    openSourceModal('file', { fileSubview: 'paste' })
  }

  const emptyProfile: CompanyProfileView = {
    score: 0,
    companyName: '—',
    industry: null,
    profileOverview: '',
    intelSummary: '',
    keywords: [],
    primarySource: { label: '—', url: null, kind: 'none' },
    validation: [],
    gaps: [],
    coachTips: [],
    healthScores: {
      overall: 0,
      product: 0,
      objections: 0,
      competitors: 0,
      icp: 0,
      pricing: 0,
    },
    lastUpdatedAt: new Date().toISOString(),
  }

  return (
    <div className="rounded-xl bg-[color:var(--s1)] p-4 sm:p-6">
      {showBack ? (
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            aria-label="Back to workspace home"
            className="flex size-10 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] hover:text-[color:var(--t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)] active:scale-95"
            onClick={onBack}
          >
            <ChevronLeft className="size-[18px]" strokeWidth={2} aria-hidden />
          </button>
        </div>
      ) : null}

      <CompanyDnaInnerToolbar companyName={dna?.company_name} />

      {!isLoading && dna ? (
        <CompanyDnaAdminGapsStrip
          gaps={dna.admin_gaps ?? []}
          onAddUrl={() => openSourceModal('url')}
          onAddFile={() => openSourceModal('file', { fileSubview: 'upload' })}
        />
      ) : null}

      {!isLoading && dna && onOpenProfileReview ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s2))] px-3 py-2.5 sm:px-4">
          <p className="min-w-0 flex-1 text-[12px] leading-snug text-[color:var(--t2)]">
            {playbookReady
              ? 'Your onboarding answers are saved in the playbook below. Review profile checks structured fields; add a website or PDF anytime to raise evidence scores.'
              : 'Quick check: review what we pulled from your sources (company, ICP, product) before building more modules.'}
          </p>
          <button
            type="button"
            className="shrink-0 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition hover:bg-[color:var(--s4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/40"
            onClick={onOpenProfileReview}
          >
            Review profile
          </button>
        </div>
      ) : null}

      <div
        id="company-dna-main"
        tabIndex={-1}
        className="outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/35 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)] rounded-lg"
      >
        {isLoading ? (
          <div
            className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6"
            aria-hidden
          >
            <div className="h-48 animate-pulse rounded-xl bg-[color:color-mix(in_oklab,var(--t1)_6%,transparent)] lg:col-span-7" />
            <div className="h-48 animate-pulse rounded-xl bg-[color:color-mix(in_oklab,var(--t1)_5%,transparent)] lg:col-span-5" />
          </div>
        ) : moduleProgress ? (
          <div className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6 lg:items-stretch">
            <div
              className={cn(
                'flex min-h-0 min-w-0 flex-col rounded-xl border border-[color:color-mix(in_oklab,var(--line)_42%,transparent)]',
                'bg-[color:color-mix(in_oklab,var(--t1)_3.5%,transparent)] p-4 sm:p-5 lg:col-span-7',
              )}
            >
              <ModulePathPanel
                embedded
                info={moduleProgress}
                canBuildModules={canBuildModules}
                onRefresh={onRefresh}
                openSourceModal={openSourceModal}
                priorityGapTitles={(view?.gaps ?? []).map((g) => g.title)}
              />
            </div>
            <div
              className={cn(
                'flex min-h-0 min-w-0 flex-col rounded-xl border border-[color:color-mix(in_oklab,var(--line)_42%,transparent)]',
                'bg-[color:color-mix(in_oklab,var(--t1)_2.5%,transparent)] p-4 sm:p-5 lg:col-span-5',
              )}
            >
              <CriticalGapsCard
                denseHeader
                id="company-dna-fill-gaps"
                className="w-full flex-1"
                gaps={view?.gaps ?? []}
                coachTips={view?.coachTips ?? []}
                onGapAction={onGapAction}
                isLoading={false}
              />
            </div>
          </div>
        ) : (
          <CriticalGapsCard
            id="company-dna-fill-gaps"
            className="mb-8 w-full"
            gaps={view?.gaps ?? []}
            coachTips={view?.coachTips ?? []}
            onGapAction={onGapAction}
            isLoading={false}
          />
        )}

        <div className="mt-2 space-y-5 lg:mt-0">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
          <CompanyInfoDashboardCard
            className="min-w-0 flex-1 lg:max-w-lg xl:max-w-xl"
            profile={view ?? emptyProfile}
            onUpdateProfile={() => openSourceModal('url')}
            intelDisabled={isLoading || !dna}
          />

          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end lg:pt-1">
            {!canBuildModules ? (
              <span
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[color:color-mix(in_oklab,var(--line)_50%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)] px-3 py-2 text-[13px] text-slate-300"
                role="status"
                aria-describedby={
                  !isLoading && moduleProgress && !canBuildModules ? 'dna-what-to-add' : undefined
                }
              >
                <Lock className="size-4 shrink-0 text-slate-400" aria-hidden />
                <span className="font-semibold text-slate-200">Start building modules</span>
                <span className="text-[12px] font-medium text-slate-400">
                  Locked · need &gt;{MODULE_SCORE_MIN}%
                </span>
              </span>
            ) : (
              <Link
                href="/library/create"
                className="flex min-h-10 items-center justify-center rounded-lg bg-[#3B82F6] px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-blue-600 active:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--s1)]"
              >
                Start building modules
              </Link>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[color:color-mix(in_oklab,var(--line)_45%,transparent)] bg-[color:color-mix(in_oklab,var(--t1)_4%,transparent)] px-3.5 py-2 text-[13px] font-semibold text-slate-200 transition hover:border-[color:color-mix(in_oklab,var(--line2)_65%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]/45"
                >
                  <MoreHorizontal className="size-4 text-slate-300" aria-hidden />
                  More
                  <ChevronDown className="size-3.5 text-slate-400" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="min-w-[13.5rem] border border-[color:color-mix(in_oklab,var(--line2)_55%,transparent)] bg-[#121418] p-1.5 text-slate-100 shadow-[0_16px_48px_-12px_rgba(0,0,0,0.75)]"
              >
                <DropdownMenuItem
                  className="cursor-pointer rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-slate-100 focus:bg-white/12 focus:text-white data-[highlighted]:bg-white/12 data-[highlighted]:text-white"
                  onSelect={() => onRefresh()}
                >
                  Refresh data
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-slate-100 focus:bg-white/12 focus:text-white data-[highlighted]:bg-white/12 data-[highlighted]:text-white"
                  onSelect={() => onOpenRegenerate()}
                >
                  Regenerate profile
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          </div>
        </div>
      </div>
    </div>
  )
}
