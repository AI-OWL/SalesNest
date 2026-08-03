'use client'

import { useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { PageSectionTabBar, type PageSectionTab } from '@/components/ui/PageSectionTabBar'
import { cn } from '@/lib/utils'

export type AnalyticsPageTabId = 'overview' | 'modules' | 'trends' | 'skills'

const ANALYTICS_TABS: readonly PageSectionTab<AnalyticsPageTabId>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'modules', label: 'Modules' },
  { id: 'trends', label: 'Trends' },
  { id: 'skills', label: 'Skills' },
] as const

export function parseAnalyticsPageTab(tab: string | null | undefined): AnalyticsPageTabId {
  if (tab === 'modules' || tab === 'trends' || tab === 'skills') return tab
  return 'overview'
}

type AnalyticsPageTabBarProps = {
  active: AnalyticsPageTabId
  onChange?: (tab: AnalyticsPageTabId) => void
  className?: string
}

/**
 * Shared underline tabs for admin analytics (Overview / Modules / Trends / Skills).
 * All tabs stay on `/analytics?tab=…` so content swaps without a route remount.
 */
export function AnalyticsPageTabBar({ active, onChange, className }: AnalyticsPageTabBarProps) {
  return (
    <div className={cn('border-b border-[color:var(--line2)]', className)}>
      <PageSectionTabBar
        tabs={ANALYTICS_TABS}
        active={active}
        onChange={(tab) => onChange?.(tab)}
        ariaLabel="Analytics views"
      />
    </div>
  )
}

/** Hook helpers for overview page URL sync. */
export function useAnalyticsOverviewTab(): {
  activeTab: AnalyticsPageTabId
  setActiveTab: (tab: AnalyticsPageTabId) => void
} {
  const router = useRouter()
  const searchParams = useSearchParams()
  const activeTab = parseAnalyticsPageTab(searchParams.get('tab'))

  const setActiveTab = useCallback(
    (tab: AnalyticsPageTabId) => {
      const href = tab === 'overview' ? '/analytics' : `/analytics?tab=${tab}`
      router.replace(href, { scroll: false })
    },
    [router],
  )

  return { activeTab, setActiveTab }
}
