import { create } from 'zustand'
import {
  completeWorkspaceOAuth,
  disconnectWorkspace,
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
} from '@/features/workspace/api'
import { isSafeInternalReturnPath } from '@/lib/crmOAuthReturnTo'

interface WorkspaceState {
  providers: WorkspaceProviderInfo[]
  connections: WorkspaceConnection[]
  loading: boolean
  connecting: WorkspaceProviderId | null
  error: string | null
  fetchProviders: (token: string) => Promise<void>
  fetchConnections: (token: string) => Promise<void>
  startOAuth: (provider: WorkspaceProviderId, token: string, returnTo?: string) => Promise<void>
  completeOAuth: (
    provider: WorkspaceProviderId,
    code: string,
    state: string,
    token: string,
  ) => Promise<void>
  setWatch: (provider: WorkspaceProviderId, enabled: boolean, token: string) => Promise<void>
  setSyncMode: (provider: WorkspaceProviderId, mode: SyncMode, token: string) => Promise<void>
  syncNow: (provider: WorkspaceProviderId, token: string) => Promise<void>
  disconnect: (provider: WorkspaceProviderId, token: string) => Promise<void>
  getConnection: (provider: WorkspaceProviderId) => WorkspaceConnection | undefined
}

export const useWorkspaceStore = create<WorkspaceState>((set, get) => ({
  providers: [],
  connections: [],
  loading: false,
  connecting: null,
  error: null,

  fetchProviders: async (token) => {
    set({ loading: true, error: null })
    try {
      const res = await getWorkspaceProviders({ token })
      set({ providers: res.providers, loading: false })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Failed to load providers', loading: false })
    }
  },

  fetchConnections: async (token) => {
    try {
      const res = await getWorkspaceConnections({ token })
      set({ connections: res.connections, error: null })
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Failed to load connections'
      set({ error: raw })
    }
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
      await get().fetchConnections(token)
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
    await get().fetchConnections(token)
  },

  setSyncMode: async (provider, mode, token) => {
    await updateWorkspaceConnection(provider, { sync_mode: mode }, { token })
    await get().fetchConnections(token)
  },

  syncNow: async (provider, token) => {
    await triggerWorkspaceSync(provider, { token })
  },

  disconnect: async (provider, token) => {
    await disconnectWorkspace(provider, { token })
    await get().fetchConnections(token)
  },

  getConnection: (provider) => get().connections.find((c) => c.provider === provider),
}))
