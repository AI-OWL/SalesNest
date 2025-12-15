'use client'

/**
 * CRM Integrations Settings Page
 *
 * Allows users to connect and manage CRM integrations.
 */
import { useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { CRMSettingsPanel } from '@/features/crm/components'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import { Loader2 } from 'lucide-react'
import type { CRMProvider } from '@/types'

function IntegrationsPageContent() {
  const searchParams = useSearchParams()
  const { getToken } = useAuthStore()
  const { completeOAuthFlow, fetchConnections } = useCRMStore()

  // Handle OAuth callback
  useEffect(() => {
    // Use a flag to prevent duplicate processing (React Strict Mode runs effects twice)
    let isProcessing = false

    const handleCallback = async () => {
      // Check for OAuth callback - can come from URL params or localStorage
      let provider = searchParams.get('provider') as CRMProvider | null
      const code = searchParams.get('code')
      const state = searchParams.get('state')

      // If we have code and state but no provider, check localStorage (set during OAuth initiation)
      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }

      // Process callback if we have code, state, and provider
      if (provider && code && state && !isProcessing) {
        // Check if we've already processed this callback
        const processedKey = `oauth_processed_${code}`
        if (sessionStorage.getItem(processedKey)) {
          console.log('OAuth callback already processed, skipping')
          return
        }

        isProcessing = true
        sessionStorage.setItem(processedKey, 'true')

        console.log('Processing OAuth callback for:', provider)
        const token = await getToken()
        if (token) {
          try {
            await completeOAuthFlow(provider, code, state, token)
            console.log('OAuth flow completed successfully!')
            // Clean up localStorage
            localStorage.removeItem('crm_oauth_provider')
            localStorage.removeItem('crm_oauth_state')
            // Clean up URL params
            window.history.replaceState({}, '', '/settings/integrations')
            // Refresh connections to show updated status
            fetchConnections(token)
          } catch (error) {
            console.error('OAuth callback failed:', error)
            // Remove processed flag on error so user can retry
            sessionStorage.removeItem(processedKey)
          }
        } else {
          console.error('No auth token available for OAuth callback')
          sessionStorage.removeItem(processedKey)
        }
        isProcessing = false
      }
    }

    handleCallback()
  }, [searchParams, getToken, completeOAuthFlow, fetchConnections])

  return (
    <AppShell>
      <div className="container max-w-4xl mx-auto py-8 px-4">
        <CRMSettingsPanel />
      </div>
    </AppShell>
  )
}

export default function IntegrationsPage() {
  return (
    <ProtectedRoute>
      <Suspense
        fallback={
          <AppShell>
            <div className="flex items-center justify-center min-h-screen">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          </AppShell>
        }
      >
        <IntegrationsPageContent />
      </Suspense>
    </ProtectedRoute>
  )
}
