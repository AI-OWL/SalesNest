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
    const handleCallback = async () => {
      const provider = searchParams.get('provider') as CRMProvider | null
      const callback = searchParams.get('callback')
      const code = searchParams.get('code')
      const state = searchParams.get('state')

      if (provider && callback === 'true' && code && state) {
        const token = await getToken()
        if (token) {
          try {
            await completeOAuthFlow(provider, code, state, token)
            // Clean up URL params
            window.history.replaceState({}, '', '/settings/integrations')
          } catch (error) {
            console.error('OAuth callback failed:', error)
          }
        }
      }
    }

    handleCallback()
  }, [searchParams, getToken, completeOAuthFlow])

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
