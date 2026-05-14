'use client'

import type { CSSProperties, ComponentType, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  Database,
  FileText,
  Globe,
  Layers,
  Link2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Plug,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { postRegenerateDna, fetchDnaJob } from '@/lib/api/companyDna'
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
  loadModuleSuggestions,
} from '@/lib/companyDnaQuery'
import type {
  CompanyDnaWire,
  HealthScores,
  ModuleSuggestion,
  SourceFileType,
} from '@/types/companyDna'
import { AddContentModal, extractSavedWebSources } from '@/components/company-dna/AddContentModal'
import { DnaProfileReviewModal } from '@/components/company-dna/DnaProfileReviewModal'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { CompanyDnaPlaybookPanel } from '@/components/company-dna/CompanyDnaPlaybookPanel'
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome'
import { GlobalChromeActions } from '@/components/layout/GlobalChromeActions'
import type { ModuleProgressInfo } from '@/components/company-dna/dashboard/CompanyDnaDashboardShell'

export { type ModuleProgressInfo }

// ─────────────────────────────────────────────────────────────────────────────
// Constants & types
// ─────────────────────────────────────────────────────────────────────────────

const MODULE_SCORE_MIN = 40
type DnaSourceTab = 'url' | 'file' | 'crm'
type DnaAddSourceChoice = 'url' | 'file' | 'integrations'
type DnaPageToastKind = 'success' | 'info' | 'error'
type DnaMetricIconTone = 'emerald' | 'blue' | 'violet' | 'amber'

const METRIC_ICON_TONE: Record<DnaMetricIconTone, { wrap: string; icon: string }> = {
  emerald: {
    wrap: 'bg-[color:color-mix(in_oklab,#30D158_16%,var(--s3))]',
    icon: 'text-[#30D158]',
  },
  blue: {
    wrap: 'bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s3))]',
    icon: 'text-[color:var(--blue)]',
  },
  violet: {
    wrap: 'bg-[color:color-mix(in_oklab,#a855f7_18%,var(--s3))]',
    icon: 'text-[#c4a5f5]',
  },
  amber: {
    wrap: 'bg-[color:color-mix(in_oklab,#f59e0b_18%,var(--s3))]',
    icon: 'text-[#fbbf24]',
  },
}

export type SourceLibraryFilter = 'all' | 'url' | 'document' | 'crm'

// ─────────────────────────────────────────────────────────────────────────────
// Helpers — unchanged from your version
// ─────────────────────────────────────────────────────────────────────────────

function truncate(text: string, max = 300): string {
  const t = (text ?? '').replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max).trimEnd()}…`
}

function formatSourceDate(iso: string | null | undefined): string {
  if (!iso) return 'Recently'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Recently'
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function sortSourcesNewestFirst(files: Record<string, unknown>[]): Record<string, unknown>[] {
  return [...files].sort((a, b) => {
    const ae = String((a as { added_at?: string | null }).added_at || '')
    const be = String((b as { added_at?: string | null }).added_at || '')
    if (!ae) return 1; if (!be) return -1
    return ae < be ? 1 : -1
  })
}

function countSourceKinds(files: Record<string, unknown>[]) {
  let urls = 0, docs = 0, crm = 0
  for (const raw of files) {
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    if (type === 'url' || source === 'web' || Boolean(f.url || f.source_url)) urls++
    else if (type === 'pdf' || type === 'doc' || type === 'docx') docs++
    else if (source === 'hubspot' || source === 'salesforce' || type === 'call') crm++
  }
  return { urls, docs, crm, total: files.length }
}

export function filterSourcesByKind(
  files: Record<string, unknown>[],
  kind: Exclude<SourceLibraryFilter, 'all'>,
): Record<string, unknown>[] {
  return files.filter((raw) => {
    const f = raw as { type?: string; source?: string; url?: string; source_url?: string }
    const type = String(f.type ?? '').toLowerCase()
    const source = String(f.source ?? '').toLowerCase()
    if (kind === 'url')      return type === 'url' || source === 'web' || Boolean(f.url || f.source_url)
    if (kind === 'document') return type === 'pdf' || type === 'doc' || type === 'docx'
    return source === 'hubspot' || source === 'salesforce' || type === 'call'
  })
}

function humanSourcePipeline(source: string | undefined): string | null {
  const s = String(source ?? '').toLowerCase()
  if (!s || s === 'upload' || s === 'manual') return 'Upload'
  if (s === 'web') return 'Web scrape'
  if (s === 'hubspot') return 'HubSpot'
  if (s === 'salesforce') return 'Salesforce'
  return s ? s[0].toUpperCase() + s.slice(1, 24) : null
}

function fileTypeMeta(t: string | undefined): { label: string; style: CSSProperties } {
  const u = (t || 'text').toLowerCase()
  if (u === 'pdf' || u === 'doc') return { label: u === 'pdf' ? 'PDF' : 'Doc', style: { background: 'rgba(48,209,88,0.10)', color: '#30D158' } }
  if (u === 'url')  return { label: 'URL',  style: { background: 'rgba(79,142,247,0.12)', color: '#4F8EF7' } }
  if (u === 'call') return { label: 'Call', style: { background: 'rgba(79,142,247,0.09)', color: '#4F8EF7' } }
  return { label: 'Text', style: { background: 'rgba(255,255,255,0.06)', color: '#8E8E9A' } }
}

const DNA_OVERLAY = 'bg-black/30 backdrop-blur-xl backdrop-saturate-150'

// ─────────────────────────────────────────────────────────────────────────────
// Page header — unchanged from your version
// ─────────────────────────────────────────────────────────────────────────────

function DnaPageHeader({
  dna,
  score,
  isRefreshing,
  onRefresh,
  onPickAddSource,
  onOpenProfileReview,
  onOpenRegenerate,
  showBack,
  onBack,
  canBuildModules,
}: {
  dna: CompanyDnaWire
  score: number
  isRefreshing: boolean
  onRefresh: () => void
  onPickAddSource: (choice: DnaAddSourceChoice) => void
  onOpenProfileReview?: () => void
  onOpenRegenerate: () => void
  showBack: boolean
  onBack: () => void
  canBuildModules: boolean
}) {
  const barPct = Math.min(100, Math.round((score / MODULE_SCORE_MIN) * 100))
  const remaining = Math.max(0, MODULE_SCORE_MIN - score)

  return (
    <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] pb-6">
      <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">Workspace</p>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {showBack ? (
            <button
              type="button"
              onClick={onBack}
              className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Back"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
          ) : null}
          <div className="min-w-0">
            <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
              Company DNA
            </h1>
            <p className="mt-1 max-w-[72ch] text-[13px] leading-relaxed text-[color:var(--t2)]">
              {dna.company_name}
              {dna.industry ? ` · ${dna.industry}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition hover:opacity-90"
              >
                <Plus className="size-3.5" aria-hidden />
                Add source
                <ChevronDown className="size-3.5 opacity-90" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-[12.5rem] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 shadow-lg"
            >
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('url')}
              >
                <Link2 className="size-4 text-[color:var(--blue)]" aria-hidden />
                URL
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('file')}
              >
                <FileText className="size-4 text-[#fbbf24]" aria-hidden />
                Document upload
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('integrations')}
              >
                <Plug className="size-4 text-[#c4a5f5]" aria-hidden />
                Integrations
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {canBuildModules ? (
            <Link
              href="/library/create"
              className="hidden items-center gap-1.5 rounded-[8px] border border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-3 py-2 text-[12px] font-semibold text-[color:var(--blue)] transition hover:opacity-90 sm:inline-flex"
            >
              Build modules
            </Link>
          ) : (
            <span
              className="hidden items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] text-[color:var(--t3)] sm:inline-flex"
              title={`Need more than ${MODULE_SCORE_MIN}% profile strength (${remaining}% to go)`}
            >
              <Lock className="size-3.5 opacity-50" aria-hidden />
              Build modules
            </span>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex size-9 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            aria-label="Refresh profile data"
          >
            <RefreshCw className={cn('size-3.5', isRefreshing && 'animate-spin')} aria-hidden />
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="More options"
                className="inline-flex size-9 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              >
                <MoreHorizontal className="size-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="min-w-[13rem] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 shadow-lg"
            >
              {onOpenProfileReview ? (
                <DropdownMenuItem
                  className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                  onSelect={onOpenProfileReview}
                >
                  <BookOpen className="size-4 text-[color:var(--t2)]" aria-hidden />
                  Review profile
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuSeparator className="my-1 bg-[color:var(--line2)]" />
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-[13px] font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={onOpenRegenerate}
              >
                Regenerate profile
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <GlobalChromeActions />
        </div>
      </div>

      {/* Progress bar */}
      <div className="max-w-xl">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-[color:var(--t3)]">
          <span>Profile strength</span>
          <span className="tabular-nums font-semibold text-[#30D158]">{score}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))] ring-1 ring-[color:var(--line2)]">
          <div
            className="h-full rounded-full bg-[#30D158] transition-[width] duration-700 ease-out"
            style={{ width: `${barPct}%` }}
          />
        </div>
      </div>
    </header>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Metric cards — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function DnaMetricCard({
  title, value, subtitle, icon: Icon, iconTone,
}: {
  title: string
  value: string
  subtitle: string
  icon: ComponentType<{ className?: string }>
  iconTone: DnaMetricIconTone
}) {
  const tone = METRIC_ICON_TONE[iconTone]
  return (
    <article className={cn(ENTERPRISE_SURFACE_PANEL, 'px-5 py-4')}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-[12px] font-medium text-[color:var(--t2)]">{title}</p>
        <span className={cn('rounded-lg p-1.5', tone.wrap)}>
          <Icon className={cn('size-4', tone.icon)} aria-hidden />
        </span>
      </div>
      <p className="text-[30px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">{value}</p>
      <p className="mt-1 text-[12px] text-[color:var(--t2)]">{subtitle}</p>
    </article>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// DocSection — replaces EnterpriseSectionPanel
// No card border/background. Sections separated by dividers.
// ─────────────────────────────────────────────────────────────────────────────

function DocSection({
  title,
  subtitle,
  icon: Icon,
  headerActions,
  children,
  /** When true the section lives inside a two-column grid cell — use uniform padding */
  inCol = false,
}: {
  title: string
  subtitle?: string
  icon: ComponentType<{ className?: string }>
  headerActions?: ReactNode
  children: ReactNode
  inCol?: boolean
}) {
  return (
    <section className={inCol ? 'p-7' : 'py-7 first:pt-0'}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
            <Icon className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">{title}</h2>
            {subtitle ? (
              <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {headerActions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">{headerActions}</div>
        ) : null}
      </div>
      {children}
    </section>
  )
}

/** Thin rule between sections */
function DocDivider() {
  return <hr className="border-0 border-t border-[color:var(--line)]" aria-hidden />
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared atoms — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function Chip({ children, color = 'default' }: {
  children: ReactNode
  color?: 'default' | 'amber' | 'blue'
}) {
  return (
    <span className={cn(
      'inline-flex items-center rounded-full px-2.5 py-1 text-[12px] font-medium leading-none',
      color === 'amber'   && 'bg-amber-500/10 text-amber-400',
      color === 'blue'    && 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] text-[color:var(--blue)]',
      color === 'default' && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
    )}>
      {children}
    </span>
  )
}

function StatBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{label}</p>
      <p className="mt-1 text-[14px] font-semibold text-[color:var(--t1)]">{value}</p>
    </div>
  )
}

function EmptyState({ text, onAdd, label }: { text: string; onAdd: () => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3.5">
      <p className="min-w-0 flex-1 text-[13px] text-[color:var(--t3)]">{text}</p>
      <button type="button" onClick={onAdd}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] transition hover:bg-[color:var(--s4)] hover:text-[color:var(--blue)]">
        <Plus className="size-3.5" aria-hidden />
        {label}
      </button>
    </div>
  )
}

function AddBtn({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick}
      className="mt-4 inline-flex items-center gap-1 text-[12px] text-[color:var(--t3)] transition hover:text-[color:var(--blue)]">
      <Plus className="size-3.5" aria-hidden />
      {label}
    </button>
  )
}

// Competitor card
function CompetitorCard({ c }: { c: { name: string; intel_score: number; our_differentiator?: string } }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">{c.name}</p>
        <span className="text-[11px] tabular-nums text-[color:var(--t3)]">{c.intel_score}%</span>
      </div>
      <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]">
        <div
          className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
          style={{ width: `${Math.min(100, c.intel_score)}%` }}
        />
      </div>
      {c.our_differentiator ? (
        <p className="mt-2.5 text-[12px] leading-snug text-[color:var(--t2)]">
          <span className="font-medium text-[color:var(--t3)]">Our edge · </span>
          {truncate(c.our_differentiator, 90)}
        </p>
      ) : null}
    </div>
  )
}

// Objection card
function ObjectionCard({ o }: { o: { text: string; frequency: string; ai_response?: string } }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[13px] font-medium leading-snug text-[color:var(--t1)]">{o.text}</p>
        <span className={cn(
          'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold',
          o.frequency === 'very_common' && 'bg-red-500/10 text-red-400',
          o.frequency === 'common'      && 'bg-amber-500/10 text-amber-400',
          o.frequency === 'occasional'  && 'bg-[color:var(--s3)] text-[color:var(--t3)]',
        )}>
          {o.frequency === 'very_common' ? 'Very common' : o.frequency === 'common' ? 'Common' : 'Occasional'}
        </span>
      </div>
      {o.ai_response ? (
        <p className="mt-2 text-[12px] leading-snug text-[color:var(--t3)]">{truncate(o.ai_response, 100)}</p>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// DNA canvas — same sections, no card wrappers
// ─────────────────────────────────────────────────────────────────────────────

function DnaCanvas({
  dna,
  onAdd,
  onConnectCrm,
}: {
  dna: CompanyDnaWire
  onAdd: (tab: DnaSourceTab) => void
  onConnectCrm: () => void
}) {
  return (
    <div className="w-full divide-y divide-[color:var(--line)]">

      {/* ── Product & offer ── */}
      <DocSection
        title="Product & offer"
        subtitle="Positioning, packaging, and value props inferred from your sources."
        icon={Sparkles}
      >
        {dna.product_description ? (
          <p className="border-l-2 border-[color:var(--blue)] pl-4 text-[14px] leading-[1.8] text-[color:var(--t1)]">
            {truncate(dna.product_description, 300)}
          </p>
        ) : (
          <EmptyState text="No product description yet." onAdd={() => onAdd('url')} label="Add website" />
        )}
        {dna.value_propositions.length > 0 ? (
          <ul className="mt-4 space-y-1.5 pl-[calc(1rem+2px)]">
            {dna.value_propositions.slice(0, 6).map((v, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="mt-[7px] size-1 shrink-0 rounded-full bg-[color:var(--blue)] opacity-60" aria-hidden />
                <span className="text-[13px] leading-relaxed text-[color:var(--t2)]">{v}</span>
              </li>
            ))}
          </ul>
        ) : null}
        <AddBtn onClick={() => onAdd('url')} label="Improve product coverage" />
      </DocSection>

      {/* ── ICP & buyers ── */}
      <DocSection
        title="ICP & buyers"
        subtitle="Who you sell to, pains, and goals extracted from CRM and uploads."
        icon={Globe}
      >
        {dna.icp.description || dna.icp.buyer_role ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_auto]">
            <div>
              {dna.icp.description ? (
                <p className="text-[14px] leading-[1.8] text-[color:var(--t1)]">
                  {truncate(dna.icp.description, 320)}
                </p>
              ) : null}
            </div>
            {(dna.icp.buyer_role || dna.icp.company_size) ? (
              <div className="flex shrink-0 flex-col gap-2 sm:w-44">
                {dna.icp.buyer_role   ? <StatBox label="Buyer role"   value={dna.icp.buyer_role} /> : null}
                {dna.icp.company_size ? <StatBox label="Company size" value={dna.icp.company_size} /> : null}
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState text="No buyer profile captured yet." onAdd={() => onAdd('url')} label="Add source" />
        )}
        {dna.icp.pain_points.length > 0 ? (
          <div className="mt-5">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Pain points</p>
            <div className="flex flex-wrap gap-2">
              {dna.icp.pain_points.slice(0, 8).map((p, i) => <Chip key={i} color="amber">{p}</Chip>)}
            </div>
          </div>
        ) : null}
        {dna.icp.goals.length > 0 ? (
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Goals</p>
            <div className="flex flex-wrap gap-2">
              {dna.icp.goals.slice(0, 6).map((g, i) => <Chip key={i} color="blue">{g}</Chip>)}
            </div>
          </div>
        ) : null}
        <AddBtn onClick={() => onAdd('url')} label="Add CRM or call data" />
      </DocSection>

      {/* ── Competitors + Objections — each in their own card ── */}
      <div className="py-7">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
                <Layers className="size-3.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Competitors</h2>
                <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Battlefield context and differentiation signals.</p>
              </div>
            </div>
            {dna.competitors.length === 0 ? (
              <EmptyState text="No competitor intel yet." onAdd={() => onAdd('url')} label="Add battlecard" />
            ) : (
              <div className="space-y-2">
                {dna.competitors.slice(0, 6).map((c, i) => (
                  <CompetitorCard key={i} c={c} />
                ))}
              </div>
            )}
            <AddBtn onClick={() => onAdd('url')} label="Add competitor" />
          </div>

          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
                <MessageSquare className="size-3.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Objections</h2>
                <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Common pushback and suggested responses.</p>
              </div>
            </div>
            {dna.objections.length === 0 ? (
              <EmptyState text="No objections captured yet." onAdd={() => onAdd('file')} label="Upload list" />
            ) : (
              <div className="space-y-2">
                {dna.objections.slice(0, 6).map((o, i) => (
                  <ObjectionCard key={i} o={o} />
                ))}
                {dna.objections.length > 6 ? (
                  <p className="mt-2 text-[12px] text-[color:var(--t3)]">+{dna.objections.length - 6} more</p>
                ) : null}
              </div>
            )}
            <AddBtn onClick={() => onAdd('file')} label="Add objections" />
          </div>

        </div>
      </div>

      {/* ── Pricing + How we win — each in their own card ── */}
      <div className="py-7">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
                <FileText className="size-3.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">Pricing context</h2>
                <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Deal shape, cycle length, and commercial framing.</p>
              </div>
            </div>
            {dna.pricing_context ? (
              <p className="text-[14px] leading-[1.8] text-[color:var(--t1)]">
                {truncate(dna.pricing_context, 280)}
              </p>
            ) : (
              <EmptyState text="No pricing context yet." onAdd={() => onAdd('file')} label="Upload doc" />
            )}
            {(dna.deal_size_avg != null || dna.sales_cycle_days != null) ? (
              <div className="mt-4 flex flex-wrap gap-3">
                {dna.deal_size_avg    != null ? <StatBox label="Avg deal size" value={`$${dna.deal_size_avg.toLocaleString()}`} /> : null}
                {dna.sales_cycle_days != null ? <StatBox label="Sales cycle"   value={`${dna.sales_cycle_days} days`} /> : null}
              </div>
            ) : null}
            <AddBtn onClick={() => onAdd('file')} label="Add pricing info" />
          </div>

          <div className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-5">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]">
                <BookOpen className="size-3.5" aria-hidden />
              </span>
              <div>
                <h2 className="text-[14px] font-semibold text-[color:var(--t1)]">How we win</h2>
                <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">Methodology and repeatable patterns from your best deals.</p>
              </div>
            </div>
            {dna.sales_methodology || dna.winning_patterns ? (
              <div className="space-y-4">
                {dna.sales_methodology ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Sales approach</p>
                    <p className="text-[14px] leading-[1.8] text-[color:var(--t1)]">{truncate(dna.sales_methodology, 260)}</p>
                  </div>
                ) : null}
                {dna.winning_patterns ? (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">Winning patterns</p>
                    <p className="text-[14px] leading-[1.8] text-[color:var(--t1)]">{truncate(dna.winning_patterns, 260)}</p>
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyState text="No patterns captured yet." onAdd={() => onAdd('file')} label="Add recordings" />
            )}
            <AddBtn onClick={() => onAdd('file')} label="Add call data" />
          </div>

        </div>
      </div>

      {/* ── Sources ── */}
      <DocSection
        inCol
        title="Sources"
        subtitle="Everything we have ingested to build and refresh this DNA profile."
        icon={Database}
        headerActions={
          <SourcesHeaderActions
            onAddUrl={() => onAdd('url')}
            onAddFile={() => onAdd('file')}
            onConnectCrm={onConnectCrm}
          />
        }
      >
        <SourcesList dna={dna} onAddUrl={() => onAdd('url')} onAddFile={() => onAdd('file')} onConnectCrm={onConnectCrm} />
      </DocSection>

    </div>
  )
}

function SourcesHeaderActions({
  onAddUrl, onAddFile, onConnectCrm,
}: { onAddUrl: () => void; onAddFile: () => void; onConnectCrm: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={onAddUrl}
        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition hover:bg-[color:var(--s3)]">
        <Link2 className="size-3.5 text-[color:var(--blue)]" aria-hidden /> URL
      </button>
      <button type="button" onClick={onAddFile}
        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition hover:bg-[color:var(--s3)]">
        <FileText className="size-3.5 text-[color:var(--blue)]" aria-hidden /> Upload
      </button>
      <button type="button" onClick={onConnectCrm}
        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition hover:bg-[color:var(--s3)]">
        <Plug className="size-3.5 text-[color:var(--blue)]" aria-hidden /> CRM
      </button>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Sources list — extracted from SourcesSection (logic unchanged)
// ─────────────────────────────────────────────────────────────────────────────

const SOURCES_PAGE_SIZE = 8

function SourcesList({
  dna, onAddUrl, onAddFile, onConnectCrm,
}: {
  dna: CompanyDnaWire
  onAddUrl: () => void
  onAddFile: () => void
  onConnectCrm: () => void
}) {
  const files = useMemo(() => Array.isArray(dna.source_files) ? dna.source_files : [], [dna.source_files])
  const [filter, setFilter] = useState<SourceLibraryFilter>('all')
  const [page, setPage] = useState(0)
  const sourceKinds = useMemo(() => countSourceKinds(files), [files])

  const filtered = useMemo(() => {
    const base = sortSourcesNewestFirst(files)
    return filter === 'all' ? base : filterSourcesByKind(base, filter)
  }, [files, filter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / SOURCES_PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = filtered.slice(safePage * SOURCES_PAGE_SIZE, (safePage + 1) * SOURCES_PAGE_SIZE)
  useEffect(() => { setPage(0) }, [filter])

  const tabs: { key: SourceLibraryFilter; label: string; count: number }[] = [
    { key: 'all',      label: 'All',  count: files.length },
    { key: 'url',      label: 'URLs', count: sourceKinds.urls },
    { key: 'document', label: 'Docs', count: sourceKinds.docs },
    { key: 'crm',      label: 'CRM',  count: sourceKinds.crm },
  ]

  if (files.length === 0) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { icon: <Link2 className="size-4" />, label: 'Add a website URL', sub: 'Scrape positioning and product language', action: onAddUrl },
          { icon: <FileText className="size-4" />, label: 'Upload a document', sub: 'Decks, playbooks, objection lists', action: onAddFile },
          { icon: <Plug className="size-4" />, label: 'Connect CRM', sub: 'HubSpot or Salesforce pipeline context', action: onConnectCrm },
        ].map((card) => (
          <button key={card.label} type="button" onClick={card.action}
            className="flex flex-col items-start gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s1))] p-4 text-left transition hover:border-[color:rgba(255,255,255,0.12)] hover:bg-[color:var(--s2)]">
            <span className="flex size-7 items-center justify-center rounded-lg border border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--blue)]">
              {card.icon}
            </span>
            <div>
              <p className="text-[13px] font-semibold text-[color:var(--t1)]">{card.label}</p>
              <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">{card.sub}</p>
            </div>
          </button>
        ))}
      </div>
    )
  }

  return (
    <>
      {/* Filter tabs */}
      <div className="mb-3 flex items-center gap-0.5 border-b border-[color:var(--line)]">
        {tabs.map(t => (
          <button key={t.key} type="button" onClick={() => setFilter(t.key)}
            className={cn(
              'relative -mb-px inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-medium transition',
              filter === t.key
                ? 'border-b-2 border-[color:var(--blue)] text-[color:var(--t1)]'
                : 'border-b-2 border-transparent text-[color:var(--t3)] hover:text-[color:var(--t2)]',
            )}>
            {t.label}
            <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
              filter === t.key
                ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)]'
                : 'bg-[color:var(--s3)] text-[color:var(--t3)]')}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-[color:var(--t3)]">Nothing in this filter yet.</p>
      ) : (
        <div className="divide-y divide-[color:var(--line)] overflow-hidden rounded-[10px] border border-[color:var(--line2)]">
          {visible.map((f, i) => {
            const fi = f as { name?: string; type?: SourceFileType | string; page_count?: number; added_at?: string | null; source?: string }
            const meta = fileTypeMeta(fi.type)
            const origin = humanSourcePipeline(fi.source ?? undefined)
            const type = String(fi.type || '').toLowerCase()
            const detail = type === 'call' ? 'CRM recording' : type === 'url' ? 'Website' : 'Document'
            return (
              <div key={`${fi.name || 'src'}-${i}`}
                className="flex items-center gap-3 bg-[color:var(--s2)] px-4 py-3 hover:bg-[color:color-mix(in_oklab,var(--t1)_2%,var(--s2))]">
                <span className="inline-flex w-10 shrink-0 items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold leading-none" style={meta.style}>
                  {meta.label}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">{fi.name || 'Untitled'}</p>
                  <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">
                    {origin ?? detail}{fi.page_count ? ` · ${fi.page_count}p` : ''} · {formatSourceDate(fi.added_at)}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between">
          <button type="button" disabled={safePage <= 0}
            onClick={() => setPage(p => Math.max(0, p - 1))}
            className="rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] disabled:opacity-40">
            Prev
          </button>
          <p className="text-[12px] tabular-nums text-[color:var(--t3)]">{safePage + 1} / {totalPages}</p>
          <button type="button" disabled={safePage >= totalPages - 1}
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            className="rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] disabled:opacity-40">
            Next
          </button>
        </div>
      )}
    </>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Toast — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function ToastStack({ items, onDismiss }: {
  items: { id: string; kind: DnaPageToastKind; text: string }[]
  onDismiss: (id: string) => void
}) {
  return (
    <div className="pointer-events-none fixed bottom-[max(1.5rem,env(safe-area-inset-bottom,0px))] right-[max(1.5rem,env(safe-area-inset-right,0px))] z-[120] flex flex-col gap-2">
      {items.map(t => (
        <div key={t.id} role="status"
          className="pointer-events-auto flex max-w-[min(360px,calc(100vw-2rem))] items-start gap-2.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[13px] text-[color:var(--t1)] shadow-[0_12px_40px_-12px_rgba(0,0,0,0.75)]">
          <span className={t.kind === 'success' ? 'mt-1 size-1.5 shrink-0 rounded-full bg-[#30D158]' : t.kind === 'error' ? 'mt-1 size-1.5 shrink-0 rounded-full bg-[#FF453A]' : 'mt-1 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]'} aria-hidden />
          <p className="min-w-0 flex-1">{t.text}</p>
          <button type="button" onClick={() => onDismiss(t.id)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[color:var(--t3)] hover:bg-[color:var(--s3)]">
            Dismiss
          </button>
        </div>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page — unchanged from your version
// ─────────────────────────────────────────────────────────────────────────────

export function CompanyDnaPageClient() {
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const role = useAuthStore((s) => s.role)
  const workspaceBackHref = defaultAppHomeForRole(role)
  const qc = useQueryClient()

  const [addOpen, setAddOpen]               = useState(false)
  const [addTab, setAddTab]                 = useState<DnaSourceTab>('url')
  const [addFileSubview, setAddFileSubview] = useState<'upload' | 'paste'>('upload')
  const [regenOpen, setRegenOpen]           = useState(false)
  const [regenBusy, setRegenBusy]           = useState(false)
  const [isRefreshing, setIsRefreshing]     = useState(false)
  const [profileReviewOpen, setProfileReviewOpen] = useState(false)
  const [regenMsg, setRegenMsg]             = useState<string | null>(null)
  const searchParams = useSearchParams()
  const [toasts, setToasts] = useState<{ id: string; kind: DnaPageToastKind; text: string }[]>([])

  const pushToast = useCallback((text: string, kind: DnaPageToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setToasts(p => [...p, { id, kind, text }])
    window.setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 6000)
  }, [])

  const dismissToast = useCallback((id: string) => setToasts(p => p.filter(t => t.id !== id)), [])

  const { data: dna, isPending, isError, error } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
    placeholderData: p => p,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  })

  useQuery({
    queryKey: companyDnaQueryKeys.suggestions,
    queryFn: async () => { try { return await loadModuleSuggestions() } catch { return [] as ModuleSuggestion[] } },
    enabled: Boolean(dna),
    staleTime: companyDnaStaleMs,
    refetchOnWindowFocus: true,
  })

  const refresh = useCallback(async () => {
    setIsRefreshing(true)
    await qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all })
    setIsRefreshing(false)
  }, [qc])

  const files = useMemo(
    () => (Array.isArray(dna?.source_files) ? (dna.source_files as Record<string, unknown>[]) : []),
    [dna],
  )
  const savedWebSources = useMemo(() => extractSavedWebSources(files), [files])
  const sourceKinds = useMemo(() => countSourceKinds(files), [files])

  const openSourceModal = (tab: DnaSourceTab = 'url', opts?: { fileSubview?: 'upload' | 'paste' }) => {
    setAddTab(tab); setAddFileSubview(opts?.fileSubview ?? 'upload'); setAddOpen(true)
  }

  const onRegenerate = useCallback(async () => {
    setRegenBusy(true); setRegenMsg(null)
    try {
      const r = await postRegenerateDna()
      if (r.error || !r.data?.job_id) { setRegenMsg(r.error || 'Could not start'); return }
      setRegenMsg('Re-reading sources…')
      for (let i = 0; i < 10; i++) {
        await new Promise(res => setTimeout(res, 800))
        const j = await fetchDnaJob(r.data.job_id)
        const st = String(j.data?.status ?? '')
        setRegenMsg(String(j.data?.step_label ?? 'Working…'))
        if (st === 'complete') { pushToast(`Done — ${Number(j.data?.improvements ?? 0)} improvements`, 'success'); break }
        if (st === 'failed')   { setRegenMsg('Failed'); break }
      }
      void refresh()
    } finally { setRegenBusy(false); setRegenOpen(false); setRegenMsg(null) }
  }, [refresh, pushToast])

  useEffect(() => {
    if (searchParams.get('dna_ready') !== '1' || !dna) return
    const ts = searchParams.get('dna_ts') || '0'
    const key = `sn_dna_ready_ack_${ts}`
    let show = true
    try { if (sessionStorage.getItem(key) === '1') show = false; else sessionStorage.setItem(key, '1') } catch {}
    if (show) pushToast('Your Company DNA is ready.', 'success')
    const qs = new URLSearchParams(searchParams.toString())
    qs.delete('dna_ready'); qs.delete('dna_ts')
    router.replace(`${pathname}${qs.toString() ? `?${qs}` : ''}`, { scroll: false })
  }, [dna, pathname, pushToast, router, searchParams])

  const showBack = pathname !== '/companydna' && pathname !== '/company-dna'

  // ── Loading ──────────────────────────────────────────────────────────────
  if (isPending && !dna) {
    return (
      <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <div className="border-b border-[color:var(--line2)] pb-6">
            <div className="h-3 w-28 animate-pulse rounded bg-[color:color-mix(in_oklab,var(--t1)_10%,var(--s3))]" />
            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-2">
                <div className="h-9 w-64 max-w-full animate-pulse rounded-lg bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))]" />
                <div className="h-4 w-80 max-w-full animate-pulse rounded bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s3))]" />
              </div>
              <div className="flex gap-2">
                <div className="h-9 w-28 animate-pulse rounded-[8px] bg-[color:color-mix(in_oklab,var(--t1)_7%,var(--s3))]" />
                <div className="h-9 w-9 animate-pulse rounded-[8px] bg-[color:color-mix(in_oklab,var(--t1)_6%,var(--s3))]" />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={cn(ENTERPRISE_SURFACE_PANEL, 'h-[118px] animate-pulse px-5 py-4')} />
            ))}
          </div>
          <div className="divide-y divide-[color:var(--line)]">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-40 animate-pulse py-7" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  // ── Error ────────────────────────────────────────────────────────────────
  if (isError || !dna) {
    const msg = error instanceof Error ? error.message : 'Could not load Company DNA.'
    return (
      <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <header className="flex flex-col gap-4 border-b border-[color:var(--line2)] pb-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t2)]">Workspace</p>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">Company DNA</h1>
                <p className="mt-1 max-w-[72ch] text-[13px] leading-relaxed text-[color:var(--t2)]">Complete onboarding to generate your profile.</p>
              </div>
              <GlobalChromeActions />
            </div>
          </header>
          <div className="py-10">
            <p className="text-[13px] text-[color:var(--t2)]">{msg}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setAddOpen(true)}
                className="rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white hover:opacity-90">Add sources</button>
              <button type="button" onClick={() => void qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all })}
                className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-[12px] font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]">Retry</button>
            </div>
          </div>
        </div>
        <AddContentModal open={addOpen} onClose={() => setAddOpen(false)}
          onUpdated={() => { setAddOpen(false); void refresh() }}
          initialTab={addTab} initialFileSubview={addFileSubview} savedWebSources={[]} />
        <ToastStack items={toasts} onDismiss={dismissToast} />
      </div>
    )
  }

  // ── Derived ──────────────────────────────────────────────────────────────
  const hs = dna.health_scores
  const score = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const canBuildModules = score > MODULE_SCORE_MIN

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>

        <DnaPageHeader
          dna={dna}
          score={score}
          isRefreshing={isRefreshing}
          onRefresh={() => void refresh()}
          onPickAddSource={(choice) => {
            if (choice === 'integrations') router.push('/settings/integrations')
            else if (choice === 'file') openSourceModal('file', { fileSubview: 'upload' })
            else openSourceModal('url')
          }}
          onOpenProfileReview={() => setProfileReviewOpen(true)}
          onOpenRegenerate={() => setRegenOpen(true)}
          showBack={showBack}
          onBack={() => router.push(workspaceBackHref)}
          canBuildModules={canBuildModules}
        />

        {regenMsg ? (
          <div className="-mt-3 rounded-[12px] border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s1))] px-4 py-3 text-center text-[12px] text-[color:var(--t2)]">
            {regenMsg}
          </div>
        ) : null}

        {/* Metric strip — unchanged */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <DnaMetricCard
            title="Profile strength"
            value={`${score}%`}
            subtitle={canBuildModules ? 'Ready to generate modules from DNA.' : `Aim above ${MODULE_SCORE_MIN}% to unlock module builder.`}
            icon={Sparkles}
            iconTone="emerald"
          />
          <DnaMetricCard
            title="Sources saved"
            value={String(files.length)}
            subtitle="Total items in your DNA library."
            icon={Database}
            iconTone="blue"
          />
          <DnaMetricCard
            title="Web & URLs"
            value={String(sourceKinds.urls)}
            subtitle="Sites and scraped pages."
            icon={Link2}
            iconTone="violet"
          />
          <DnaMetricCard
            title="Documents"
            value={String(sourceKinds.docs)}
            subtitle="PDFs, decks, and uploads."
            icon={FileText}
            iconTone="amber"
          />
        </section>

        {/* Canvas — borderless doc sections */}
        <DnaCanvas
          dna={dna}
          onConnectCrm={() => router.push('/settings/integrations')}
          onAdd={(tab) => {
            if (tab === 'crm') router.push('/settings/integrations')
            else openSourceModal(tab)
          }}
        />

      </div>

      <AddContentModal
        open={addOpen} initialTab={addTab} initialFileSubview={addFileSubview}
        onClose={() => setAddOpen(false)} savedWebSources={savedWebSources}
        onUpdated={() => void refresh()}
      />
      <DnaProfileReviewModal
        open={profileReviewOpen} onOpenChange={setProfileReviewOpen} dna={dna}
        onAddSources={() => { setProfileReviewOpen(false); openSourceModal('url') }}
      />
      <CompanyDnaPlaybookPanel
        playbook={dna.company_playbook} salesMethodology={dna.sales_methodology}
        onAddUrl={() => openSourceModal('url')}
        onAddFile={() => openSourceModal('file', { fileSubview: 'upload' })}
      />

      {regenOpen && (
        <div className={cn('fixed inset-0 z-[210] flex items-center justify-center p-4', DNA_OVERLAY)}>
          <div className="w-full max-w-md rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)] p-5 shadow-xl">
            <p className="text-[15px] font-semibold text-[color:var(--t1)]">Regenerate profile?</p>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">
              We'll re-read all saved sources and update every section. Existing modules are not affected.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn-ghost text-[12px]" onClick={() => setRegenOpen(false)} disabled={regenBusy}>Cancel</button>
              <button type="button" className="btn-primary text-[12px]" disabled={regenBusy} onClick={() => void onRegenerate()}>
                {regenBusy ? 'Working…' : 'Regenerate'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ToastStack items={toasts} onDismiss={dismissToast} />
    </div>
  )
}