'use client'

import Cal, { getCalApi } from '@calcom/embed-react'
import { useTheme } from 'next-themes'
import { useEffect } from 'react'
import { CAL_CONFIG, CAL_NAMESPACE, getCalLink, isDemoBookingConfigured } from '@/config/demo-booking'
import { cn } from '@/lib/utils'

export function useDemoBookingAvailable(): boolean {
  const result = isDemoBookingConfigured()
  console.log('[DEMO-DEBUG] useDemoBookingAvailable() =', result)
  return result
}

export function DemoBookingCalendar({ className }: { className?: string }) {
  const { resolvedTheme } = useTheme()
  const calLink = getCalLink()
  const calTheme = resolvedTheme === 'light' ? 'light' : 'dark'
  console.log('[DEMO-DEBUG] DemoBookingCalendar render, calLink =', calLink, 'calTheme =', calTheme)

  useEffect(() => {
    console.log('[DEMO-DEBUG] DemoBookingCalendar MOUNTED, embed about to init')
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const cal = await getCalApi({ namespace: CAL_NAMESPACE })
      if (cancelled) return
      cal('ui', { theme: calTheme, ...CAL_CONFIG })
      console.log('[DEMO-DEBUG] Cal UI applied, theme =', calTheme)
    })()
    return () => {
      cancelled = true
    }
  }, [calTheme])

  if (!calLink) return null

  return (
    <div className={cn('w-full', className)} style={{ height: 'auto' }}>
      <Cal
        namespace={CAL_NAMESPACE}
        calLink={calLink}
        config={{ layout: 'month_view', theme: calTheme, useSlotsViewOnSmallScreen: 'true' }}
        style={{ width: '100%', height: 'auto' }}
      />
    </div>
  )
}