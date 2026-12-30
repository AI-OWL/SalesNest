'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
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
import { RealCallCapture } from '@/features/call-review/RealCallCapture'
import { FlaggedCallsList } from '@/components/overview/FlaggedCallsList'
import { isStaffRole } from '@/lib/auth/roles'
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
      router.replace(tab === 'calls' ? '/home/call-insights' : `/home/call-insights?tab=${tab}`, {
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
  const isCallsTab = isAdmin && activeTab === 'calls'
  const isReviewsTab = !isAdmin || activeTab === 'reviews'
  const showFlagged = isStaffRole(role) && searchParams.get('filter') === 'flagged'

  return (
    <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <PageHeader
        className="flex-col bg-transparent px-4 sm:flex-row sm:px-7"
        relaxedTitleSpacing
        overline={isAdmin ? 'Sales Coaching' : CALL_CAPTURE_REVIEW.pageOverline}
        title={
          isConnectionsTab
            ? CALL_CAPTURE_REVIEW.pageTitleConnections
            : isAdmin
              ? 'Real Call Capture'
              : CALL_CAPTURE_REVIEW.pageTitle
        }
        description={
          isConnectionsTab
            ? CALL_CAPTURE_REVIEW.pageSubtitleConnections
            : isCallsTab
              ? 'One rubric across every captured call. Inspect a call and turn what went wrong into practice.'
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
        <div className="mx-auto w-full min-w-0 max-w-none px-4 pt-2 sm:px-7">
          <CallInsightsTabBar active={activeTab} onChange={switchTab} />
        </div>
      ) : null}

      {isCallsTab ? (
        <div className="pt-6">
          <RealCallCapture key={searchParams.toString()} params={new URLSearchParams(searchParams.toString())} />
        </div>
      ) : null}

      {/* Stays mounted so new recordings keep syncing. */}
      <div className={cn(!isReviewsTab && 'hidden', 'pt-6')} aria-hidden={!isReviewsTab}>
        {showFlagged ? (
          <FlaggedCallsList params={new URLSearchParams(searchParams.toString())} />
        ) : (
          <CallCoachingReviewsPanel />
        )}
      </div>

      {isAdmin ? (
        <div className={cn(activeTab !== 'connections' && 'hidden', 'pt-6')} aria-hidden={activeTab !== 'connections'}>
          <TeamConnectionsTabContent />
        </div>
      ) : null}
    </div>
  )
}

export default function CallInsightsPage() {
  return (
    <Suspense fallback={<RouteMorphLoading label="Loading call coaching" variant="embedded" />}>
      <CallCoachingPageInner />
    </Suspense>
  )
}
