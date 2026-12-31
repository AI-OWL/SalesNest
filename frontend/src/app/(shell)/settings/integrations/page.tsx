'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { PageHeader } from '@/components/ui/PageHeader'
import { IntegrationsDirectory } from '@/features/integrations/IntegrationsDirectory'
import { useAuthStore } from '@/store/authStore'
import { useCRMStore } from '@/store/crmStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import { isWorkspaceOAuthCallbackProvider, isWorkspaceOAuthProvider } from '@/features/workspace/api'
import type { CRMProvider } from '@/types'
import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const CRM_OAUTH_PROVIDERS = new Set<CRMProvider>(['hubspot', 'salesforce', 'followupboss'])
const workspaceCallbackClaimed = new Set<string>()

function useToast() {
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3200)
  }, [])
  return { toast, showToast }
}

export default function IntegrationsPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { getToken, role } = useAuthStore()
  const isSalesRep = role === 'salesrep'
  const { toast, showToast } = useToast()
  const completeWorkspaceOAuth = useWorkspaceStore((s) => s.completeOAuth)
  const { completeOAuthFlow, fetchConnections } = useCRMStore()
  const [fromPath, setFromPath] = useState<string | null>(null)

  useEffect(() => {
    const from = searchParams.get('from')
    if (from) setFromPath(from)
  }, [searchParams])

  useEffect(() => {
    if (searchParams.get('workspace_callback') !== 'true') return
    const provider = searchParams.get('provider')
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    if (!provider || !code || !state || !isWorkspaceOAuthCallbackProvider(provider)) return
    if (workspaceCallbackClaimed.has(code)) return
    workspaceCallbackClaimed.add(code)

    const fromQuery = searchParams.get('from')
    const cleanPath =
      fromQuery && fromQuery.startsWith('/')
        ? `/settings/integrations?from=${encodeURIComponent(fromQuery)}`
        : '/settings/integrations'

    void (async () => {
      const token = await getToken()
      if (!token) {
        workspaceCallbackClaimed.delete(code)
        return
      }
      try {
        await completeWorkspaceOAuth(provider, code, state, token)
        showToast('Workspace tool connected.', 'success')
        if (fromQuery && fromQuery.startsWith('/companydna')) {
          router.replace(fromQuery)
          return
        }
        router.replace(cleanPath)
      } catch (e) {
        console.error('[workspace] OAuth callback failed', { provider, error: e })
        showToast('Workspace connection failed.', 'error')
        router.replace(cleanPath)
      }
    })()
  }, [searchParams, completeWorkspaceOAuth, getToken, showToast, router])

  useEffect(() => {
    let busy = false
    const run = async () => {
      if (typeof window === 'undefined') return
      const params = new URLSearchParams(window.location.search)
      if (params.get('workspace_callback') === 'true') return
      let provider = params.get('provider') as CRMProvider | null
      const code = params.get('code')
      const state = params.get('state')
      if (code && state && !provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null
      }
      if (!provider || !code || !state || busy) return
      if (isWorkspaceOAuthProvider(provider)) return
      if (!CRM_OAUTH_PROVIDERS.has(provider)) return
      const key = `oauth_processed_${code}`
      if (sessionStorage.getItem(key)) return
      busy = true
      sessionStorage.setItem(key, 'true')
      const token = await getToken()
      if (token) {
        try {
          await completeOAuthFlow(provider, code, state, token)
          localStorage.removeItem('crm_oauth_provider')
          localStorage.removeItem('crm_oauth_state')
          window.history.replaceState({}, '', '/settings/integrations')
          await fetchConnections(token)
          showToast(`${provider} connected`, 'success')
        } catch (e) {
          console.error('OAuth callback failed:', e)
          sessionStorage.removeItem(key)
          showToast('CRM connection failed', 'error')
        }
      }
      busy = false
    }
    void run()
  }, [getToken, completeOAuthFlow, fetchConnections, showToast])

  const backHref =
    fromPath && fromPath.startsWith('/')
      ? fromPath
      : isSalesRep
        ? '/settings'
        : '/workspace'
  const backLabel =
    fromPath === '/companydna'
      ? 'Back to Company Information'
      : fromPath
        ? 'Back'
        : isSalesRep
          ? 'Back to settings'
          : 'Back to workspace'

  return (
    <div className="sn-integrations-page flex min-h-0 flex-1 flex-col bg-[color:var(--bg)]">
      <div className="sn-scrollbar-none relative min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)]">
        {toast ? (
          <div className="fixed top-20 left-1/2 z-[200] -translate-x-1/2">
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-lg',
                toast.type === 'success'
                  ? 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)]'
                  : 'border-destructive/30 bg-card text-destructive',
              )}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
              )}
              {toast.message}
            </div>
          </div>
        ) : null}

        <PageHeader
          className="border-b border-[color:var(--line)] bg-transparent"
          relaxedTitleSpacing
          overline="Integrations"
          title="Integrations"
          description="Search the catalog, connect live adapters, and watch sync health from the database."
          backHref={backHref}
          backLabel={backLabel}
        />

        <IntegrationsDirectory onToast={showToast} />
      </div>
    </div>
  )
}
