import { create } from 'zustand'
import type {
  WorkplaceConnection,
  WorkplaceProviderId,
  WorkplaceProviderInfo,
} from '@/features/workplace/types'
import {
  disconnectWorkplace,
  getWorkplaceConnections,
  getWorkplaceOAuthURL,
  getWorkplaceProviders,
  pollWorkplaceIngestionJob,
  startWorkplaceSync,
  updateWorkplaceConnectionConfig,
} from '@/features/workplace/api'

interface WorkplaceState {
  providers: WorkplaceProviderInfo[]
  connections: WorkplaceConnection[]
  loading: boolean
  connecting: WorkplaceProviderId | null
  syncingConnectionId: string | null
  error: string | null

  fetchProviders: (token: string) => Promise<void>
  fetchConnections: (token: string) => Promise<void>
  startOAuthFlow: (provider: WorkplaceProviderId, token: string) => Promise<void>
  disconnect: (provider: WorkplaceProviderId, token: string) => Promise<void>
  updateConfig: (
    connectionId: string,
    config: {
      allowlisted_channels?: string[]
      allowlisted_labels?: string[]
      allowlisted_mail_folders?: string[]
      allowlisted_team_channels?: string[]
    },
    token: string,
  ) => Promise<void>
  runSync: (connectionId: string, token: string) => Promise<void>
  getConnection: (provider: WorkplaceProviderId) => WorkplaceConnection | undefined
  clearError: () => void
  reset: () => void
}

export const useWorkplaceStore = create<WorkplaceState>((set, get) => ({
  providers: [],
  connections: [],
  loading: false,
  connecting: null,
  syncingConnectionId: null,
  error: null,

  fetchProviders: async (token) => {
    const res = await getWorkplaceProviders({ token })
    set({ providers: res.providers })
  },

  fetchConnections: async (token) => {
    const res = await getWorkplaceConnections({ token })
    set({ connections: res.connections })
  },

  startOAuthFlow: async (provider, token) => {
    set({ connecting: provider, error: null })
    try {
      const { url } = await getWorkplaceOAuthURL(provider, { token })
      window.location.href = url
    } catch (e) {
      set({
        connecting: null,
        error: e instanceof Error ? e.message : 'OAuth failed',
      })
      throw e
    }
  },

  disconnect: async (provider, token) => {
    await disconnectWorkplace(provider, { token })
    set((s) => ({
      connections: s.connections.filter((c) => c.provider !== provider),
    }))
  },

  updateConfig: async (connectionId, config, token) => {
    const updated = await updateWorkplaceConnectionConfig(connectionId, config, { token })
    set((s) => ({
      connections: s.connections.map((c) => (c.id === connectionId ? updated : c)),
    }))
  },

  runSync: async (connectionId, token) => {
    set({ syncingConnectionId: connectionId, error: null })
    try {
      const job = await startWorkplaceSync(connectionId, { token })
      await pollWorkplaceIngestionJob(job.id, { token })
      await get().fetchConnections(token)
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : 'Sync failed',
      })
      throw e
    } finally {
      set({ syncingConnectionId: null })
    }
  },

  getConnection: (provider) => get().connections.find((c) => c.provider === provider),

  clearError: () => set({ error: null }),

  reset: () =>
    set({
      providers: [],
      connections: [],
      loading: false,
      connecting: null,
      syncingConnectionId: null,
      error: null,
    }),
}))
