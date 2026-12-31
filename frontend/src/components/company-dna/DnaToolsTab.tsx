'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Check, ChevronDown, Loader2, MoreHorizontal, Plus, RefreshCw, Settings2, Unplug, Zap } from 'lucide-react'
import { WorkspaceSyncResultModal } from '@/components/integrations/WorkspaceSyncResultModal'
import { EDGE, FOCUS_RING, InlineError, PRIMARY_BTN, RED_TEXT, TEXT_LINK } from '@/components/overview/huddleUi'
import { ConfirmModal } from '@/components/shared/ConfirmModal'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { submitIntegrationRequest, updateConnectionSettings } from '@/features/crm/api'
import { ManageCRMModal } from '@/features/crm/components/ManageCRMModal'
import { RequestIntegrationModal } from '@/features/crm/components/Requestintegrationmodal'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useCRMStore } from '@/store/crmStore'
import { ago, every, type DnaTool } from './dnaSections'
import { BTN, CARD, CARD_HOVER, Enter, FILL, ICON_BTN, IconTile, MENU, MENU_ITEM, MUTED, Skeleton, SyncButton, T2, ToolLogo, ToolStatus, toolName } from './dnaUi'
import type { DnaTools, Notify } from './useDnaTools'

const FREQUENCIES = ['Every 15 minutes', 'Every 30 minutes', 'Every 1 hour', 'Every 3 hours', 'Every 24 hours']

function Switch({ on, label, disabled, onChange }: { on: boolean; label: string; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}
      className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50', FOCUS_RING, on ? 'bg-[color:var(--blue)] hover:bg-[color:var(--blue-h)]' : 'bg-[color:color-mix(in_oklab,var(--t3)_35%,transparent)] hover:bg-[color:color-mix(in_oklab,var(--t3)_50%,transparent)]')}
    >
      <span className={cn('absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none', on && 'translate-x-4')} />
    </button>
  )
}

function ConnectedTool({ tool, api, onManage, onDisconnect }: { tool: DnaTool; api: DnaTools; onManage: () => void; onDisconnect: () => void }) {
  const name = toolName(tool.id)
  const busy = api.saving === tool.key
  const checked = ago(tool.checkedAt)
  const needsReconnect = Boolean(tool.error) && tool.id !== 'followupboss'
  return (
    <article className={cn(CARD, 'h-full p-5')}>
      <div className="flex items-start gap-3">
        <ToolLogo id={tool.id} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[15px] font-semibold text-[color:var(--t1)]">{name}</h3>
          <ToolStatus tool={tool} />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" className={cn(ICON_BTN, '-mr-1.5 -mt-1')} aria-label={`More actions for ${name}`}><MoreHorizontal className="size-4" aria-hidden /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className={cn(MENU, 'min-w-[10rem]')}>
            {tool.via === 'crm' ? <DropdownMenuItem className={MENU_ITEM} onSelect={onManage}><Settings2 className="size-4" aria-hidden />Settings</DropdownMenuItem> : null}
            {needsReconnect ? <DropdownMenuItem className={MENU_ITEM} onSelect={() => void api.connect(tool)}><RefreshCw className="size-4" aria-hidden />Reconnect</DropdownMenuItem> : null}
            <DropdownMenuItem className={cn(MENU_ITEM, RED_TEXT, 'focus:text-[color:var(--r)]')} onSelect={onDisconnect}><Unplug className="size-4" aria-hidden />Disconnect</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-3 flex-1"><p className={cn('text-[13px] leading-relaxed', T2)}>
        {tool.note ?? tool.description}
        {tool.deals > 0 && !tool.note ? <span className={MUTED}> {tool.deals} deals in the last sync.</span> : null}
      </p>
      {tool.error ? <p className={cn('mt-3 line-clamp-3 rounded-lg bg-[color:var(--rt)] px-3 py-2 text-[12.5px]', RED_TEXT)} title={tool.error}>{tool.error}</p> : null}</div>

      {tool.canAutoSync ? (
        <div className={cn('mt-4 flex items-center justify-between gap-3 rounded-[10px] px-3 py-2.5', FILL)}>
          <div className="min-w-0">
            <p className="text-[13px] font-medium text-[color:var(--t1)]">Auto-sync</p>
            {tool.autoSync && tool.via === 'crm' ? (
              <div className={cn('flex flex-wrap items-center gap-x-1 text-[12px]', MUTED)}>
                Checks
                <DropdownMenu>
                  <DropdownMenuTrigger asChild disabled={busy}>
                    <button type="button" aria-label={`How often to check ${name}: ${every(tool.frequency)}`} className={cn('inline-flex items-center gap-0.5 rounded px-1 font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:color-mix(in_oklab,var(--t1)_8%,transparent)]', FOCUS_RING)}>
                      {every(tool.frequency)}<ChevronDown className="size-3" aria-hidden />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className={cn(MENU, 'min-w-[10rem]')}>
                    {FREQUENCIES.map((f) => (
                      <DropdownMenuItem key={f} className={MENU_ITEM} onSelect={() => void api.setAutoSync(tool, true, f)}>
                        <Check className={cn('size-3.5', f !== tool.frequency && 'invisible')} aria-hidden />{f}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {checked ? <span>· last checked {checked}</span> : null}
              </div>
            ) : (
              <p className={cn('text-[12px]', MUTED)}>{tool.autoSync ? `Checks for changes ${every(tool.frequency)}` : 'Off. Updates only when you sync.'}</p>
            )}
          </div>
          <Switch on={tool.autoSync} label={`Auto-sync ${name}`} disabled={busy} onChange={(on) => void api.setAutoSync(tool, on)} />
        </div>
      ) : null}

      {tool.canSync || needsReconnect ? (
        <div className="mt-4 flex items-center justify-end gap-2">
          {needsReconnect ? <button type="button" className={BTN} disabled={api.connecting === tool.id} onClick={() => void api.connect(tool)}>Reconnect</button> : null}
          {tool.canSync ? <SyncButton busy={tool.syncing} label={name} onClick={() => api.sync(tool)} /> : null}
        </div>
      ) : null}
    </article>
  )
}

function AvailableTool({ tool, api }: { tool: DnaTool; api: DnaTools }) {
  const [key, setKey] = useState<string | null>(null)
  const name = toolName(tool.id)
  const busy = api.connecting === tool.id
  const needsKey = tool.via === 'crm' && tool.id === 'followupboss'
  return (
    <article className={cn(CARD, 'p-4')}>
      <div className="flex items-center gap-3">
        <ToolLogo id={tool.id} />
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-[color:var(--t1)]">{name}</h3>
          <p className={cn('mt-0.5 text-[12.5px] leading-snug', T2)}>{tool.description}</p>
        </div>
        {key === null ? (
          <button type="button" className={BTN} disabled={busy} aria-label={`Connect ${name}`} onClick={() => (needsKey ? setKey('') : void api.connect(tool))}>
            {busy ? <><Loader2 className="size-3.5 animate-spin" aria-hidden />Connecting…</> : 'Connect'}
          </button>
        ) : null}
      </div>
      {key !== null ? (
        <form className="mt-3" onSubmit={async (e) => { e.preventDefault(); if (await api.connect(tool, key.trim())) setKey(null) }}>
          <label htmlFor="dna-fub-key" className={cn('text-[12.5px]', T2)}>API key, found in Follow Up Boss under Admin → Settings → API</label>
          <div className="mt-1.5 flex gap-2">
            <input id="dna-fub-key" type="password" autoFocus autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} 
              className={cn('h-8 min-w-0 flex-1 rounded-lg border bg-transparent px-2.5 text-[13px] text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]', EDGE)} />
            <button type="button" className={BTN} onClick={() => setKey(null)}>Cancel</button>
            <button type="submit" className={PRIMARY_BTN} disabled={!key.trim() || busy}>{busy ? 'Connecting…' : 'Save'}</button>
          </div>
        </form>
      ) : null}
    </article>
  )
}

function Group({ title, hint, children, wide, action }: { title: string; hint: string; children: ReactNode; wide?: boolean; action?: ReactNode }) {
  return (
    <section aria-label={title}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">{title}</h2>
          <p className={cn('mt-0.5 text-[13px]', MUTED)}>{hint}</p>
        </div>
        {action}
      </div>
      <div className={cn('grid gap-3', wide ? 'lg:grid-cols-2 xl:grid-cols-3' : 'lg:grid-cols-2')}>{children}</div>
    </section>
  )
}

export function DnaToolsTab({ api, notify, returnTo }: { api: DnaTools; notify: Notify; returnTo: string }) {
  const [leaving, setLeaving] = useState<DnaTool | null>(null)
  const [managing, setManaging] = useState<string | null>(null)
  const [requesting, setRequesting] = useState(false)
  const managed = useCRMStore((s) => s.connections.find((c) => c.provider === managing))
  const managedTool = api.tools.find((t) => t.via === 'crm' && t.id === managing)

  const connected = api.tools.filter((t) => t.connected).sort((a, b) => Number(Boolean(b.error)) - Number(Boolean(a.error)))
  const available = api.tools.filter((t) => !t.connected)
  const autoCount = connected.filter((t) => t.autoSync && t.canAutoSync).length
  const manual = connected.filter((t) => !t.autoSync && t.canAutoSync)

  if (!api.loaded && connected.length === 0) {
    return (
      <div className="grid gap-3 lg:grid-cols-2" role="status" aria-label="Loading tools">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[76px] rounded-[14px]" />)}
      </div>
    )
  }

  return (
    <div id="company-dna-workspace-integrations" className="flex flex-col gap-7">
      {api.error ? <InlineError message={api.error} onRetry={() => void api.reload()} /> : null}

      {connected.length > 0 ? (
        <Group
          wide
          title="Connected"
          hint={autoCount ? `${autoCount} of ${connected.length} ${connected.length === 1 ? 'tool checks' : 'tools check'} for changes automatically.` : 'Turn on auto-sync to pick up changes without syncing by hand.'}
          action={manual.length > 1 ? (
            <button type="button" className={BTN} disabled={Boolean(api.saving)} onClick={async () => { for (const t of manual) await api.setAutoSync(t, true) }}>
              <Zap className="size-3.5" aria-hidden />Turn on auto-sync for all
            </button>
          ) : null}
        >
          {connected.map((t, i) => (
            <Enter key={t.key} index={i} className="min-w-0">
              <ConnectedTool tool={t} api={api} onManage={() => setManaging(t.id)} onDisconnect={() => setLeaving(t)} />
            </Enter>
          ))}
        </Group>
      ) : (
        <div className={cn(CARD, 'flex-row items-center gap-4 p-5')}>
          <IconTile icon={Zap} className="size-10" />
          <div>
            <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">No tools connected yet</h2>
            <p className={cn('mt-0.5 text-[13px]', T2)}>Start with your CRM. New connections check for changes automatically and keep Company DNA current.</p>
          </div>
        </div>
      )}

      {available.some((t) => t.isCrm) ? (
        <Group title="CRM" hint="HubSpot and Salesforce update objections, deal metrics, and competitors in your knowledge base.">
          {available.filter((t) => t.isCrm).map((t) => <AvailableTool key={t.key} tool={t} api={api} />)}
        </Group>
      ) : null}
      {available.some((t) => !t.isCrm) ? (
        <Group title="Workspace apps" hint="Files, email, calendar, and chat add activity context for coaching. They don't edit your knowledge base.">
          {available.filter((t) => !t.isCrm).map((t) => <AvailableTool key={t.key} tool={t} api={api} />)}
        </Group>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" onClick={() => setRequesting(true)} className={cn(CARD, CARD_HOVER, FOCUS_RING, 'w-auto flex-row items-center gap-2 border-dashed px-4 py-2.5 text-[13px] font-medium shadow-none', T2)}>
          <Plus className="size-4" aria-hidden />Request another tool
        </button>
        <Link href={`/settings/integrations?from=${encodeURIComponent(returnTo)}`} className={TEXT_LINK}>
          Open integration settings<ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <ConfirmModal
        open={Boolean(leaving)} onOpenChange={(o) => !o && setLeaving(null)}
        title={`Disconnect ${leaving ? toolName(leaving.id) : ''}?`}
        description="Syncing stops right away. Anything already added to Company DNA stays in place."
        confirmLabel="Disconnect" confirmVariant="destructive"
        onConfirm={() => { if (leaving) void api.disconnect(leaving); setLeaving(null) }}
      />
      {api.result ? <WorkspaceSyncResultModal open onClose={api.clearResult} provider={api.result.provider} result={api.result.outcome} /> : null}
      <RequestIntegrationModal
        isOpen={requesting} onClose={() => setRequesting(false)}
        onSubmit={async (data) => {
          const token = await useAuthStore.getState().getToken()
          if (!token) throw new Error('Not signed in')
          await submitIntegrationRequest(data, { token })
          notify(`Thanks, we received your request for ${data.name}.`, 'success')
        }}
      />
      {managed && managedTool ? (
        <ManageCRMModal
          isOpen onClose={() => setManaging(null)} connection={managed} provider={managed.provider}
          onDisconnect={async () => { await api.disconnect(managedTool) }}
          onUpdateSettings={async (s) => {
            const token = await useAuthStore.getState().getToken()
            if (!token) return
            await updateConnectionSettings(managed.provider, { auto_sync_enabled: s.autoSync, sync_frequency: s.syncFrequency, sync_timeline_days: s.syncTimelineDays }, { token })
            await useCRMStore.getState().fetchConnections(token)
            notify('Settings saved.', 'success')
          }}
        />
      ) : null}
    </div>
  )
}
