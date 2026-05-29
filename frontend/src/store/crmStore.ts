/**
 * CRM Store - UPDATED
 *
 * Fix: Pass correct redirect_uri to backend for OAuth flow
 */
import { create } from 'zustand'
import type {
  CRMProvider,
  CRMConnection,
  CRMProviderInfo,
  CRMSyncProgress,
} from '@/types'
import {
  getProviders,
  getConnections,
  getOAuthURL,
  completeOAuthCallback,
  connectWithAPIKey,
  disconnectCRM,
  syncDeals,
} from '@/features/crm/api'
import {
  CRM_OAUTH_RETURN_TO_KEY_PREFIX,
  isSafeInternalReturnPath,
} from '@/lib/crmOAuthReturnTo'

export type StartOAuthFlowOptions = { returnTo?: string }

interface CRMState {
  // Data
  providers: CRMProviderInfo[]
  connections: CRMConnection[]

  // Loading states
  loading: boolean
  connecting: CRMProvider | null
  syncing: CRMProvider | null

  // Sync progress
  syncProgress: CRMSyncProgress | null

  // Error states
  error: string | null

  // OAuth state
  oauthState: string | null

  // Actions
  fetchProviders: (token: string) => Promise<void>
  fetchConnections: (token: string) => Promise<void>
  startOAuthFlow: (
    provider: CRMProvider,
    token: string,
    options?: StartOAuthFlowOptions
  ) => Promise<string>
  completeOAuthFlow: (
    provider: CRMProvider,
    code: string,
    state: string,
    token: string
  ) => Promise<void>
  connectAPIKey: (
    provider: CRMProvider,
    apiKey: string,
    token: string
  ) => Promise<void>
  disconnect: (provider: CRMProvider, token: string) => Promise<void>
  startSync: (provider: CRMProvider, token: string, timelineDays?: number) => void
  cancelSync: () => void
  clearError: () => void
  getConnection: (provider: CRMProvider) => CRMConnection | undefined
  reset: () => void
}

// Store cancel function for active sync
let syncCancelFn: (() => void) | null = null

export const useCRMStore = create<CRMState>((set, get) => ({
  // Initial state
  providers: [],
  connections: [],
  loading: false,
  connecting: null,
  syncing: null,
  syncProgress: null,
  error: null,
  oauthState: null,

  // Fetch available providers
  fetchProviders: async (token: string) => {
    set({ loading: true, error: null })
    try {
      const response = await getProviders({ token })
      set({ providers: response.providers, loading: false })
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch providers',
        loading: false,
      })
    }
  },

  // Fetch existing connections
  fetchConnections: async (token: string) => {
    set({ loading: true, error: null })
    try {
      const response = await getConnections({ token })
      set({ connections: response.connections, loading: false })
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Failed to fetch connections',
        loading: false,
      })
    }
  },

  //  UPDATED: Start OAuth flow - redirects to OAuth provider
  startOAuthFlow: async (provider: CRMProvider, token: string, options?: StartOAuthFlowOptions) => {
    try {
      // Build the correct redirect URI that matches your callback route
      const redirectUri = typeof window !== 'undefined' 
        ? `${window.location.origin}/settings/integrations/callback/${provider}`
        : '';

      console.log(' Starting OAuth flow:', {
        provider,
        redirectUri
      });

      // Call backend with the redirect URI
      const response = await getOAuthURL(provider, { token, redirectUri });
      
      // Store state in localStorage for persistence across redirect
      if (typeof window !== 'undefined' && response.url) {
        localStorage.setItem('crm_oauth_state', response.state);
        localStorage.setItem('crm_oauth_provider', provider);
        const returnTo = options?.returnTo;
        if (isSafeInternalReturnPath(returnTo)) {
          try {
            sessionStorage.setItem(`${CRM_OAUTH_RETURN_TO_KEY_PREFIX}${response.state}`, returnTo);
            sessionStorage.setItem('sn_crm_oauth_next', returnTo);
          } catch {
            /* */
          }
        }
        
        console.log(' Redirecting to OAuth URL:', response.url);
        
        // Use replace to avoid back-button issues
        window.location.replace(response.url);
        return response.url;
      }
      
      set({ oauthState: response.state });
      return response.url;
    } catch (error) {
      console.error(' OAuth flow failed:', error);
      set({
        error: error instanceof Error ? error.message : 'Failed to start OAuth',
        connecting: null,
      });
      throw error;
    }
  },

  // Complete OAuth flow with callback code
  completeOAuthFlow: async (
    provider: CRMProvider,
    code: string,
    state: string,
    token: string
  ) => {
    set({ connecting: provider, error: null })
    try {
      const connection = await completeOAuthCallback(provider, code, state, {
        token,
      })

      // Update connections list
      set((state) => ({
        connections: [
          ...state.connections.filter((c) => c.provider !== provider),
          connection,
        ],
        connecting: null,
        oauthState: null,
      }))
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'OAuth failed',
        connecting: null,
        oauthState: null,
      })
      throw error
    }
  },

  // Connect with API key
  connectAPIKey: async (
    provider: CRMProvider,
    apiKey: string,
    token: string
  ) => {
    set({ connecting: provider, error: null })
    try {
      const connection = await connectWithAPIKey(provider, apiKey, { token })

      // Update connections list
      set((state) => ({
        connections: [
          ...state.connections.filter((c) => c.provider !== provider),
          connection,
        ],
        connecting: null,
      }))
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Connection failed',
        connecting: null,
      })
      throw error
    }
  },

  // Disconnect a CRM
  disconnect: async (provider: CRMProvider, token: string) => {
    set({ error: null })
    try {
      await disconnectCRM(provider, { token })

      // Remove from connections list
      set((state) => ({
        connections: state.connections.filter((c) => c.provider !== provider),
      }))
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : 'Disconnect failed',
      })
      throw error
    }
  },

  // Start sync with progress streaming
  startSync: (provider: CRMProvider, token: string, timelineDays = 90) => {
    set({ syncing: provider, syncProgress: null, error: null })

    set((state) => ({
    connections: state.connections.map((c) => 
      c.provider === provider 
        ? { ...c, last_sync_at: new Date().toISOString(), status: 'syncing' } 
        : c
    )
  }))

    syncCancelFn = syncDeals(provider, {
      token,
      timelineDays,
      onProgress: (progress) => {
        set({ syncProgress: progress })
      },
      onError: (error) => {
        set({ error, syncing: null })
      },
      onComplete: () => {
        set({ syncing: null })
        // Refresh connections to get updated sync status
        get().fetchConnections(token)
      },
    })
  },

  // Cancel active sync
  cancelSync: () => {
    if (syncCancelFn) {
      syncCancelFn()
      syncCancelFn = null
    }
    set({ syncing: null, syncProgress: null })
  },

  // Clear error
  clearError: () => set({ error: null }),

  // Helper to get connection by provider
  getConnection: (provider: CRMProvider) => {
    return get().connections.find((c) => c.provider === provider)
  },

  reset: () => {
    if (syncCancelFn) {
      syncCancelFn()
      syncCancelFn = null
    }
    set({
      providers: [],
      connections: [],
      loading: false,
      connecting: null,
      syncing: null,
      syncProgress: null,
      error: null,
      oauthState: null,
    })
  },
}))