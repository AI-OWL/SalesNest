'use client'

import Link from 'next/link'
import { Suspense, useCallback, useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { QUIET_BTN } from '@/components/overview/huddleUi'
import { samePortalHref } from '@/features/admin-portal/routes';
import { CoachingHeader } from '@/features/call-review/ui'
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
  const inPortal = usePathname() === '/admin/calls'
  const [activeTab, setActiveTab] = useState<CallInsightsTabId>(() =>
    parseCallInsightsTab(searchParams.get('tab')),
  )

  const switchTab = useCallback(
    (tab: CallInsightsTabId) => {
      setActiveTab(tab)
      router.replace(samePortalHref(tab === 'calls' ? '/home/call-insights' : `/home/call-insights?tab=${tab}`), {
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
    <div className="sn-coaching sn-v3-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-[var(--bg)]">
      <div className="px-4 sm:px-7">
      <CoachingHeader
        title={inPortal ? 'Real Calls' : isAdmin ? 'Real Call Capture' : CALL_CAPTURE_REVIEW.pageTitle}
        info={
          isConnectionsTab
            ? CALL_CAPTURE_REVIEW.pageSubtitleConnections
            : isCallsTab
              ? 'One rubric across every captured call. Inspect a call and turn what went wrong into practice.'
              : isAdmin
                ? 'Every captured call on your team, including calls that were not recorded.'
                : CALL_CAPTURE_REVIEW.pageSubtitle
        }
        actions={
          isConnectionsTab ? (
            <WorkspaceIntegrationsHeaderAction />
          ) : inPortal ? (
            <>
              <Link href="/admin/calls/upload" className={QUIET_BTN}>Upload a transcript</Link>
              <Link href="/admin/settings/routing" className={QUIET_BTN}>Rules</Link>
              <CallCaptureIntegrationsHeaderAction />
            </>
          ) : (
            <CallCaptureIntegrationsHeaderAction />
          )
        }
      />
      {isAdmin ? <CallInsightsTabBar active={activeTab} onChange={switchTab} /> : null}
      </div>

      {isCallsTab ? (
        <div className="pt-5">
          <RealCallCapture key={searchParams.toString()} params={new URLSearchParams(searchParams.toString())} />
        </div>
      ) : null}

      {/* Stays mounted so new recordings keep syncing. */}
      <div className={cn(!isReviewsTab && 'hidden', isAdmin && 'pt-5')} aria-hidden={!isReviewsTab}>
        {showFlagged ? (
          <FlaggedCallsList params={new URLSearchParams(searchParams.toString())} />
        ) : (
          <CallCoachingReviewsPanel />
        )}
      </div>

      {isAdmin ? (
        <div className={cn(activeTab !== 'connections' && 'hidden', isAdmin && 'pt-5')} aria-hidden={activeTab !== 'connections'}>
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
