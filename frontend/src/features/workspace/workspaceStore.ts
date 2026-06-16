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

type WorkspaceFetchOptions = { force?: boolean }

interface WorkspaceState {
  providers: WorkspaceProviderInfo[]
  connections: WorkspaceConnection[]
  loading: boolean
  providersLoaded: boolean
  connectionsLoaded: boolean
  connecting: WorkspaceProviderId | null
  error: string | null
  fetchProviders: (token: string, options?: WorkspaceFetchOptions) => Promise<void>
  fetchConnections: (token: string, options?: WorkspaceFetchOptions) => Promise<void>
  initialize: (token: string, options?: WorkspaceFetchOptions) => Promise<void>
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
  connecting: null,
  error: null,

  fetchProviders: async (token, options = {}) => {
    const { force = false } = options
    const state = get()
    if (!force && state.providersLoaded) return

    const firstLoad = !state.providersLoaded
    if (firstLoad) set({ loading: true, error: null })
    try {
      const res = await getWorkspaceProviders({ token })
      set({ providers: res.providers, providersLoaded: true, loading: false })
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : 'Failed to load providers',
        loading: false,
      })
    }
  },

  fetchConnections: async (token, options = {}) => {
    const { force = false } = options
    const state = get()
    if (!force && state.connectionsLoaded) return

    const firstLoad = !state.connectionsLoaded
    if (firstLoad && !state.loading) set({ loading: true, error: null })
    try {
      const res = await getWorkspaceConnections({ token })
      set({ connections: res.connections, connectionsLoaded: true, loading: false, error: null })
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Failed to load connections'
      set({ error: raw, loading: false })
    }
  },

  initialize: async (token, options = {}) => {
    await Promise.all([
      get().fetchProviders(token, options),
      get().fetchConnections(token, options),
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
    set({ connecting: provider, error: null })
    try {
      await completeWorkspaceOAuth(provider, code, state, { token })
      await get().fetchConnections(token, { force: true })
      set({ connecting: null })
    } catch (e) {
      set({
        connecting: null,
        error: e instanceof Error ? e.message : 'OAuth callback failed',
      })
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
