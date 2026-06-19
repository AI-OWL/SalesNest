'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ProtectedRoute } from '@/components/auth/ProtectedRoute'
import { AppShell } from '@/components/layout'
import { PageHeader } from '@/components/ui/PageHeader'
import { RouteMorphLoading } from '@/components/ui/route-morph-loading'
import { TeamConnectionsTabContent } from '@/features/team/TeamConnectionsTabContent'
import { CallCoachingReviewsPanel } from '@/features/call-capture/components/CallCoachingReviewsPanel'
import {
  CallCaptureIntegrationsHeaderAction,
  WorkspaceIntegrationsHeaderAction,
} from '@/features/call-capture/components/CallCoachingHeaderActions'
import {
  CallInsightsTabBar,
  parseCallInsightsTab,
  type CallInsightsTabId,
} from '@/features/call-capture/CallInsightsTabBar'
import { useAuthStore } from '@/store/authStore'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'
import { cn } from '@/lib/utils'

function CallCoachingPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { role } = useAuthStore()
  const isAdmin = role === 'admin'
  const [activeTab, setActiveTab] = useState<CallInsightsTabId>(() =>
    parseCallInsightsTab(searchParams.get('tab')),
  )

  const switchTab = useCallback(
    (tab: CallInsightsTabId) => {
      setActiveTab(tab)
      router.replace(tab === 'connections' ? '/home/call-insights?tab=connections' : '/home/call-insights', {
        scroll: false,
      })
    },
    [router],
  )

  useEffect(() => {
    const tab = parseCallInsightsTab(searchParams.get('tab'))
    setActiveTab(tab)
  }, [searchParams])

  const isConnectionsTab = isAdmin && activeTab === 'connections'

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        className="bg-transparent"
        relaxedTitleSpacing
        bottomBorder={false}
        overline={CALL_CAPTURE_REVIEW.pageOverline}
        title={
          isConnectionsTab ? CALL_CAPTURE_REVIEW.pageTitleConnections : CALL_CAPTURE_REVIEW.pageTitle
        }
        description={
          isConnectionsTab
            ? CALL_CAPTURE_REVIEW.pageSubtitleConnections
            : CALL_CAPTURE_REVIEW.pageSubtitle
        }
        actions={
          isConnectionsTab ? (
            <WorkspaceIntegrationsHeaderAction />
          ) : (
            <CallCaptureIntegrationsHeaderAction />
          )
        }
      />

      {isAdmin ? (
        <div className="mx-auto w-full max-w-[1400px] px-7 pt-2">
          <CallInsightsTabBar active={activeTab} onChange={switchTab} />
        </div>
      ) : null}

      <div className={cn(activeTab !== 'reviews' && 'hidden', 'pt-6')} aria-hidden={activeTab !== 'reviews'}>
        <CallCoachingReviewsPanel />
      </div>

      {isAdmin ? (
        <div className={cn(activeTab !== 'connections' && 'hidden', 'pt-6')} aria-hidden={activeTab !== 'connections'}>
          <TeamConnectionsTabContent variant="embedded" />
        </div>
      ) : null}
    </div>
  )
}

export default function CallInsightsPage() {
  return (
    <ProtectedRoute>
      <AppShell>
        <Suspense fallback={<RouteMorphLoading label="Loading call coaching" variant="embedded" />}>
          <CallCoachingPageInner />
        </Suspense>
      </AppShell>
    </ProtectedRoute>
  )
}
