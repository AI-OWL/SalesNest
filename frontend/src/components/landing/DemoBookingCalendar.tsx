'use client'

import Cal, { getCalApi } from '@calcom/embed-react'
import { useEffect } from 'react'
import { CAL_CONFIG, CAL_NAMESPACE, getCalLink, isDemoBookingConfigured } from '@/config/demo-booking'
import { cn } from '@/lib/utils'

const CAL_DARK_VARS = {
  'cal-bg': '#1a1a1a',
  'cal-bg-default': '#1a1a1a',
  'cal-bg-emphasis': '#2a2a2a',
  'cal-bg-muted': '#1a1a1a',
  'cal-bg-subtle': '#1a1a1a',
  'cal-bg-inverted': '#ffffff',
} as const

export function useDemoBookingAvailable(): boolean {
  return isDemoBookingConfigured()
}

/** Lightweight fallback for `/lp/request-demo` Suspense boundaries. */
export function DemoBookingCalendarSkeleton() {
  return (
    <div
      className="h-[min(82dvh,860px)] min-h-[560px] w-full animate-pulse rounded-2xl bg-[#141414]"
      aria-hidden
    />
  )
}

export function DemoBookingCalendar({
  className,
  showEventDetails: _showEventDetails = true,
}: {
  className?: string
  /** Accepted for `/lp/request-demo` callers; event details follow CAL_CONFIG. */
  showEventDetails?: boolean
}) {
  const calLink = getCalLink()
  void _showEventDetails

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const cal = await getCalApi({ namespace: CAL_NAMESPACE })
      if (cancelled) return
      cal('ui', {
        theme: 'dark',
        colorScheme: 'dark',
        ...CAL_CONFIG,
        cssVarsPerTheme: {
          light: { ...CAL_DARK_VARS },
          dark: { ...CAL_DARK_VARS },
        },
        styles: { body: { background: '#1a1a1a' } },
      })
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!calLink) return null

  return (
    <div
      className={cn('w-full', className)}
      style={{ height: 'auto', colorScheme: 'light', background: '#1a1a1a' }}
    >
      <Cal
        namespace={CAL_NAMESPACE}
        calLink={calLink}
        config={{
          layout: 'month_view',
          theme: 'dark',
          'ui.color-scheme': 'dark',
          useSlotsViewOnSmallScreen: 'true',
        }}
        style={{ width: '100%', height: 'auto', background: '#1a1a1a', colorScheme: 'light' }}
      />
    </div>
  )
}