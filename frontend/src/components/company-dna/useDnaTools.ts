'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { updateConnectionSettings } from '@/features/crm/api'
import { workspaceSettingsCatalog, type WorkspaceProviderId, type WorkspaceSyncOutcome } from '@/features/workspace/api'
import { sanitizeWorkspaceError, workspaceProviderMeta } from '@/features/workspace/workspaceProviderMeta'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import { fetchRefreshDnaFromCrmStatus, postRefreshDnaFromCrm } from '@/lib/api/companyDna'
import { resolveSyncTimelineDays } from '@/lib/crm/syncTimelineDays'
import { useAuthStore } from '@/store/authStore'
import { useCRMStore } from '@/store/crmStore'
import type { CRMProvider } from '@/types'
import { buildTools, type DnaTool } from './dnaSections'

export type Notify = (text: string, kind?: 'success' | 'info' | 'error') => void

const name = (id: string) => workspaceProviderMeta(id).label
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const claimedCallbacks = new Set<string>()

async function requireToken() {
  const token = await useAuthStore.getState().getToken()
  if (!token) throw new Error('Your session expired. Sign in again.')
  return token
}

/** CRM and workspace connections behind the Tools and Sources tabs. */
export function useDnaTools({ returnTo, notify, onDnaChanged, onOAuthDone }: {
  returnTo: string
  notify: Notify
  onDnaChanged: () => Promise<void> | void
  onOAuthDone: () => void
}) {
  const userId = useAuthStore((s) => s.user?.id)
  const crm = useCRMStore((s) => s.connections)
  const crmError = useCRMStore((s) => s.error)
  const ws = useWorkspaceStore((s) => s.connections)
  const wsError = useWorkspaceStore((s) => s.error)
  const wsSyncing = useWorkspaceStore((s) => s.syncing)
  const wsConnecting = useWorkspaceStore((s) => s.connecting)
  const [loaded, setLoaded] = useState(false)
  const [crmSyncing, setCrmSyncing] = useState(false)
  const [crmConnecting, setCrmConnecting] = useState<string | null>(null)
  const [saving, setSaving] = useState<string | null>(null)
  const [result, setResult] = useState<{ provider: WorkspaceProviderId; outcome: WorkspaceSyncOutcome } | null>(null)

  const reload = useCallback(async () => {
    const token = await useAuthStore.getState().getToken()
    if (token) {
      await Promise.all([
        useCRMStore.getState().fetchConnections(token),
        useWorkspaceStore.getState().initialize(token, { force: true, ownerId: userId }),
      ])
    }
    setLoaded(true)
  }, [userId])

  useEffect(() => {
    void reload()
    // Pick up background syncs while the page stays open.
    const tick = () => { if (document.visibilityState === 'visible') void reload() }
    const id = window.setInterval(tick, 120_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [reload])

  const tools = useMemo(
    () => buildTools(crm, ws, workspaceSettingsCatalog(true), crmSyncing)
      .map((t) => (t.via === 'workspace' && t.id === wsSyncing ? { ...t, syncing: true } : t)),
    [crm, ws, crmSyncing, wsSyncing],
  )

  const run = useCallback(async (fallback: string, fn: (token: string) => Promise<void>) => {
    try {
      await fn(await requireToken())
      return true
    } catch (e) {
      notify((e instanceof Error && e.message) || fallback, 'error')
      return false
    }
  }, [notify])

  const syncCrm = useCallback(async () => {
    if (crmSyncing) return
    setCrmSyncing(true)
    try {
      const live = useCRMStore.getState().connections.filter((c) => c.status === 'connected')
      const conn = live.find((c) => c.provider === 'hubspot') ?? live.find((c) => c.provider === 'salesforce')
      const days = Math.min(180, Math.max(30, resolveSyncTimelineDays(conn)))
      const start = await postRefreshDnaFromCrm(days)
      if (start.error) return notify(start.error, 'error')
      notify('Pulling your latest deals. This can take a minute.', 'info')
      for (let i = 0; i < 72; i++) {
        await wait(2500)
        const { data, error } = await fetchRefreshDnaFromCrmStatus()
        if (error) break
        if (data?.status === 'failed') { notify(data.error || 'CRM sync failed.', 'error'); break }
        if (data?.status === 'complete') {
          notify(data.deals_analyzed ? `Company DNA updated from ${data.deals_analyzed} deals.` : 'Company DNA updated from your CRM.', 'success')
          break
        }
        if (i === 71) notify('Sync is still running in the background.', 'info')
      }
      await wait(800) // the connection record is written just after the status flips
      await Promise.all([reload(), onDnaChanged(), useAuthStore.getState().fetchProfile().catch(() => undefined)])
    } finally {
      setCrmSyncing(false)
    }
  }, [crmSyncing, notify, onDnaChanged, reload])

  const sync = useCallback((t: DnaTool) => {
    if (t.via === 'crm') return void syncCrm()
    const provider = t.id as WorkspaceProviderId
    void run(`Couldn't sync ${name(t.id)}.`, async (token) => {
      const outcome = await useWorkspaceStore.getState().syncNow(provider, token)
      setResult({ provider, outcome })
    })
  }, [run, syncCrm])

  const setAutoSync = useCallback(async (t: DnaTool, on: boolean, frequency?: string) => {
    setSaving(t.key)
    await run("Couldn't update auto-sync.", async (token) => {
      if (t.via === 'crm') {
        const next = await updateConnectionSettings(t.id as CRMProvider, { auto_sync_enabled: on, sync_frequency: frequency ?? t.frequency }, { token })
        useCRMStore.setState((s) => ({ connections: s.connections.map((c) => (c.provider === t.id ? { ...c, ...next } : c)) }))
      } else {
        await useWorkspaceStore.getState().setWatch(t.id as WorkspaceProviderId, on, token)
      }
      if (!frequency) notify(`Auto-sync ${on ? 'on' : 'off'} for ${name(t.id)}.`, 'success')
    })
    setSaving(null)
  }, [notify, run])

  const connect = useCallback((t: DnaTool, apiKey?: string) => run(`Couldn't connect ${name(t.id)}.`, async (token) => {
    if (t.via === 'workspace') {
      await useWorkspaceStore.getState().startOAuth(t.id as WorkspaceProviderId, token, returnTo)
      return
    }
    setCrmConnecting(t.id)
    try {
      if (apiKey) {
        await useCRMStore.getState().connectAPIKey(t.id as CRMProvider, apiKey, token)
        notify(`${name(t.id)} connected.`, 'success')
      } else {
        await useCRMStore.getState().startOAuthFlow(t.id as CRMProvider, token, { returnTo })
        sessionStorage.removeItem('sn_crm_oauth_next') // this page completes the callback itself
      }
    } finally {
      setCrmConnecting(null)
    }
  }), [notify, returnTo, run])

  const disconnect = useCallback((t: DnaTool) => run(`Couldn't disconnect ${name(t.id)}.`, async (token) => {
    if (t.via === 'crm') await useCRMStore.getState().disconnect(t.id as CRMProvider, token)
    else await useWorkspaceStore.getState().disconnect(t.id as WorkspaceProviderId, token)
    notify(`${name(t.id)} disconnected.`, 'success')
  }), [notify, run])

  const doneRef = useRef(onOAuthDone)
  doneRef.current = onOAuthDone
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const err = q.get('workspace_error')
    if (err) {
      notify(`Connection failed: ${err.replace(/_/g, ' ')}`, 'error')
      return doneRef.current()
    }
    const isWs = q.get('workspace_callback') === 'true'
    const provider = q.get('provider'), code = q.get('code'), state = q.get('state')
    if ((!isWs && q.get('callback') !== 'true') || !provider || !code || !state || claimedCallbacks.has(code)) return
    claimedCallbacks.add(code)
    void run(`${name(provider)} connection failed.`, async (token) => {
      if (isWs) {
        await useWorkspaceStore.getState().completeOAuth(provider as WorkspaceProviderId, code, state, token)
      } else {
        await useCRMStore.getState().completeOAuthFlow(provider as CRMProvider, code, state, token)
        localStorage.removeItem('crm_oauth_provider')
        localStorage.removeItem('crm_oauth_state')
        sessionStorage.removeItem('sn_crm_oauth_next')
      }
      notify(`${name(provider)} connected.`, 'success')
    }).then(() => doneRef.current())
  }, [notify, run])

  return {
    tools, loaded, reload, sync, syncCrm, setAutoSync, connect, disconnect, saving,
    crmSyncing: crmSyncing,
    connecting: crmConnecting ?? wsConnecting,
    error: crmError || sanitizeWorkspaceError(wsError),
    result, clearResult: () => setResult(null),
  }
}

export type DnaTools = ReturnType<typeof useDnaTools>
