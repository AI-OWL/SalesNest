'use client'

import type { CSSProperties, ComponentType, ReactNode } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState, startTransition } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import {
  ChevronDown,
  ChevronLeft,
  Database,
  DatabaseZap,
  FileText,
  Globe,
  Layers,
  Link2,
  MessageSquare,
  Plug,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { defaultAppHomeForRole } from '@/lib/defaultAppHome'
import { DnaOnboardingSteps } from '@/components/company-dna/DnaOnboardingSteps'
import {
  companyDnaQueryKeys,
  companyDnaSuggestionsQueryOptions,
  companyDnaWorkspaceQueryOptions,
} from '@/lib/companyDnaQuery'
import { fetchRefreshDnaFromCrmStatus, postRefreshDnaFromCrm, deleteDnaSource } from '@/lib/api/companyDna'
import { DNA_ACTION_QUERY_KEY, DNA_FOCUS_QUERY_KEY } from '@/lib/companyDna/dnaGuidance'
import type {
  CompanyDnaWire,
  HealthScores,
  ModuleSuggestion,
  ProfileStrengthDimension,
  SourceFileType,
} from '@/types/companyDna'
import { AddContentModal, extractSavedWebSources, type AnalyzeSuccessDetail } from '@/components/company-dna/AddContentModal'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { CompanyDnaPlaybookPanel } from '@/components/company-dna/CompanyDnaPlaybookPanel'
import { CompanyDnaWorkspaceIntegrations } from '@/components/company-dna/CompanyDnaWorkspaceIntegrations'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import { isStaffRole } from '@/lib/auth/roles'
import { CompanyInformationReviewPanel } from '@/features/company-information/CompanyInformationReviewPanel'
import { useCompanyFieldHealth } from '@/features/company-information/useCompanyFieldHealth'
import { flaggedFieldFromQuery } from '@/features/company-information/fieldFlagging'
import { CompanyDnaEmbeddedLoading } from '@/components/company-dna/CompanyDnaEmbeddedLoading'
import { DnaMetricCard } from '@/components/company-dna/DnaMetricCard'
import { DnaMetricDetailDrawer, type DnaMetricDrawerKind } from '@/components/company-dna/DnaMetricDetailDrawer'
import { buildDnaSourceInventory } from '@/lib/profileStrength/buildDnaSourceInventory'
import { getTeamOnboardingDraft } from '@/lib/teamOnboardingPersistence'
import { DNA_LABEL_UPPER, DNA_PAGE_EYEBROW, DNA_CARD_MUTED } from '@/components/company-dna/companyDnaTokens'
import {
  ENTERPRISE_MAIN_SCROLL_CLASS,
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome'
import type { ModuleProgressInfo } from '@/components/company-dna/dashboard/CompanyDnaDashboardShell'

export { type ModuleProgressInfo }

// ─────────────────────────────────────────────────────────────────────────────
// Constants & types
// ─────────────────────────────────────────────────────────────────────────────

const MODULE_SCORE_MIN = 75
type DnaSourceTab = 'url' | 'file' | 'crm'
type DnaAddSourceChoice = 'url' | 'file' | 'integrations'
type DnaPageToastKind = 'success' | 'info' | 'error'
export type SourceLibraryFilter = 'all' | 'url' | 'document' | 'crm'
const CRM_REFRESH_POLL_INTERVAL_MS = 2500
const CRM_REFRESH_MAX_WAIT_MS = 60000

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

// ─────────────────────────────────────────────────────────────────────────────
// Page header — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function DnaPageHeader({
  dna, score, isRefreshing, onRefresh, onPickAddSource, showBack, onBack, suppressTitle,
}: {
  dna: CompanyDnaWire
  score: number
  isRefreshing: boolean
  onRefresh: () => void
  onPickAddSource: (choice: DnaAddSourceChoice) => void
  showBack: boolean
  onBack: () => void
  suppressTitle?: boolean
}) {
  const barPct = Math.min(100, Math.max(0, score))

  return (
    <header className="flex flex-col gap-3">
      {suppressTitle ? null : <p className={DNA_PAGE_EYEBROW}>Company Information</p>}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          {showBack && !suppressTitle ? (
            <button type="button" onClick={onBack}
              className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
              aria-label="Back">
              <ChevronLeft className="size-4" aria-hidden />
            </button>
          ) : null}
          <div className="min-w-0">
            {suppressTitle ? (
              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)] [hyphens:none]">
                {dna.company_name}
                {dna.industry ? (
                  <>
                    <span className="mx-1.5 text-[color:var(--t3)]" aria-hidden>
                      ·
                    </span>
                    {dna.industry}
                  </>
                ) : null}
              </p>
            ) : (
              <>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
                  Company Information
                </h1>
                <p className="mt-1 max-w-[72ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  {dna.company_name}{dna.industry ? ` · ${dna.industry}` : ''}
                </p>
              </>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button"
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white transition hover:opacity-90">
                <Plus className="size-3.5" aria-hidden />
                Add source
                <ChevronDown className="size-3.5 opacity-90" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end"
              className="min-w-[12.5rem] border border-[color:var(--line2)] bg-[color:var(--s2)] p-1.5 shadow-lg">
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-sn-sm font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('url')}>
                <Link2 className="size-4 text-[color:var(--blue)]" aria-hidden />URL
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-sn-sm font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('file')}>
                <FileText className="size-4 text-[#fbbf24]" aria-hidden />Document upload
              </DropdownMenuItem>
              <DropdownMenuItem
                className="flex cursor-pointer items-center gap-2.5 rounded-md py-2.5 pl-3 pr-3 text-sn-sm font-medium text-[color:var(--t1)] focus:bg-[color:var(--s3)] data-[highlighted]:bg-[color:var(--s3)]"
                onSelect={() => onPickAddSource('integrations')}>
                <Plug className="size-4 text-[#c4a5f5]" aria-hidden />Integrations
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <button type="button" onClick={onRefresh} disabled={isRefreshing}
            className="inline-flex size-9 items-center justify-center rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-50"
            title="Import latest CRM data and refresh Company Information" aria-label="Refresh Company Information">
            <RefreshCw className={cn('size-3.5', isRefreshing && 'animate-spin')} aria-hidden />
          </button>

        </div>
      </div>

      <div className="w-full min-w-0 sm:max-w-xl">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-sn-xs font-medium text-[color:var(--t2)]">
          <span>Profile strength</span>
          <span className="tabular-nums font-semibold text-[color:var(--blue)]">{score}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,var(--s3))] ring-1 ring-[color:var(--line2)]">
          <div className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-700 ease-out"
            style={{ width: `${barPct}%` }} />
        </div>
      </div>
    </header>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// DocSection — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function DocSection({
  title, subtitle, icon: Icon, headerActions, children,
  inCol = false, sectionClassName, prominentHeader = false,
}: {
  title: string
  subtitle?: string
  icon: ComponentType<{ className?: string }>
  headerActions?: ReactNode
  children: ReactNode
  inCol?: boolean
  sectionClassName?: string
  prominentHeader?: boolean
}) {
  return (
    <section className={cn(inCol ? 'p-7' : !sectionClassName && 'py-7 first:pt-0', sectionClassName)}>
      <div className={cn('flex flex-wrap items-start justify-between gap-4', prominentHeader ? 'mb-6' : 'mb-5')}>
        <div className="flex min-w-0 items-start gap-3 sm:items-center sm:gap-3.5">
          <span className={cn(
            'flex shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_22%,transparent)]',
            prominentHeader ? 'size-11 sm:size-12' : 'size-7',
          )}>
            <Icon className={prominentHeader ? 'size-5 sm:size-[22px]' : 'size-3.5'} aria-hidden />
          </span>
          <div className="min-w-0 pt-0.5 sm:pt-0">
            <h2 className={cn('font-semibold tracking-tight text-[color:var(--t1)]', prominentHeader ? 'text-sn-base sm:text-sn-md' : 'text-sn-base')}>
              {title}
            </h2>
          </div>
        </div>
        {headerActions ? (
          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:items-end">{headerActions}</div>
        ) : null}
      </div>
      {children}
    </section>
  )
}

function DocDivider() {
  return <hr className="border-0 border-t border-[color:var(--line)]" aria-hidden />
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared atoms — unchanged
// ─────────────────────────────────────────────────────────────────────────────

function Chip({ children, color = 'default' }: { children: ReactNode; color?: 'default' | 'amber' | 'blue' }) {
  return (
    <span className={cn(
      'inline-flex items-center rounded-full px-2.5 py-1 text-sn-xs font-medium leading-none',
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
      <p className={DNA_LABEL_UPPER}>{label}</p>
      <p className="mt-1 text-sn-base font-semibold text-[color:var(--t1)]">{value}</p>
    </div>
  )
}

function CompetitorCard({ c }: { c: { name: string; intel_score: number; our_differentiator?: string } }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{c.name}</p>
        <span className="text-sn-xs tabular-nums text-[color:var(--t2)]">{c.intel_score}%</span>
      </div>
      <div className="mt-2.5 h-[3px] w-full overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]">
        <div className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
          style={{ width: `${Math.min(100, c.intel_score)}%` }} />
      </div>
      {c.our_differentiator ? (
        <p className="mt-2.5 text-sn-xs leading-snug text-[color:var(--t2)]">
          <span className="font-medium text-[color:var(--t2)]">Our edge · </span>
          {truncate(c.our_differentiator, 90)}
        </p>
      ) : null}
    </div>
  )
}

function ObjectionCard({ o }: { o: { text: string; frequency: string; ai_response?: string } }) {
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sn-sm font-medium leading-snug text-[color:var(--t1)]">{o.text}</p>
        <span className={cn(
          'shrink-0 rounded-full px-2 py-0.5 text-sn-xs font-semibold',
          o.frequency === 'very_common' && 'bg-red-500/10 text-red-400',
          o.frequency === 'common'      && 'bg-amber-500/10 text-amber-400',
          o.frequency === 'occasional'  && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
        )}>
          {o.frequency === 'very_common' ? 'Very common' : o.frequency === 'common' ? 'Common' : 'Occasional'}
        </span>
      </div>
      {o.ai_response ? (
        <p className="mt-2 text-sn-xs leading-snug text-[color:var(--t2)]">{truncate(o.ai_response, 100)}</p>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// REDESIGNED: Source card helpers
// ─────────────────────────────────────────────────────────────────────────────

type SourceKindStyle = {
  iconWrap: string
  iconColor: string
  badgeBg: string
  badgeText: string
  icon: ComponentType<{ className?: string }>
  label: string
}

function getSourceKindStyle(type: string): SourceKindStyle {
  const u = (type || '').toLowerCase()
  if (u === 'url') return {
    iconWrap: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]',
    iconColor: 'text-[color:var(--blue)]',
    badgeBg: 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))]',
    badgeText: 'text-[color:var(--blue)]',
    icon: Globe,
    label: 'URL',
  }
  if (u === 'pdf' || u === 'doc' || u === 'docx') return {
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_12%,var(--s3))]',
    iconColor: 'text-amber-400',
    badgeBg: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_10%,var(--s3))]',
    badgeText: 'text-amber-400',
    icon: FileText,
    label: u === 'pdf' ? 'PDF' : 'Doc',
  }
  if (u === 'call') return {
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(167,139,250)_12%,var(--s3))]',
    iconColor: 'text-violet-400',
    badgeBg: 'bg-[color:color-mix(in_oklab,rgb(167,139,250)_10%,var(--s3))]',
    badgeText: 'text-violet-400',
    icon: MessageSquare,
    label: 'Call',
  }
  return {
    iconWrap: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_12%,var(--s3))]',
    iconColor: 'text-emerald-400',
    badgeBg: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_10%,var(--s3))]',
    badgeText: 'text-emerald-400',
    icon: DatabaseZap,
    label: 'CRM',
  }
}

function isRemovableLibrarySource(file: Record<string, unknown>): boolean {
  const fi = file as { id?: string; type?: string; source?: string }
  const id = String(fi.id ?? '').trim()
  if (!id) return false
  const type = String(fi.type ?? '').toLowerCase()
  const source = String(fi.source ?? '').toLowerCase()
  if (source === 'hubspot' || source === 'salesforce' || type === 'call') return false
  return (
    type === 'url' ||
    source === 'web' ||
    type === 'pdf' ||
    type === 'doc' ||
    type === 'docx' ||
    type === 'text' ||
    source === 'upload'
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// REDESIGNED: SourceCard
// ─────────────────────────────────────────────────────────────────────────────

function SourceCard({
  file,
  onRemove,
  removing,
}: {
  file: Record<string, unknown>
  onRemove?: (sourceId: string) => void
  removing?: boolean
}) {
  const fi = file as {
    id?: string
    name?: string
    type?: SourceFileType | string
    page_count?: number
    added_at?: string | null
    source?: string
  }
  const type = String(fi.type || '').toLowerCase()
  const style = getSourceKindStyle(type)
  const IconComp = style.icon
  const origin = humanSourcePipeline(fi.source ?? undefined)
  const detail = type === 'call' ? 'CRM recording' : type === 'url' ? 'Website' : 'Document'
  const canRemove = Boolean(onRemove && isRemovableLibrarySource(file))
  const sourceId = String(fi.id ?? '').trim()

  return (
    <div
      className={cn(
        ENTERPRISE_SURFACE_PANEL,
        'group relative flex flex-col gap-3 p-4 text-left',
      )}
    >
      {/* Top: icon + badge / remove */}
      <div className="flex items-start justify-between gap-2">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', style.iconWrap)}>
          <IconComp className={cn('size-4', style.iconColor)} aria-hidden />
        </span>
        <div className="flex items-center gap-1.5">
          <span className={cn('rounded-md px-2 py-0.5 text-sn-xs font-semibold uppercase tracking-wide', style.badgeBg, style.badgeText)}>
            {style.label}
          </span>
          {canRemove ? (
            <button
              type="button"
              disabled={removing}
              onClick={(e) => {
                e.stopPropagation()
                if (sourceId) onRemove?.(sourceId)
              }}
              className="flex size-7 items-center justify-center rounded-md text-[color:var(--t3)] transition hover:bg-[color:color-mix(in_oklab,var(--r)_12%,var(--s3))] hover:text-[color:var(--r)] disabled:opacity-40"
              aria-label={`Remove ${fi.name || 'source'}`}
              title="Remove source"
            >
              {removing ? (
                <RefreshCw className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="size-3.5" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      </div>

      {/* Name */}
      <p
        className="truncate text-sn-sm font-medium leading-snug text-[color:var(--t1)]"
        title={fi.name || 'Untitled'}
      >
        {fi.name || 'Untitled'}
      </p>

      {/* Meta */}
      <div className="flex items-center gap-1.5 text-sn-xs text-[color:var(--t2)]">
        <span className="truncate">{origin ?? detail}</span>
        {fi.page_count ? (
          <>
            <span className="shrink-0 opacity-30" aria-hidden>·</span>
            <span className="shrink-0 tabular-nums">{fi.page_count}p</span>
          </>
        ) : null}
        <span className="shrink-0 opacity-30" aria-hidden>·</span>
        <span className="shrink-0">{formatSourceDate(fi.added_at)}</span>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// REDESIGNED: SourcesEmptyState
// ─────────────────────────────────────────────────────────────────────────────

function SourcesEmptyState({
  onAddUrl, onAddFile, onConnectCrm,
}: { onAddUrl: () => void; onAddFile: () => void; onConnectCrm: () => void }) {
  const cards = [
    {
      icon: Link2,
      iconWrap: 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))]',
      iconColor: 'text-[color:var(--blue)]',
      accentLine: 'from-transparent via-[color:var(--blue)] to-transparent',
      label: 'Add a website URL',
      sub: 'Scrape positioning, product language, and competitive intel.',
      action: onAddUrl,
    },
    {
      icon: FileText,
      iconWrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_12%,var(--s3))]',
      iconColor: 'text-amber-400',
      accentLine: 'from-transparent via-amber-400 to-transparent',
      label: 'Upload a document',
      sub: 'Decks, playbooks, battle cards, and objection lists.',
      action: onAddFile,
    },
    {
      icon: Plug,
      iconWrap: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_12%,var(--s3))]',
      iconColor: 'text-emerald-400',
      accentLine: 'from-transparent via-emerald-400 to-transparent',
      label: 'Connect your CRM',
      sub: 'Pull live pipeline context from HubSpot or Salesforce.',
      action: onConnectCrm,
    },
  ]

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {cards.map((c) => {
        const IconComp = c.icon
        return (
          <button
            key={c.label}
            type="button"
            onClick={c.action}
            className={cn(
              ENTERPRISE_SURFACE_PANEL,
              'group relative flex w-full flex-col items-start gap-4 overflow-hidden p-5 text-left',
            )}
          >
            <span
              className={cn('absolute inset-x-0 top-0 h-px bg-gradient-to-r opacity-0 transition-opacity duration-200 group-hover:opacity-100', c.accentLine)}
              aria-hidden
            />
            <span className={cn('flex size-9 items-center justify-center rounded-xl', c.iconWrap)}>
              <IconComp className={cn('size-4', c.iconColor)} aria-hidden />
            </span>
            <div>
              <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{c.label}</p>
              <p className="mt-1.5 text-sn-xs leading-relaxed text-[color:var(--t2)]">{c.sub}</p>
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// REDESIGNED: SourcesList — responsive card grid
// ─────────────────────────────────────────────────────────────────────────────

const SOURCES_PAGE_SIZE = 12

function SourcesList({
  dna, onAddUrl, onAddFile, onConnectCrm, onRemoveSource, removingSourceId,
}: {
  dna: CompanyDnaWire
  onAddUrl: () => void
  onAddFile: () => void
  onConnectCrm: () => void
  onRemoveSource?: (sourceId: string) => void
  removingSourceId?: string | null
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
    { key: 'all',      label: 'All',       count: files.length },
    { key: 'url',      label: 'URLs',      count: sourceKinds.urls },
    { key: 'document', label: 'Documents', count: sourceKinds.docs },
    { key: 'crm',      label: 'CRM',       count: sourceKinds.crm },
  ]

  if (files.length === 0) {
    return <SourcesEmptyState onAddUrl={onAddUrl} onAddFile={onAddFile} onConnectCrm={onConnectCrm} />
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Filter tabs */}
      <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter sources">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={filter === t.key}
            onClick={() => setFilter(t.key)}
            className={cn(
              'inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sn-xs font-medium transition duration-150',
              filter === t.key
                ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            {t.label}
            <span className={cn(
              'rounded-md px-1.5 py-0.5 text-sn-xs font-semibold tabular-nums',
              filter === t.key
                ? 'bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--s3))] text-[color:var(--blue)]'
                : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
            )}>
              {t.count}
            </span>
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="h-px bg-[color:var(--line2)]" aria-hidden />

      {/* Card grid */}
      {filtered.length === 0 ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'border-dashed px-5 py-10 text-center')}>
          <p className="text-sn-sm font-medium text-[color:var(--t1)]">Nothing in this filter yet</p>
          <p className="mx-auto mt-1.5 max-w-sm text-sn-sm text-[color:var(--t2)]">
            Try another tab or add a URL, file, or CRM connection above.
          </p>
        </div>
      ) : (
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}
          aria-label="Source files"
        >
          {visible.map((f, i) => {
            const sid = String((f as { id?: string }).id ?? '')
            return (
              <SourceCard
                key={`${sid || (f as { name?: string }).name || 'src'}-${i}`}
                file={f}
                onRemove={onRemoveSource}
                removing={Boolean(removingSourceId && sid && removingSourceId === sid)}
              />
            )
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[color:var(--line2)] pt-3">
          <button
            type="button"
            disabled={safePage <= 0}
            onClick={() => setPage(p => Math.max(0, p - 1))}
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Prev
          </button>
          <p className="text-sn-xs tabular-nums text-[color:var(--t2)]">
            Page {safePage + 1} of {totalPages}
          </p>
          <button
            type="button"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
            className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-sn-xs font-medium text-[color:var(--t1)] transition hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// REDESIGNED: DnaCanvas
// ─────────────────────────────────────────────────────────────────────────────

function DnaCanvas({
  dna, onAdd, onConnectCrm, onRemoveSource, removingSourceId,
}: {
  dna: CompanyDnaWire
  onAdd: (tab: DnaSourceTab) => void
  onConnectCrm: () => void
  onRemoveSource?: (sourceId: string) => void
  removingSourceId?: string | null
}) {
  return (
    <div id="company-dna-sources" className="mt-10 w-full scroll-mt-24 sm:mt-12">
      <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--line2)] px-6 py-5 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s3))] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]">
              <Database className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="text-sn-base font-semibold tracking-tight text-[color:var(--t1)] [hyphens:none]">
                Sources
              </h2>
              <p className="text-sn-xs leading-relaxed text-[color:var(--t2)] [hyphens:none]">
                Websites, files, and CRM data powering this profile
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAdd('url')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-medium text-[color:var(--t1)] transition hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:bg-[color:var(--s3)] hover:text-[color:var(--blue)]"
            >
              <Link2 className="size-3.5 opacity-70" aria-hidden />
              URL
            </button>
            <button
              type="button"
              onClick={() => onAdd('file')}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-medium text-[color:var(--t1)] transition hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:bg-[color:var(--s3)] hover:text-[color:var(--blue)]"
            >
              <FileText className="size-3.5 opacity-70" aria-hidden />
              Upload
            </button>
            <button
              type="button"
              onClick={onConnectCrm}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-xs font-medium text-[color:var(--t1)] transition hover:border-[color:color-mix(in_oklab,var(--blue)_25%,var(--line2))] hover:bg-[color:var(--s3)] hover:text-[color:var(--blue)]"
            >
              <Plug className="size-3.5 opacity-70" aria-hidden />
              CRM
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-6 py-5 sm:px-7 sm:py-6">
          <SourcesList
            dna={dna}
            onAddUrl={() => onAdd('url')}
            onAddFile={() => onAdd('file')}
            onConnectCrm={onConnectCrm}
            onRemoveSource={onRemoveSource}
            removingSourceId={removingSourceId}
          />
        </div>
      </div>
    </div>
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
          className="pointer-events-auto flex max-w-[min(360px,calc(100vw-2rem))] items-start gap-2.5 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sn-sm text-[color:var(--t1)] shadow-[0_12px_40px_-12px_rgba(0,0,0,0.75)]">
          <span className={
            t.kind === 'success' ? 'mt-1 size-1.5 shrink-0 rounded-full bg-[#30D158]'
            : t.kind === 'error' ? 'mt-1 size-1.5 shrink-0 rounded-full bg-[#FF453A]'
            : 'mt-1 size-1.5 shrink-0 rounded-full bg-[color:var(--blue)]'
          } aria-hidden />
          <p className="min-w-0 flex-1">{t.text}</p>
          <button type="button" onClick={() => onDismiss(t.id)}
            className="shrink-0 rounded-md px-1.5 py-0.5 text-sn-xs font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]">
            Dismiss
          </button>
        </div>
      ))}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main page — unchanged
// ─────────────────────────────────────────────────────────────────────────────

export type CompanyDnaPageClientProps = {
  /** Owner training hub — hide duplicate page title and outer scroll shell. */
  embedded?: boolean
}

export function CompanyDnaPageClient({ embedded = false }: CompanyDnaPageClientProps) {
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const role = useAuthStore((s) => s.role)
  const profile = useAuthStore((s) => s.profile)
  const workspaceBackHref = defaultAppHomeForRole(role)
  const qc = useQueryClient()

  const [addOpen, setAddOpen]               = useState(false)
  const [addTab, setAddTab]                 = useState<DnaSourceTab>('url')
  const [addFileSubview, setAddFileSubview] = useState<'upload' | 'paste'>('upload')
  const [isRefreshing, setIsRefreshing]     = useState(false)
  const [removingSourceId, setRemovingSourceId] = useState<string | null>(null)
  const searchParams = useSearchParams()
  const [toasts, setToasts] = useState<{ id: string; kind: DnaPageToastKind; text: string }[]>([])
  const [metricDrawer, setMetricDrawer] = useState<DnaMetricDrawerKind | null>(null)
  const openGuidedRef = useRef<((dimension?: ProfileStrengthDimension) => void) | null>(null)
  const completeWorkspaceOAuth = useWorkspaceStore((s) => s.completeOAuth)
  const canReviewCompanyInfo = isStaffRole(role)
  const { health: fieldHealth, reload: reloadFieldHealth } = useCompanyFieldHealth(canReviewCompanyInfo)
  const flaggedFieldKey = useMemo(
    () => flaggedFieldFromQuery(searchParams.get('flagged'), Object.keys(fieldHealth?.fields ?? {})),
    [searchParams, fieldHealth],
  )

  const pushToast = useCallback((text: string, kind: DnaPageToastKind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setToasts(p => [...p, { id, kind, text }])
    window.setTimeout(() => setToasts(p => p.filter(t => t.id !== id)), 6000)
  }, [])

  const dismissToast = useCallback((id: string) => setToasts(p => p.filter(t => t.id !== id)), [])

  useEffect(() => {
    const err = searchParams.get('workspace_error')
    if (err) {
      pushToast(`Workspace connection failed: ${decodeURIComponent(err)}`, 'error')
      router.replace('/companydna')
    }
  }, [searchParams, pushToast, router])

  useEffect(() => {
    if (searchParams.get('workspace_callback') !== 'true') return
    const provider = searchParams.get('provider')
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    if (!provider || !code || !state) return

    let cancelled = false
    ;(async () => {
      const token = await useAuthStore.getState().getToken()
      if (!token || cancelled) return
      try {
        await completeWorkspaceOAuth(provider as 'google_drive', code, state, token)
        pushToast('Workspace tool connected.', 'success')
        router.replace('/companydna')
      } catch {
        pushToast('Workspace connection failed.', 'error')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [searchParams, completeWorkspaceOAuth, pushToast, router])

  const handledSourceAction = useRef<string | null>(null)

  useEffect(() => {
    const action = searchParams.get(DNA_ACTION_QUERY_KEY)
    if (action !== 'add_source') {
      handledSourceAction.current = null
      return
    }
    if (handledSourceAction.current === action) return
    handledSourceAction.current = action

    setAddTab('url')
    setAddOpen(true)

    const qs = new URLSearchParams(searchParams.toString())
    qs.delete(DNA_ACTION_QUERY_KEY)
    const hash = typeof window !== 'undefined' ? window.location.hash : ''
    const nextQs = qs.toString()
    router.replace(`${pathname}${nextQs ? `?${nextQs}` : ''}${hash}`, { scroll: false })
  }, [pathname, router, searchParams])

  const { data: dna, isPending, isError, error } = useQuery({
    ...companyDnaWorkspaceQueryOptions(),
    placeholderData: (p) => p,
  })

  useQuery({
    ...companyDnaSuggestionsQueryOptions(Boolean(dna)),
  })

  const syncDnaQueries = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all })
  }, [qc])

  const handleSourceAnalyzed = useCallback(
    (next?: CompanyDnaWire, detail?: AnalyzeSuccessDetail) => {
      const prevScore = Math.round(Number(dna?.health_scores?.overall) || 0)
      if (next) {
        qc.setQueryData(companyDnaQueryKeys.workspace, next)
        const nextScore = Math.round(Number(next.health_scores?.overall) || 0)
        const delta = nextScore - prevScore
        const strengthNote =
          delta > 0
            ? ` Profile strength ${prevScore}% → ${nextScore}%.`
            : delta < 0
              ? ` Profile strength is now ${nextScore}%.`
              : nextScore > 0
                ? ` Profile strength remains ${nextScore}% — answer gap questions to push it higher.`
                : ''
        const headline =
          detail?.kind === 'file'
            ? `Document analysis complete.${strengthNote}${
                detail.sectionDetails?.some((d) => d.applied)
                  ? ' Check Products & Services and Prospects for updates.'
                  : ''
              }`
            : detail?.kind === 'paste'
              ? `Notes saved to Company Information.${strengthNote}`
              : `Website analysis complete.${strengthNote}`
        pushToast(headline, 'success')
      } else {
        pushToast('Source saved. Refreshing Company Information…', 'success')
      }
      void syncDnaQueries()
    },
    [dna?.health_scores?.overall, pushToast, qc, syncDnaQueries],
  )

  const handleRemoveSource = useCallback(
    async (sourceId: string) => {
      const id = sourceId.trim()
      if (!id || removingSourceId) return
      setRemovingSourceId(id)
      try {
        const r = await deleteDnaSource(id)
        if (r.error || !r.data) {
          pushToast(r.error || 'Could not remove that source.', 'error')
          return
        }
        qc.setQueryData(companyDnaQueryKeys.workspace, r.data)
        pushToast('Source removed from Company Information.', 'success')
        await syncDnaQueries()
      } catch (e) {
        pushToast(e instanceof Error ? e.message : 'Could not remove that source.', 'error')
      } finally {
        setRemovingSourceId(null)
      }
    },
    [pushToast, qc, removingSourceId, syncDnaQueries],
  )

  const refreshFromCrm = useCallback(async () => {
    setIsRefreshing(true)
    try {
      const kickoff = await postRefreshDnaFromCrm(90)
      if (kickoff.error) {
        pushToast(kickoff.error, 'error')
      } else {
        pushToast('CRM import started. Refreshing Company Information…', 'info')
        const startedAt = Date.now()
        while (Date.now() - startedAt < CRM_REFRESH_MAX_WAIT_MS) {
          await delay(CRM_REFRESH_POLL_INTERVAL_MS)
          const status = await fetchRefreshDnaFromCrmStatus()
          if (status.error) break
          if (status.data?.status === 'failed') {
            pushToast(status.data.error || 'CRM refresh failed.', 'error')
            break
          }
          if (status.data?.status === 'complete') {
            pushToast('CRM import complete. Company Information updated.', 'success')
            break
          }
        }
      }
      await syncDnaQueries()
      try {
        await useAuthStore.getState().fetchProfile()
      } catch {
        /* best effort */
      }
    } finally {
      setIsRefreshing(false)
    }
  }, [pushToast, syncDnaQueries])

  const files = useMemo(
    () => (Array.isArray(dna?.source_files) ? (dna.source_files as Record<string, unknown>[]) : []),
    [dna],
  )
  const teamDraft = useMemo(
    () => getTeamOnboardingDraft(profile) ?? {},
    [profile],
  )
  const sourceInventory = useMemo(
    () => (dna ? buildDnaSourceInventory(dna, teamDraft) : null),
    [dna, teamDraft],
  )
  const savedWebSources = useMemo(() => extractSavedWebSources(files), [files])

  const openSourceModal = useCallback((tab: DnaSourceTab = 'url', opts?: { fileSubview?: 'upload' | 'paste' }) => {
    setAddTab(tab)
    setAddFileSubview(opts?.fileSubview ?? 'upload')
    setAddOpen(true)
  }, [])

  const registerGuidedOpen = useCallback((fn: ((dimension?: ProfileStrengthDimension) => void) | null) => {
    openGuidedRef.current = fn
  }, [])

  const openMetricDrawer = useCallback((kind: DnaMetricDrawerKind) => {
    startTransition(() => setMetricDrawer(kind))
  }, [])

  const drawerSourceActions = useMemo(
    () => ({
      onAddDocument: () => openSourceModal('file', { fileSubview: 'upload' }),
      onAddWebsite: () => openSourceModal('url'),
      onConnectCrm: () => router.push('/settings/integrations?from=/companydna'),
    }),
    [openSourceModal, router],
  )

  useEffect(() => {
    if (!dna) return
    const hash = typeof window !== 'undefined' ? window.location.hash.slice(1) : ''
    if (!hash.startsWith('company-dna-')) return
    const el = document.getElementById(hash)
    if (!el) return
    const t = window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, searchParams.get(DNA_FOCUS_QUERY_KEY) ? 280 : 120)
    return () => window.clearTimeout(t)
  }, [dna, searchParams])

  useEffect(() => {
    if (searchParams.get('dna_ready') !== '1' || !dna) return
    const ts = searchParams.get('dna_ts') || '0'
    const key = `sn_dna_ready_ack_${ts}`
    let show = true
    try { if (sessionStorage.getItem(key) === '1') show = false; else sessionStorage.setItem(key, '1') } catch {}
    if (show) pushToast('Your Company Information is ready.', 'success')
    const qs = new URLSearchParams(searchParams.toString())
    qs.delete('dna_ready'); qs.delete('dna_ts')
    router.replace(`${pathname}${qs.toString() ? `?${qs}` : ''}`, { scroll: false })
  }, [dna, pathname, pushToast, router, searchParams])

  const showBack = !embedded && pathname !== '/companydna' && pathname !== '/company-dna'

  if (isPending && !dna) return <CompanyDnaEmbeddedLoading />

  if (isError || !dna) {
    const msg = error instanceof Error ? error.message : 'Could not load Company Information.'
    return (
      <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={ENTERPRISE_MAIN_SCROLL_CLASS}>
          <header className="flex flex-col gap-3">
            <p className={DNA_PAGE_EYEBROW}>Company Information</p>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">Company Information</h1>
                <p className="mt-1 max-w-[72ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">Complete onboarding to generate your profile.</p>
              </div>
            </div>
          </header>
          <div className="py-10">
            <p className="text-sn-sm text-[color:var(--t2)]">{msg}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setAddOpen(true)}
                className="rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-sn-xs font-semibold text-white hover:opacity-90">
                Add sources
              </button>
              <button type="button" onClick={() => void refreshFromCrm()}
                className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2 text-sn-xs font-semibold text-[color:var(--t1)] hover:bg-[color:var(--s3)]">
                Retry
              </button>
            </div>
          </div>
        </div>
        <AddContentModal open={addOpen} onClose={() => setAddOpen(false)}
          onUpdated={(next, detail) => {
            handleSourceAnalyzed(next, detail)
          }}
          initialTab={addTab} initialFileSubview={addFileSubview} savedWebSources={[]} />
        <ToastStack items={toasts} onDismiss={dismissToast} />
      </div>
    )
  }

  const hs = dna.health_scores
  const score = Math.min(100, Math.max(0, Math.round(Number(hs.overall) || 0)))
  const canBuildModules = score >= MODULE_SCORE_MIN

  const scrollClass = embedded
    ? 'flex w-full min-w-0 flex-col gap-8 [hyphens:none]'
    : cn(ENTERPRISE_MAIN_SCROLL_CLASS, '[hyphens:none]')

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY, '[hyphens:none]')}>
      <div className={scrollClass}>

        <DnaPageHeader
          dna={dna}
          score={score}
          isRefreshing={isRefreshing}
          onRefresh={() => void refreshFromCrm()}
          onPickAddSource={(choice) => {
            if (choice === 'integrations') {
              const from = embedded ? '/owner/training?area=dna' : '/companydna'
              router.push(`/settings/integrations?from=${encodeURIComponent(from)}`)
            } else if (choice === 'file') openSourceModal('file', { fileSubview: 'upload' })
            else openSourceModal('url')
          }}
          showBack={showBack}
          onBack={() => router.push(workspaceBackHref)}
          suppressTitle={embedded}
        />

        <section aria-label="Key metrics" className="shrink-0">
          <div className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
            <DnaMetricCard
              title="Profile strength"
              value={`${score}%`}
              subtitle={canBuildModules ? 'Ready to train' : `Need ${MODULE_SCORE_MIN}% to train`}
              icon={TrendingUp}
              iconTone="sky"
              onClick={() => openMetricDrawer('profile-strength')}
              progress={score}
            />
            <DnaMetricCard
              title="Sources saved"
              value={String(sourceInventory?.counts.total ?? 0)}
              subtitle={
                sourceInventory
                  ? `${sourceInventory.counts.urls} web · ${sourceInventory.counts.docs} docs`
                  : 'All evidence'
              }
              icon={Database}
              iconTone="blue"
              onClick={() => openMetricDrawer('sources')}
            />
            <DnaMetricCard
              title="Web & URLs"
              value={String(sourceInventory?.counts.urls ?? 0)}
              subtitle="Sites linked"
              icon={Link2}
              iconTone="violet"
              onClick={() => openMetricDrawer('urls')}
            />
            <DnaMetricCard
              title="Documents"
              value={String(sourceInventory?.counts.docs ?? 0)}
              subtitle="Files uploaded"
              icon={FileText}
              iconTone="amber"
              onClick={() => openMetricDrawer('documents')}
            />
          </div>
        </section>

        {canReviewCompanyInfo ? (
          <CompanyInformationReviewPanel
            health={fieldHealth}
            onboardingData={(profile as { onboarding_data?: Record<string, unknown> } | null)?.onboarding_data}
            highlightFieldKey={flaggedFieldKey}
            onChanged={() => {
              void reloadFieldHealth()
              void syncDnaQueries()
            }}
          />
        ) : null}

        <DnaOnboardingSteps
          profile={profile as Record<string, unknown> | null | undefined}
          fieldHealth={fieldHealth}
          onFieldFlagged={() => void reloadFieldHealth()}
          dna={dna}
          dnaLastUpdatedAt={dna.last_updated_at}
          dnaSourceFiles={files}
          drawerSourceActions={drawerSourceActions}
          onNotify={(text, kind = 'info') => pushToast(text, kind)}
          onDnaUpdated={() => void syncDnaQueries()}
          onAddSource={() => openSourceModal('url')}
          onRegisterGuidedOpen={registerGuidedOpen}
        />

        <CompanyDnaWorkspaceIntegrations />

        <DnaCanvas
          dna={dna}
          onConnectCrm={() => router.push('/settings/integrations?from=/companydna')}
          onAdd={(tab) => {
            if (tab === 'crm') router.push('/settings/integrations?from=/companydna')
            else openSourceModal(tab)
          }}
          onRemoveSource={(id) => void handleRemoveSource(id)}
          removingSourceId={removingSourceId}
        />

      </div>

      <AddContentModal
        open={addOpen} initialTab={addTab} initialFileSubview={addFileSubview}
        onClose={() => setAddOpen(false)} savedWebSources={savedWebSources}
        onUpdated={handleSourceAnalyzed}
      />
      <CompanyDnaPlaybookPanel
        playbook={dna.company_playbook} salesMethodology={dna.sales_methodology}
        onAddUrl={() => openSourceModal('url')}
        onAddFile={() => openSourceModal('file', { fileSubview: 'upload' })}
      />

      <ToastStack items={toasts} onDismiss={dismissToast} />

      {metricDrawer && sourceInventory ? (
        <DnaMetricDetailDrawer
          kind={metricDrawer}
          dna={dna}
          inventory={sourceInventory}
          onClose={() => setMetricDrawer(null)}
          onAddSource={() => {
            if (metricDrawer === 'documents') openSourceModal('file', { fileSubview: 'upload' })
            else openSourceModal('url')
          }}
          onStartGuided={() => openGuidedRef.current?.()}
          onRemoveSource={(id) => void handleRemoveSource(id)}
          removingSourceId={removingSourceId}
        />
      ) : null}
    </div>
  )
}