'use client'

/**
 * CRM Integrations Settings Page
 *
 * Allows users to connect and manage CRM integrations.
 */
import { useEffect, useState } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { CRMSettingsPanel } from '@/features/crm/components/CRMSettingsPanel'
import { ConnectionSuccessModal } from '@/features/crm/components/Connectionsuccessmodal'
import { useCRMStore } from '@/store/crmStore'
import { useAuthStore } from '@/store/authStore'
import type { CRMProvider } from '@/types'

export default function IntegrationsPage() {
  const { getToken } = useAuthStore()
  const { completeOAuthFlow, fetchConnections } = useCRMStore()
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [connectedProvider, setConnectedProvider] = useState<string>('')

  // Handle OAuth callback on mount
  useEffect(() => {
    let isProcessing = false

    const handleCallback = async () => {
      // Use window.location to get URL params instead of useSearchParams
      if (typeof window === 'undefined') return

      const params = new URLSearchParams(window.location.search)
      let provider = params.get('provider') as CRMProvider | null
      const code = params.get('code')
      const state = params.get('state')

      // If we have code and state but no provider, check localStorage
      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }

      if (provider && code && state && !isProcessing) {
        const processedKey = `oauth_processed_${code}`
        if (sessionStorage.getItem(processedKey)) {
          return
        }

        isProcessing = true
        sessionStorage.setItem(processedKey, 'true')

        const token = await getToken()
        if (token) {
          try {
            const connection = await completeOAuthFlow(provider, code, state, token)
            localStorage.removeItem('crm_oauth_provider')
            localStorage.removeItem('crm_oauth_state')
            // Clean up URL
            window.history.replaceState({}, '', '/settings/integrations')
            // Refresh connections
            await fetchConnections(token)
            // Show success modal
            setConnectedProvider(provider)
            setShowSuccessModal(true)
          } catch (error) {
            console.error('OAuth callback failed:', error)
            sessionStorage.removeItem(processedKey)
          }
        }
        isProcessing = false
      }
    }

    handleCallback()
  }, [getToken, completeOAuthFlow, fetchConnections])

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="flex-1 overflow-auto">
          <div className="max-w-7xl mx-auto p-8">
            <CRMSettingsPanel />
          </div>
        </div>
      </AppShell>
      
      {/* Success Modal after OAuth */}
      <ConnectionSuccessModal
        isOpen={showSuccessModal}
        providerName={connectedProvider}
        onClose={() => setShowSuccessModal(false)}
      />
    </ProtectedRoute>
  )
}