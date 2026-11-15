import { create } from 'zustand'
import {
  completeWorkspaceOAuth,
  disconnectWorkspace,
  getLatestWorkspaceSyncResult,
  getWorkspaceConnections,
  getWorkspaceOAuthUrl,
  getWorkspaceProviders,
  triggerWorkspaceSync,
  updateWorkspaceConnection,
  WORKSPACE_OAUTH_RETURN_PREFIX,
  type SyncMode,
  type WorkspaceConnection,
  type WorkspaceProviderId,
  type WorkspaceProviderInfo,
  type WorkspaceSyncOutcome,
} from '@/features/workspace/api'
import { isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo'

let connectionsFetchGen = 0
const oauthCallbackInflight = new Map<string, Promise<void>>()

const WORKSPACE_CONNECTIONS_SNAPSHOT_KEY = 'sn_workspace_connections_snapshot'

function readConnectionsSnapshot(): WorkspaceConnection[] {
  if (typeof sessionStorage === 'undefined') return []
  try {
    const raw = sessionStorage.getItem(WORKSPACE_CONNECTIONS_SNAPSHOT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as WorkspaceConnection[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveConnectionsSnapshot(connections: WorkspaceConnection[]) {
  if (typeof sessionStorage === 'undefined') return
  try {
    const live = connections.filter((c) => c.status === 'connected' || c.status === 'error')
    if (live.length === 0) {
      sessionStorage.removeItem(WORKSPACE_CONNECTIONS_SNAPSHOT_KEY)
      return
    }
    sessionStorage.setItem(WORKSPACE_CONNECTIONS_SNAPSHOT_KEY, JSON.stringify(live))
  } catch {
    /* ignore quota */
  }
}

/** Upsert-only — never drop prior connected rows on partial/refetch races (OAuth return). */
function mergeWorkspaceConnections(
  prev: WorkspaceConnection[],
  incoming: WorkspaceConnection[],
): WorkspaceConnection[] {
  const base = prev.length > 0 ? prev : readConnectionsSnapshot()
  if (incoming.length === 0) {
    return base
  }
  const byProvider = new Map(base.map((c) => [c.provider, c]))
  for (const row of incoming) {
    if (row.status === 'disconnected') {
      byProvider.delete(row.provider)
      continue
    }
    byProvider.set(row.provider, row)
  }
  return [...byProvider.values()]
}

type WorkspaceFetchOptions = { force?: boolean }

interface WorkspaceState {
  providers: WorkspaceProviderInfo[]
  connections: WorkspaceConnection[]
  loading: boolean
  providersLoaded: boolean
  connectionsLoaded: boolean
  /** Tracks which user loaded connections — prevents org/admin cache leaking to reps. */
  connectionsOwnerId: string | null
  connecting: WorkspaceProviderId | null
  syncing: WorkspaceProviderId | null
  error: string | null
  reset: () => void
  fetchProviders: (token: string, options?: WorkspaceFetchOptions & { repView?: boolean }) => Promise<void>
  fetchConnections: (token: string, options?: WorkspaceFetchOptions & { ownerId?: string }) => Promise<void>
  initialize: (token: string, options?: WorkspaceFetchOptions & { ownerId?: string; repView?: boolean }) => Promise<void>
  startOAuth: (provider: WorkspaceProviderId, token: string, returnTo?: string) => Promise<void>
  completeOAuth: (
    provider: WorkspaceProviderId,
    code: string,
    state: string,
    token: string,
  ) => Promise<void>
  setWatch: (provider: WorkspaceProviderId, enabled: boolean, token: string) => Promise<void>
  setSyncMode: (provider: WorkspaceProviderId, mode: SyncMode, token: string) => Promise<void>
  syncNow: (provider: WorkspaceProviderId, token: string) => Promise<WorkspaceSyncOutcome>
  disconnect: (provider: WorkspaceProviderId, token: string) => Promise<void>
  getConnection: (provider: WorkspaceProviderId) => WorkspaceConnection | undefined
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  providers: [],
  connections: [],
  loading: false,
  providersLoaded: false,
  connectionsLoaded: false,
  connectionsOwnerId: null,
  connecting: null,
  syncing: null,
  error: null,

  reset: () =>
    set({
      providers: [],
      connections: [],
      loading: false,
      providersLoaded: false,
      connectionsLoaded: false,
      connectionsOwnerId: null,
      connecting: null,
      syncing: null,
      error: null,
    }),

  fetchProviders: async (token, options = {}) => {
    const { force = false, repView = false } = options as WorkspaceFetchOptions & { repView?: boolean }
    const state = get()
    if (!force && state.providersLoaded) return

    const firstLoad = !state.providersLoaded
    if (firstLoad) set({ loading: true, error: null })
    try {
      const res = await getWorkspaceProviders({ token, repView })
      set({ providers: res.providers, providersLoaded: true, loading: false })
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : 'Failed to load providers',
        loading: false,
      })
    }
  },

  fetchConnections: async (token, options = {}) => {
    const { force = false, ownerId } = options
    const state = get()
    const ownerChanged = ownerId && state.connectionsOwnerId && state.connectionsOwnerId !== ownerId
    if (!force && !ownerChanged && state.connectionsLoaded) return

    if (state.connections.length === 0) {
      const snap = readConnectionsSnapshot()
      if (snap.length > 0) {
        set({ connections: snap })
      }
    }

    const gen = ++connectionsFetchGen
    const firstLoad = !state.connectionsLoaded || ownerChanged
    if (firstLoad && !state.loading) set({ loading: true, error: null })
    try {
      const res = await getWorkspaceConnections({ token })
      if (gen !== connectionsFetchGen) return
      set((s) => {
        const connections = mergeWorkspaceConnections(s.connections, res.connections)
        saveConnectionsSnapshot(connections)
        return {
          connections,
          connectionsLoaded: true,
          connectionsOwnerId: ownerId ?? s.connectionsOwnerId,
          loading: false,
          error: null,
        }
      })
    } catch (e) {
      if (gen !== connectionsFetchGen) return
      const raw = e instanceof Error ? e.message : 'Failed to load connections'
      set({ error: raw, loading: false })
    }
  },

  initialize: async (token, options = {}) => {
    const { ownerId, repView } = options
    const ownerChanged = Boolean(
      ownerId && get().connectionsOwnerId && get().connectionsOwnerId !== ownerId,
    )
    if (ownerChanged) {
      get().reset()
    }
    const forceConnections = options.force ?? !get().connectionsLoaded
    await Promise.all([
      get().fetchProviders(token, { force: options.force ?? false, repView }),
      get().fetchConnections(token, {
        force: forceConnections || Boolean(options.force),
        ownerId,
      }),
    ])
  },

  startOAuth: async (provider, token, returnTo) => {
    saveConnectionsSnapshot(get().connections)
    set({ connecting: provider, error: null })
    try {
      const { url, state } = await getWorkspaceOAuthUrl(provider, { token })
      if (returnTo && isSafeInternalReturnPath(returnTo)) {
        sessionStorage.setItem(`${WORKSPACE_OAUTH_RETURN_PREFIX}${state}`, returnTo)
      }
      window.location.href = url
    } catch (e) {
      set({
        connecting: null,
        error: e instanceof Error ? e.message : 'OAuth start failed',
      })
    }
  },

  completeOAuth: async (provider, code, state, token) => {
    const key = `${provider}:${code}`
    const existing = oauthCallbackInflight.get(key)
    if (existing) {
      await existing
      return
    }

    const mergeConnection = (connection: WorkspaceConnection) => {
      set((s) => {
        const connections = [
          ...s.connections.filter((c) => c.provider !== connection.provider),
          connection,
        ]
        saveConnectionsSnapshot(connections)
        return { connections, connectionsLoaded: true }
      })
    }

    const run = (async () => {
      set({ connecting: provider, error: null })
      try {
        const connection = await completeWorkspaceOAuth(provider, code, state, { token })
        mergeConnection(connection)
      } catch (e) {
        await get().fetchConnections(token, { force: true })
        const saved = get().connections.some(
          (c) => c.provider === provider && (c.status === 'connected' || c.status === 'error'),
        )
        if (!saved) {
          set({
            connecting: null,
            error: e instanceof Error ? e.message : 'OAuth callback failed',
          })
          throw e
        }
      }
      await get().fetchConnections(token, { force: true })
      set({ connecting: null, error: null })
    })()

    oauthCallbackInflight.set(key, run)
    try {
      await run
    } catch (e) {
      oauthCallbackInflight.delete(key)
      throw e
    }
  },

  setWatch: async (provider, enabled, token) => {
    await updateWorkspaceConnection(provider, { watch_enabled: enabled }, { token })
    await get().fetchConnections(token, { force: true })
  },

  setSyncMode: async (provider, mode, token) => {
    await updateWorkspaceConnection(provider, { sync_mode: mode }, { token })
    await get().fetchConnections(token, { force: true })
  },

  syncNow: async (provider, token) => {
    set({ syncing: provider, error: null })
    try {
    await triggerWorkspaceSync(provider, { token })
    let outcome: WorkspaceSyncOutcome = {
      status: 'timeout',
      eventsIngested: 0,
      events: [],
    }

    for (let attempt = 0; attempt < 12; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await get().fetchConnections(token, { force: true })
      const conn = get().connections.find((c) => c.provider === provider)
      const syncStatus = (conn?.last_sync_status ?? '').toLowerCase()

      if (conn?.last_sync_error || syncStatus === 'failed' || syncStatus === 'success') {
        const latest = await getLatestWorkspaceSyncResult(provider, { token })
        outcome = {
          status: conn?.last_sync_error || syncStatus === 'failed' ? 'failed' : 'success',
          eventsIngested: latest.sync_run?.events_ingested ?? 0,
          error: conn?.last_sync_error ?? latest.sync_run?.error_message ?? null,
          events: latest.events,
        }
        break
      }
    }

    if (outcome.status === 'timeout') {
      try {
        const latest = await getLatestWorkspaceSyncResult(provider, { token })
        if (latest.sync_run?.status === 'success') {
          outcome = {
            status: 'success',
            eventsIngested: latest.sync_run.events_ingested,
            events: latest.events,
          }
        } else if (latest.sync_run?.status === 'failed') {
          outcome = {
            status: 'failed',
            eventsIngested: latest.sync_run.events_ingested,
            error: latest.sync_run.error_message,
            events: latest.events,
          }
        }
      } catch {
        /* keep timeout outcome */
      }
    }

    return outcome
    } finally {
      set({ syncing: null })
    }
  },

  disconnect: async (provider, token) => {
    await disconnectWorkspace(provider, { token })
    set((s) => {
      const connections = s.connections.filter((c) => c.provider !== provider)
      saveConnectionsSnapshot(connections)
      return { connections }
    })
    await get().fetchConnections(token, { force: true })
  },

  getConnection: (provider) => get().connections.find((c) => c.provider === provider),
}))
