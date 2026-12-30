'use client'

import { useState } from 'react'
import { Database, ExternalLink, Eye, FileText, Globe, MoreHorizontal, Plug, Trash2, Upload } from 'lucide-react'
import { DIALOG_SHELL, DIALOG_TITLE, DIVIDER, EDGE, FOCUS_RING, Pager, RED_TEXT } from '@/components/overview/huddleUi'
import { ConfirmModal } from '@/components/shared/ConfirmModal'
import { OVERVIEW_PILL } from '@/components/workspace/AdminOverviewKpis'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { ago, every, prettyUrl, type DnaSourceRow } from './dnaSections'
import { BTN, CARD, CARD_HOVER, FILL, ICON_BTN, IconTile, MENU, MENU_ITEM, MUTED, Status, SyncButton, T2, ToolLogo, ToolStatus } from './dnaUi'
import type { DnaTools } from './useDnaTools'

const PAGE = 10
const COLS = 'md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(0,0.8fr)_minmax(0,1.5fr)_minmax(0,1.3fr)_9.5rem] md:items-center md:gap-4'
const FILTERS = [['all', 'All'], ['url', 'Websites'], ['document', 'Documents'], ['crm', 'CRM']] as const
const href = (u: string) => (/^https?:\/\//i.test(u) ? u : `https://${u}`)

function RowStatus({ row, busy }: { row: DnaSourceRow; busy: boolean }) {
  if (row.tool) {
    return (
      <div className="flex flex-col">
        <ToolStatus tool={row.tool} />
        {row.tool.canAutoSync ? <span className={cn('pl-3 text-[12px]', MUTED)}>{row.tool.autoSync ? `Auto-sync ${every(row.tool.frequency)}` : 'Auto-sync off'}</span> : null}
      </div>
    )
  }
  if (busy) return <Status tone="blue">Syncing…</Status>
  if (row.kind === 'crm') return <Status tone="neutral">Imported earlier</Status>
  const when = ago(row.at)
  const title = row.at ? new Date(row.at).toLocaleString() : undefined
  if (!when) return <Status tone="green">{row.fromOnboarding ? 'Added at setup' : 'Saved'}</Status>
  return <Status tone="green" title={title}>{row.kind === 'url' ? 'Synced' : 'Added'} {when}</Status>
}

export function DnaSourcesTab({ rows, api, syncingUrl, removingId, onSyncUrl, onRemove, onAdd, onOpenTools }: {
  rows: DnaSourceRow[]
  api: DnaTools
  syncingUrl: string | null
  removingId: string | null
  onSyncUrl: (url: string) => void
  onRemove: (id: string) => void
  onAdd: (kind: 'url' | 'file') => void
  onOpenTools: () => void
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all')
  const [page, setPage] = useState(0)
  const [removing, setRemoving] = useState<DnaSourceRow | null>(null)
  const [preview, setPreview] = useState<DnaSourceRow | null>(null)

  if (rows.length === 0) {
    const options = [
      { icon: Globe, title: 'Add a website', text: 'Pull in your company and product details from a public page.', go: () => onAdd('url') },
      { icon: Upload, title: 'Upload a document', text: 'Use decks, playbooks, battle cards, or objection lists.', go: () => onAdd('file') },
      { icon: Plug, title: 'Connect your CRM', text: 'Keep objections and deal metrics current from HubSpot or Salesforce.', go: onOpenTools },
    ]
    return (
      <div id="company-dna-sources">
        <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Add your first source</h2>
        <p className={cn('mb-4 mt-0.5 text-[13px]', MUTED)}>Sources fill in your knowledge base so you don&apos;t have to type it all.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {options.map((o) => (
            <button key={o.title} type="button" onClick={o.go} className={cn(CARD, CARD_HOVER, FOCUS_RING, 'items-start gap-3 p-5 text-left')}>
              <IconTile icon={o.icon} />
              <span>
                <span className="block text-[14px] font-semibold text-[color:var(--t1)]">{o.title}</span>
                <span className={cn('mt-1 block text-[13px] leading-relaxed', T2)}>{o.text}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  const count = (k: string) => (k === 'all' ? rows.length : rows.filter((r) => r.kind === k).length)
  const active = count(filter) ? filter : 'all'
  const list = active === 'all' ? rows : rows.filter((r) => r.kind === active)
  const safePage = Math.min(page, Math.ceil(list.length / PAGE) - 1)
  const kinds = FILTERS.filter(([k]) => k !== 'all' && count(k) > 0)

  return (
    <div id="company-dna-sources" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {kinds.length > 1 ? (
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter sources">
            {FILTERS.filter(([k]) => count(k) > 0).map(([k, label]) => (
              <button key={k} type="button" aria-pressed={active === k} onClick={() => { setFilter(k); setPage(0) }}
                className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors', FOCUS_RING,
                  active === k ? cn(OVERVIEW_PILL.blue, 'ring-1 ring-inset ring-[color:var(--bb)]') : cn(T2, 'hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]'))}>
                {label}<span className="tabular-nums opacity-70">{count(k)}</span>
              </button>
            ))}
          </div>
        ) : <p className={cn('text-[13px]', MUTED)}>Everything your knowledge base is built from.</p>}
        <div className="flex gap-2">
          <button type="button" className={BTN} onClick={() => onAdd('url')}><Globe className="size-3.5" aria-hidden />Add website</button>
          <button type="button" className={BTN} onClick={() => onAdd('file')}><Upload className="size-3.5" aria-hidden />Upload</button>
        </div>
      </div>

      <div className={CARD} role="table" aria-label="Sources">
        <div role="row" className={cn('hidden border-b px-5 py-3 text-[11.5px] font-semibold uppercase tracking-[0.06em]', COLS, EDGE, FILL, MUTED)}>
          {['Source', 'Type', 'Used for', 'Status'].map((h) => <span key={h} role="columnheader">{h}</span>)}
          <span role="columnheader" className="text-right">Action</span>
        </div>
        <div role="rowgroup" className={DIVIDER}>
          {list.slice(safePage * PAGE, (safePage + 1) * PAGE).map((row) => {
            const Icon = row.kind === 'url' ? Globe : row.kind === 'crm' ? Database : FileText
            const sub = row.url && prettyUrl(row.url) !== row.title ? prettyUrl(row.url) : null
            const busy = Boolean(row.url && syncingUrl === row.url)
            const hasMenu = Boolean(row.url || row.excerpt || row.removable || row.tool)
            return (
              <div key={row.id} role="row" className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2 px-4 py-3 text-[13px] md:px-5', COLS, removingId === row.id && 'opacity-50')}>
                <div role="cell" className="flex min-w-0 items-center gap-3 max-md:col-span-2">
                  {row.tool ? <ToolLogo id={row.tool.id} small /> : <IconTile icon={Icon} className="size-8 rounded-lg [&>svg]:size-4" />}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[color:var(--t1)]" title={row.title}>{row.title}</p>
                    {sub ? <p className={cn('truncate text-[12px]', MUTED)}>{sub}</p> : null}
                    <p className={cn('text-[12px] md:hidden', MUTED)}>{row.type} · {row.usedFor}</p>
                  </div>
                </div>
                <span role="cell" className={cn('hidden md:block', MUTED)}>{row.type}</span>
                <span role="cell" className={cn('hidden md:block', T2)}>{row.usedFor}</span>
                <div role="cell" className="max-md:pl-11"><RowStatus row={row} busy={busy} /></div>
                <div role="cell" className="flex items-center justify-end gap-1">
                  {row.tool?.canSync ? <SyncButton busy={row.tool.syncing} label={row.title} onClick={() => api.sync(row.tool!)} />
                    : row.url ? <SyncButton busy={busy} disabled={Boolean(syncingUrl)} label={row.title} onClick={() => onSyncUrl(row.url!)} />
                    : row.kind === 'crm' ? <button type="button" className={BTN} onClick={onOpenTools}>{row.tool ? 'Manage' : 'Reconnect'}</button>
                    : row.excerpt ? <button type="button" className={BTN} onClick={() => setPreview(row)}>View</button>
                    : null}
                  {hasMenu ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" className={ICON_BTN} aria-label={`More actions for ${row.title}`}><MoreHorizontal className="size-4" aria-hidden /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className={cn(MENU, 'min-w-[10rem]')}>
                        {row.url ? <DropdownMenuItem asChild className={MENU_ITEM}><a href={href(row.url)} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" aria-hidden />Open website</a></DropdownMenuItem> : null}
                        {row.excerpt ? <DropdownMenuItem className={MENU_ITEM} onSelect={() => setPreview(row)}><Eye className="size-4" aria-hidden />View excerpt</DropdownMenuItem> : null}
                        {row.tool ? <DropdownMenuItem className={MENU_ITEM} onSelect={onOpenTools}><Plug className="size-4" aria-hidden />Manage in Tools</DropdownMenuItem> : null}
                        {row.removable ? <DropdownMenuItem className={cn(MENU_ITEM, RED_TEXT, 'focus:text-[color:var(--r)]')} onSelect={() => setRemoving(row)}><Trash2 className="size-4" aria-hidden />Remove</DropdownMenuItem> : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : <span className="hidden w-8 md:block" />}
                </div>
              </div>
            )
          })}
        </div>
        {list.length > PAGE ? (
          <div className={cn('border-t px-5 py-2.5', EDGE)}><Pager page={safePage} pageSize={PAGE} total={list.length} onChange={setPage} label="Source pages" /></div>
        ) : null}
      </div>
      {count('document') > 0 ? <p className={cn('text-[12.5px]', MUTED)}>Uploaded documents are read once. Upload a new version to update them.</p> : null}

      <ConfirmModal
        open={Boolean(removing)} onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this source?" description={`${removing?.title ?? ''} will be removed from your sources.`}
        confirmLabel="Remove" confirmVariant="destructive"
        onConfirm={() => { if (removing) onRemove(removing.id); setRemoving(null) }}
      />
      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className={cn(DIALOG_SHELL, 'sm:max-w-xl')}>
          <div className={cn('border-b px-5 py-4 pr-12', EDGE)}>
            <DialogTitle className={cn(DIALOG_TITLE, 'truncate')}>{preview?.title}</DialogTitle>
            <DialogDescription className={cn('mt-0.5 text-[13px]', MUTED)}>Excerpt captured during setup</DialogDescription>
          </div>
          <p className={cn('overflow-y-auto whitespace-pre-wrap px-5 py-4 text-[13.5px] leading-relaxed', T2)}>{preview?.excerpt}</p>
        </DialogContent>
      </Dialog>
    </div>
  )
}
