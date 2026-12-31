'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, ChevronDown, Database, Globe, Info, PenLine, Phone, Plug, Plus, Upload, X } from 'lucide-react'
import { ENTERPRISE_MAIN_SCROLL_CLASS, ENTERPRISE_PAGE_TYPOGRAPHY } from '@/components/layout/enterprisePageChrome'
import { EDGE, FOCUS_RING, PRIMARY_BTN, QUIET_BTN } from '@/components/overview/huddleUi'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { CompanyInformationReviewPanel } from '@/features/company-information/CompanyInformationReviewPanel'
import { flaggedFieldFromQuery } from '@/features/company-information/fieldFlagging'
import { useCompanyFieldHealth } from '@/features/company-information/useCompanyFieldHealth'
import { addDnaUrl, deleteDnaSource } from '@/lib/api/companyDna'
import { isStaffRole } from '@/lib/auth/roles'
import { DNA_ACTION_QUERY_KEY, DNA_READY_OVERALL_PCT } from '@/lib/companyDna/dnaGuidance'
import { companyDnaQueryKeys, companyDnaWorkspaceQueryOptions } from '@/lib/companyDnaQuery'
import { buildDnaSourceInventory } from '@/lib/profileStrength/buildDnaSourceInventory'
import { getTeamOnboardingDraft } from '@/lib/teamOnboardingPersistence'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import type { CompanyDnaWire, ProfileStrengthDimension } from '@/types/companyDna'
import { AddContentModal, extractSavedWebSources, type AnalyzeSuccessDetail } from './AddContentModal'
import { DnaOnboardingSteps } from './DnaOnboardingSteps'
import { ago, buildSourceRows, DNA_TAB_PARAM, latest, resolveDnaTab, type DnaTab } from './dnaSections'
import { DnaSourcesTab } from './DnaSourcesTab'
import { DnaToolsTab } from './DnaToolsTab'
import { BTN, CARD, ICON_BTN, MENU, MENU_ITEM, MUTED, Skeleton, T2, toneClass, toolName, type Tone } from './dnaUi'
import { useDnaTools, type Notify } from './useDnaTools'

type Toast = { id: number; kind: NonNullable<Parameters<Notify>[1]>; text: string }
type AddKind = 'url' | 'file' | 'paste'

const ADD_OPTIONS = [
  { id: 'url', icon: Globe, label: 'Website', hint: 'Read a public page' },
  { id: 'file', icon: Upload, label: 'Upload document', hint: 'PDF and Word playbooks or decks' },
  { id: 'paste', icon: PenLine, label: 'Paste notes', hint: 'Add text you already have' },
  { id: 'tools', icon: Plug, label: 'Connect a tool', hint: 'CRM and workspace apps' },
] as const

const TOAST_ICON = {
  success: <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[color:var(--g)]" aria-hidden />,
  error: <AlertCircle className="mt-0.5 size-4 shrink-0 text-[color:var(--r)]" aria-hidden />,
  info: <Info className="mt-0.5 size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />,
}

function Toasts({ items, onDismiss }: { items: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-6 left-1/2 z-[600] flex -translate-x-1/2 flex-col gap-2">
      {items.map((t) => (
        <div key={t.id} role={t.kind === 'error' ? 'alert' : 'status'} className={cn('pointer-events-auto flex w-[min(360px,calc(100vw-2rem))] items-start gap-2.5 rounded-xl border bg-[color:var(--s2)] py-3 pl-4 pr-2 text-[13px] text-[color:var(--t1)] shadow-lg', EDGE)}>
          {TOAST_ICON[t.kind]}
          <p className="min-w-0 flex-1">{t.text}</p>
          <button type="button" onClick={() => onDismiss(t.id)} aria-label="Dismiss" className={cn(ICON_BTN, '-my-1 size-7')}><X className="size-3.5" aria-hidden /></button>
        </div>
      ))}
    </div>
  )
}

const healthTone = (n: number): Tone => (n >= DNA_READY_OVERALL_PCT ? 'green' : 'amber')

export type CompanyDnaPageClientProps = {
  /** Owner training hub — hide duplicate page title and outer scroll shell. */
  embedded?: boolean
}

export function CompanyDnaPageClient({ embedded = false }: CompanyDnaPageClientProps) {
  const router = useRouter()
  const pathname = usePathname() || '/companydna'
  const searchParams = useSearchParams()
  const role = useAuthStore((s) => s.role)
  const profile = useAuthStore((s) => s.profile)
  const qc = useQueryClient()
  const reduceMotion = useReducedMotion()

  const [tab, setTab] = useState<DnaTab>(() => resolveDnaTab(searchParams))
  const [addOpen, setAddOpen] = useState(false)
  const [adding, setAddKind] = useState<AddKind>('url')
  const setAdding = useCallback((k: AddKind) => { setAddKind(k); setAddOpen(true) }, [])
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [syncingUrl, setSyncingUrl] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastId = useRef(0)
  const openGuided = useRef<((d?: ProfileStrengthDimension) => void) | null>(null)

  const dismiss = useCallback((id: number) => setToasts((p) => p.filter((t) => t.id !== id)), [])
  const notify = useCallback<Notify>((text, kind = 'info') => {
    const id = ++toastId.current
    setToasts((p) => [...p.slice(-2), { id, kind, text }])
    window.setTimeout(() => dismiss(id), 6000)
  }, [dismiss])

  const base = embedded ? `${pathname}?area=dna` : pathname
  const tabHref = useCallback((t: DnaTab) => (t === 'knowledge' ? base : `${base}${base.includes('?') ? '&' : '?'}${DNA_TAB_PARAM}=${t}`), [base])
  const selectTab = useCallback((t: DnaTab) => {
    setTab(t)
    router.replace(tabHref(t), { scroll: false })
  }, [router, tabHref])

  // Follow links that arrive while the page is open, and legacy #anchors.
  const urlTab = searchParams.get(DNA_TAB_PARAM)
  useEffect(() => {
    const fromHash = () => {
      const hash = window.location.hash.slice(1)
      if (hash.startsWith('company-dna-')) setTab(resolveDnaTab(new URLSearchParams(), hash))
    }
    if (urlTab) setTab(resolveDnaTab(new URLSearchParams({ [DNA_TAB_PARAM]: urlTab })))
    else fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [urlTab])

  const { data: dna, isPending, error, refetch } = useQuery({
    ...companyDnaWorkspaceQueryOptions(),
    placeholderData: (p) => p,
    // Background syncs can change this while the page is open or cached.
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    refetchInterval: (q) => (q.state.data?.crm_refresh_status === 'pending' ? 5_000 : 120_000),
  })
  const refreshDna = useCallback(() => qc.invalidateQueries({ queryKey: companyDnaQueryKeys.all }), [qc])
  const storeDna = useCallback((next: CompanyDnaWire) => {
    qc.setQueryData(companyDnaQueryKeys.workspace, next)
    void refreshDna()
  }, [qc, refreshDna])

  const toolsHref = tabHref('tools')
  const tools = useDnaTools({ returnTo: toolsHref, notify, onDnaChanged: refreshDna, onOAuthDone: () => selectTab('tools') })

  const canReview = isStaffRole(role)
  const { health: fieldHealth, reload: reloadFieldHealth } = useCompanyFieldHealth(canReview)
  const flaggedFieldKey = useMemo(() => flaggedFieldFromQuery(searchParams.get('flagged'), Object.keys(fieldHealth?.fields ?? {})), [searchParams, fieldHealth])

  const handled = useRef<string | null>(null)
  useEffect(() => {
    const qs = new URLSearchParams(searchParams.toString())
    const key = qs.toString()
    if (handled.current === key) return
    let dirty = false
    if (qs.get(DNA_ACTION_QUERY_KEY) === 'add_source') {
      setAdding('url')
      qs.delete(DNA_ACTION_QUERY_KEY)
      dirty = true
    }
    if (dna && qs.get('dna_ready') === '1') {
      notify('Your Company DNA is ready.', 'success')
      qs.delete('dna_ready')
      qs.delete('dna_ts')
      dirty = true
    }
    if (!dirty) return
    handled.current = key
    router.replace(`${pathname}${qs.toString() ? `?${qs}` : ''}${window.location.hash}`, { scroll: false })
  }, [dna, notify, pathname, router, searchParams, setAdding])

  const hasDna = Boolean(dna)
  useEffect(() => {
    const hash = window.location.hash.slice(1)
    if (!hasDna || !hash.startsWith('company-dna-')) return
    const t = window.setTimeout(() => document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250)
    return () => window.clearTimeout(t)
  }, [hasDna])

  const files = useMemo(() => (Array.isArray(dna?.source_files) ? dna.source_files : []), [dna])
  const savedWebSources = useMemo(() => extractSavedWebSources(files), [files])
  const inventory = useMemo(() => (dna ? buildDnaSourceInventory(dna, getTeamOnboardingDraft(profile) ?? {}).items : []), [dna, profile])
  const rows = useMemo(() => buildSourceRows(inventory, tools.tools, toolName), [inventory, tools.tools])

  const drawerActions = useMemo(() => ({
    onAddDocument: () => setAdding('file'),
    onAddWebsite: () => setAdding('url'),
    onConnectCrm: () => selectTab('tools'),
  }), [selectTab, setAdding])
  const registerGuided = useCallback((fn: ((d?: ProfileStrengthDimension) => void) | null) => { openGuided.current = fn }, [])

  const health = Math.round(Number(dna?.health_scores?.overall) || 0)
  const onAdded = (next?: CompanyDnaWire, detail?: AnalyzeSuccessDetail) => {
    const gain = next ? Math.round(Number(next.health_scores?.overall) || 0) - health : 0
    const what = detail?.kind === 'file' ? 'Document added' : detail?.kind === 'paste' ? 'Notes saved' : 'Website added'
    notify(gain > 0 ? `${what}. Health is up ${gain}%.` : `${what} to Company DNA.`, 'success')
    if (next) storeDna(next)
    else void refreshDna()
  }

  const removeSource = async (id: string) => {
    setRemovingId(id)
    const r = await deleteDnaSource(id).catch(() => ({ data: null, error: null }))
    setRemovingId(null)
    if (r.error || !r.data) return notify(r.error || "Couldn't remove that source.", 'error')
    storeDna(r.data)
    notify('Source removed.', 'success')
  }
  const syncUrl = async (url: string) => {
    setSyncingUrl(url)
    const r = await addDnaUrl(url).catch(() => ({ data: null, error: null }))
    setSyncingUrl(null)
    if (r.error || !r.data) return notify(r.error || "Couldn't read that website.", 'error')
    storeDna(r.data)
    notify('Website synced.', 'success')
  }

  const modal = (
    <AddContentModal
      open={addOpen} onClose={() => setAddOpen(false)} onUpdated={onAdded} savedWebSources={savedWebSources}
      initialTab={adding === 'url' ? 'url' : 'file'} initialFileSubview={adding === 'paste' ? 'paste' : 'upload'}
    />
  )
  const shell = cn(embedded ? 'flex w-full min-w-0 flex-col' : ENTERPRISE_MAIN_SCROLL_CLASS, 'gap-5 sm:gap-5 lg:gap-5 [hyphens:none]')

  if (!dna) {
    return (
      <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
        <div className={shell}>
          {isPending ? (
            <div role="status" aria-label="Loading Company DNA" className="flex flex-col gap-5">
              <Skeleton className="h-14 w-72 max-w-full" />
              <Skeleton className="h-8 w-96 max-w-full" />
              <div className="grid gap-4 lg:grid-cols-2">
                {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-52 rounded-[14px]" />)}
              </div>
            </div>
          ) : (
            <div className={cn(CARD, 'items-center px-6 py-12 text-center')}>
              <AlertCircle className="size-6 text-[color:var(--r)]" aria-hidden />
              <h1 className="mt-3 text-[17px] font-semibold">Couldn&apos;t load Company DNA</h1>
              <p className={cn('mt-1 max-w-md text-[13px]', T2)}>{error instanceof Error ? error.message : 'Check your connection and try again.'}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" className={PRIMARY_BTN} onClick={() => void refetch()}>Try again</button>
                <button type="button" className={BTN} onClick={() => setAdding('url')}>Add a website</button>
                <button type="button" className={BTN} disabled={tools.crmSyncing} onClick={() => void tools.syncCrm()}>{tools.crmSyncing ? 'Importing…' : 'Import from CRM'}</button>
              </div>
            </div>
          )}
        </div>
        {modal}
        <Toasts items={toasts} onDismiss={dismiss} />
      </div>
    )
  }

  const connected = tools.tools.filter((t) => t.connected)
  const failing = connected.filter((t) => t.error).length
  const lastSync = ago(latest(connected.map((t) => t.lastSyncAt)))
  const updated = ago(dna.last_updated_at)
  const freshness = tools.crmSyncing ? 'Syncing…' : lastSync ? `Synced ${lastSync}` : updated ? `Updated ${updated}` : null
  const tone = toneClass(healthTone(health))
  const canGuide = health < 100

  const tabs: { id: DnaTab; label: string; icon: typeof BookOpen; count?: number; alert?: boolean }[] = [
    { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
    { id: 'sources', label: 'Sources & Sync', icon: Database, count: rows.length },
    { id: 'tools', label: 'Tools', icon: Plug, count: connected.length, alert: failing > 0 },
  ]
  const onTabKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = tabs[(tabs.findIndex((t) => t.id === tab) + step + tabs.length) % tabs.length].id
    selectTab(next)
    document.getElementById(`dna-tab-${next}`)?.focus()
  }

  return (
    <div className={cn('w-full bg-[color:var(--bg)]', ENTERPRISE_PAGE_TYPOGRAPHY)}>
      <div className={shell}>
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              {embedded
                ? <h2 className="text-[18px] font-semibold tracking-[-0.01em]">{dna.company_name || 'Company DNA'}</h2>
                : <h1 className="sn-page-title text-[color:var(--t1)]">Company DNA</h1>}
              <button
                type="button"
                disabled={!canGuide}
                title={canGuide ? 'How complete your Company DNA is. Click to improve it.' : 'Your Company DNA is complete.'}
                onClick={() => { selectTab('knowledge'); openGuided.current?.() }}
                className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-medium tabular-nums transition-[filter] enabled:hover:brightness-95 dark:enabled:hover:brightness-125', tone.pill, FOCUS_RING)}
              >
                <span aria-hidden className={cn('size-1.5 rounded-full', tone.dot)} />
                Health {health}%{freshness ? <span className="font-normal opacity-80">· {freshness}</span> : null}
              </button>
            </div>
            <p className={cn('mt-1.5 text-[13.5px]', T2)}>
              What Hatch knows about {!embedded && dna.company_name ? dna.company_name : 'your company'}, used in courses and voice roleplays.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/training" className={cn(QUIET_BTN, 'group h-9 bg-[color:var(--s2)] px-3.5')}>
              <Phone className="size-3.5" aria-hidden />Test in Roleplay
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className={cn(PRIMARY_BTN, 'h-9 px-3.5')}>
                  <Plus className="size-4" aria-hidden />Add Knowledge<ChevronDown className="size-3.5 opacity-80" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={cn(MENU, 'w-64')}>
                {ADD_OPTIONS.map((o) => (
                  <DropdownMenuItem key={o.id} className={MENU_ITEM} onSelect={() => (o.id === 'tools' ? selectTab('tools') : setAdding(o.id))}>
                    <o.icon className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
                    <span>
                      <span className="block font-medium">{o.label}</span>
                      <span className={cn('block text-[12px]', MUTED)}>{o.hint}</span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <div role="tablist" aria-label="Company DNA sections" onKeyDown={onTabKey} className={cn('flex gap-4 overflow-x-auto sm:gap-6 overflow-y-hidden border-b [scrollbar-width:none]', EDGE)}>
          {tabs.map((t) => {
            const on = tab === t.id
            return (
              <button
                key={t.id} id={`dna-tab-${t.id}`} type="button" role="tab" aria-selected={on} aria-controls={`dna-panel-${t.id}`} tabIndex={on ? 0 : -1}
                onClick={() => selectTab(t.id)}
                className={cn('group relative inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-md px-0.5 pb-3 pt-1 text-[13px] sm:gap-2 sm:text-[14px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--blue)]',
                  on ? 'text-[color:var(--t1)]' : cn(MUTED, 'hover:text-[color:var(--t1)]'))}
              >
                <t.icon className={cn('hidden size-4 sm:block', on && 'text-[color:var(--blue)]')} aria-hidden />
                {t.label}
                {t.count ? <span className={cn('rounded-full px-1.5 text-[11.5px] tabular-nums', on ? toneClass('blue').pill : 'bg-[color:color-mix(in_oklab,var(--t1)_7%,transparent)]')}>{t.count}</span> : null}
                {t.alert ? <span className="size-1.5 rounded-full bg-[color:var(--r)]"><span className="sr-only">needs attention</span></span> : null}
                {on
                  ? <motion.span layoutId="dna-tab-indicator" aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[color:var(--blue)]" transition={reduceMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }} />
                  : <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-transparent transition-colors group-hover:bg-[color:color-mix(in_oklab,var(--t1)_15%,transparent)]" />}
              </button>
            )
          })}
        </div>

        {/* Stays mounted so the guided flow and draft state survive tab switches. */}
        <div id="dna-panel-knowledge" role="tabpanel" aria-labelledby="dna-tab-knowledge" hidden={tab !== 'knowledge'}>
          <div className="flex flex-col gap-4 [&>div:empty]:hidden">
            {canReview ? (
              <CompanyInformationReviewPanel
                health={fieldHealth}
                onboardingData={(profile as { onboarding_data?: Record<string, unknown> } | null)?.onboarding_data}
                highlightFieldKey={flaggedFieldKey}
                onChanged={() => { void reloadFieldHealth(); void refreshDna() }}
              />
            ) : null}
            <DnaOnboardingSteps
              profile={profile as Record<string, unknown> | null | undefined}
              fieldHealth={fieldHealth} onFieldFlagged={() => void reloadFieldHealth()}
              dna={dna} dnaLastUpdatedAt={dna.last_updated_at} dnaSourceFiles={files}
              drawerSourceActions={drawerActions} onNotify={notify}
              onDnaUpdated={() => void refreshDna()} onRegisterGuidedOpen={registerGuided}
            />
          </div>
        </div>
        {tab !== 'knowledge' ? (
          <motion.div
            key={tab} id={`dna-panel-${tab}`} role="tabpanel" aria-labelledby={`dna-tab-${tab}`}
            initial={reduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            {tab === 'sources' ? (
              <DnaSourcesTab rows={rows} api={tools} syncingUrl={syncingUrl} removingId={removingId}
                onSyncUrl={(u) => void syncUrl(u)} onRemove={(id) => void removeSource(id)} onAdd={setAdding} onOpenTools={() => selectTab('tools')} />
            ) : <DnaToolsTab api={tools} notify={notify} returnTo={toolsHref} />}
          </motion.div>
        ) : null}
      </div>
      {modal}
      <Toasts items={toasts} onDismiss={dismiss} />
    </div>
  )
}
