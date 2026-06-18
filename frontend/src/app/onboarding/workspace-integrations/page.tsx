'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Loader2,
  Mail,
  MessageSquare,
  Plug,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { Button } from '@/components/ui/button'
import { WorkspaceToolsIntegrationsSection } from '@/components/integrations/WorkspaceToolsIntegrationsSection'
import { useAuthStore } from '@/store/authStore'
import { useWorkspaceStore } from '@/features/workspace/workspaceStore'
import { completeRepWorkspaceIntegrationsOnboarding } from '@/features/invitations/api'
import { isWorkspaceOAuthProvider } from '@/features/workspace/api'
import {
  ENTERPRISE_PAGE_TYPOGRAPHY,
  ENTERPRISE_SURFACE_PANEL,
} from '@/components/layout/enterprisePageChrome'
import { cn } from '@/lib/utils'
import { REP_WORKSPACE_INTEGRATIONS_PATH } from '@/lib/repWorkspaceIntegrationsOnboarding'

const HIGHLIGHTS = [
  {
    icon: Mail,
    label: 'Gmail',
    tone: 'text-amber-400',
    wrap: 'bg-[color:color-mix(in_oklab,rgb(251,191,36)_14%,var(--s3))]',
  },
  {
    icon: MessageSquare,
    label: 'Slack',
    tone: 'text-emerald-400',
    wrap: 'bg-[color:color-mix(in_oklab,rgb(52,211,153)_14%,var(--s3))]',
  },
  {
    icon: Calendar,
    label: 'Calendar',
    tone: 'text-sky-400',
    wrap: 'bg-[color:color-mix(in_oklab,rgb(96,165,250)_14%,var(--s3))]',
  },
  {
    icon: Plug,
    label: 'Drive & more',
    tone: 'text-[color:var(--blue)]',
    wrap: 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s3))]',
  },
] as const

function RepWorkspaceIntegrationsContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { getToken, fetchProfile } = useAuthStore()
  const connections = useWorkspaceStore((s) => s.connections)
  const completeWorkspaceOAuth = useWorkspaceStore((s) => s.completeOAuth)
  const [continuing, setContinuing] = useState(false)
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null)

  const connectedCount = useMemo(
    () => connections.filter((c) => c.status === 'connected').length,
    [connections],
  )

  useEffect(() => {
    if (searchParams.get('workspace_callback') !== 'true') return
    const provider = searchParams.get('provider')
    const code = searchParams.get('code')
    const state = searchParams.get('state')
    if (!provider || !code || !state || !isWorkspaceOAuthProvider(provider)) return

    let cancelled = false
    void (async () => {
      const token = await getToken()
      if (!token || cancelled) return
      try {
        await completeWorkspaceOAuth(provider, code, state, token)
        await useWorkspaceStore.getState().initialize(token, {
          force: true,
          repView: true,
          ownerId: useAuthStore.getState().user?.id,
        })
        setToast({ message: 'Connected successfully — your coach can use this context.', kind: 'success' })
        window.history.replaceState({}, '', REP_WORKSPACE_INTEGRATIONS_PATH)
      } catch {
        setToast({
          message: 'Connection failed. Try again or skip and connect later in Settings.',
          kind: 'error',
        })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [searchParams, completeWorkspaceOAuth, getToken])

  useEffect(() => {
    if (!toast) return
    const id = window.setTimeout(() => setToast(null), 5000)
    return () => window.clearTimeout(id)
  }, [toast])

  const finish = useCallback(async () => {
    setContinuing(true)
    try {
      const result = await completeRepWorkspaceIntegrationsOnboarding()
      if (result.error) {
        setToast({ message: result.error, kind: 'error' })
        setContinuing(false)
        return
      }
      await fetchProfile({ force: true })
      router.replace('/onboarding/personal-setup')
    } catch {
      setToast({ message: 'Could not save progress. Try again.', kind: 'error' })
      setContinuing(false)
    }
  }, [fetchProfile, router])

  return (
    <div
      className={cn(
        'relative flex min-h-[100dvh] flex-col bg-[color:var(--bg)]',
        ENTERPRISE_PAGE_TYPOGRAPHY,
      )}
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,color-mix(in_oklab,var(--blue)_18%,transparent),transparent)]"
        aria-hidden
      />

      <header className="relative z-10 border-b border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--bg)_88%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-[color:var(--blue)] shadow-[0_2px_12px_color-mix(in_oklab,var(--blue)_40%,transparent)]">
              <Zap className="size-4 text-white" aria-hidden />
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              SalesNest
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
            <span className="rounded-full bg-[color:var(--blue)] px-2.5 py-1 text-[10px] font-semibold text-white">
              Step 1
            </span>
            <span className="hidden sm:inline">of 2</span>
            <span className="hidden h-3 w-px bg-[color:var(--line2)] sm:inline" aria-hidden />
            <span className="hidden sm:inline">Workspace</span>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-32 pt-8 sm:px-8 sm:pt-10">
        <div className="text-center">
          <div className="mx-auto mb-5 flex flex-wrap items-center justify-center gap-2">
            {HIGHLIGHTS.map(({ icon: Icon, label, tone, wrap }) => (
              <span
                key={label}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border border-[color:var(--line2)] px-2.5 py-1 text-[11px] font-medium text-[color:var(--t2)]',
                  wrap,
                )}
              >
                <Icon className={cn('size-3.5', tone)} aria-hidden />
                {label}
              </span>
            ))}
          </div>

          <h1 className="text-balance text-[28px] font-semibold leading-tight tracking-[-0.03em] text-[color:var(--t1)] sm:text-[32px]">
            Connect your workspace tools
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-[14px] leading-relaxed text-[color:var(--t2)]">
            Link the apps you already use. Your AI coach reads this context to tailor practice scenarios,
            feedback, and coaching to how you actually sell.
          </p>

          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] text-[color:var(--t2)]">
            {connectedCount > 0 ? (
              <>
                <CheckCircle2 className="size-3.5 text-[#30d158]" aria-hidden />
                <span>
                  <span className="font-semibold text-[color:var(--t1)]">{connectedCount}</span>
                  {' '}
                  connected — great start
                </span>
              </>
            ) : (
              <>
                <Sparkles className="size-3.5 text-[color:var(--blue)]" aria-hidden />
                <span>Optional — connect one or more, or skip for now</span>
              </>
            )}
          </div>
        </div>

        {toast ? (
          <div
            className={cn(
              'mt-6 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13px] leading-snug',
              toast.kind === 'success'
                ? 'border-[color:color-mix(in_oklab,#30d158_35%,var(--line2))] bg-[color:color-mix(in_oklab,#30d158_8%,var(--s2))] text-[color:var(--t1)]'
                : 'border-[color:color-mix(in_oklab,#ff453a_35%,var(--line2))] bg-[color:color-mix(in_oklab,#ff453a_8%,var(--s2))] text-[#ff6b6b]',
            )}
            role="status"
          >
            {toast.kind === 'success' ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#30d158]" aria-hidden />
            ) : null}
            {toast.message}
          </div>
        ) : null}

        <div className={cn(ENTERPRISE_SURFACE_PANEL, 'mt-8 overflow-hidden')}>
          <WorkspaceToolsIntegrationsSection
            returnTo={REP_WORKSPACE_INTEGRATIONS_PATH}
            variant="onboarding"
            repView
          />
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-dashed border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--s2)_60%,transparent)] px-4 py-3.5">
          <Shield className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
            Read-only access where supported. We use this data to improve your coaching — not to send
            messages on your behalf. You can disconnect anytime in Settings.
          </p>
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--bg)_92%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col-reverse items-stretch gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <button
            type="button"
            disabled={continuing}
            onClick={() => void finish()}
            className="text-center text-[13px] font-medium text-[color:var(--t3)] transition hover:text-[color:var(--t2)] disabled:opacity-50 sm:text-left"
          >
            Skip for now
          </button>
          <Button
            type="button"
            disabled={continuing}
            onClick={() => void finish()}
            className="h-11 min-w-[200px] gap-2 rounded-xl border-0 bg-[color:var(--blue)] text-[14px] font-semibold text-white shadow-[0_4px_20px_color-mix(in_oklab,var(--blue)_35%,transparent)] hover:opacity-95"
          >
            {continuing ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Saving…
              </>
            ) : (
              <>
                {connectedCount > 0 ? 'Continue' : 'Continue without connecting'}
                <ArrowRight className="size-4" aria-hidden />
              </>
            )}
          </Button>
        </div>
      </footer>
    </div>
  )
}

export default function RepWorkspaceIntegrationsPage() {
  return (
    <ProtectedRoute>
      <RepWorkspaceIntegrationsContent />
    </ProtectedRoute>
  )
}
