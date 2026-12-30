'use client'

import { ClipboardList, Headphones, Users } from 'lucide-react'
import { PageSectionTabBar } from '@/components/ui/PageSectionTabBar'
import { CALL_CAPTURE_REVIEW } from '@/features/call-capture/labels'

export type CallInsightsTabId = 'calls' | 'reviews' | 'connections'

const TABS = [
  { id: 'calls' as const, label: 'Team calls', icon: Headphones },
  { id: 'reviews' as const, label: CALL_CAPTURE_REVIEW.tabReviews, icon: ClipboardList },
  { id: 'connections' as const, label: CALL_CAPTURE_REVIEW.tabConnections, icon: Users },
]

type CallInsightsTabBarProps = {
  active: CallInsightsTabId
  onChange: (tab: CallInsightsTabId) => void
}

export function CallInsightsTabBar({ active, onChange }: CallInsightsTabBarProps) {
  return (
    <PageSectionTabBar
      tabs={TABS}
      active={active}
      onChange={onChange}
      ariaLabel="Call coaching views"
      className="gap-5 overflow-x-auto whitespace-nowrap border-b border-[color:var(--line2)] pb-px sm:gap-7"
    />
  )
}

export function parseCallInsightsTab(tab: string | null): CallInsightsTabId {
  return tab === 'connections' || tab === 'reviews' ? tab : 'calls'
}
