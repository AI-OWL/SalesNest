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

    const gen = ++connectionsFetchGen
    const firstLoad = !state.connectionsLoaded || ownerChanged
    if (firstLoad && !state.loading) set({ loading: true, error: null })
    try {
      const res = await getWorkspaceConnections({ token })
      if (gen !== connectionsFetchGen) return
      set({
        connections: res.connections,
        connectionsLoaded: true,
        connectionsOwnerId: ownerId ?? get().connectionsOwnerId,
        loading: false,
        error: null,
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
    await Promise.all([
      get().fetchProviders(token, { force: true, repView }),
      get().fetchConnections(token, { force: true, ownerId }),
    ])
  },

  startOAuth: async (provider, token, returnTo) => {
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

    const run = (async () => {
      set({ connecting: provider, error: null })
      try {
        await completeWorkspaceOAuth(provider, code, state, { token })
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
  },

  disconnect: async (provider, token) => {
    await disconnectWorkspace(provider, { token })
    await get().fetchConnections(token, { force: true })
  },

  getConnection: (provider) => get().connections.find((c) => c.provider === provider),
}))
