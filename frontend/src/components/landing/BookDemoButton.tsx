'use client'

import type { ComponentPropsWithoutRef } from 'react'
import { useEffect } from 'react'
import { getCalApi } from '@calcom/embed-react'
import { CAL_NAMESPACE, getCalLink } from '@/config/demo-booking'
import { cn } from '@/lib/utils'

export function BookDemoButton({
  className,
  children,
  type = 'button',
  ...props
}: ComponentPropsWithoutRef<'button'>) {
  const calLink = getCalLink()

  useEffect(() => {
    if (!calLink) return
    void (async () => {
      const cal = await getCalApi({ namespace: CAL_NAMESPACE })
      cal('ui', {
        theme: 'dark',
        colorScheme: 'dark',
        hideEventTypeDetails: false,
        layout: 'month_view',
      })
      // Prerender the modal in the background so it opens fully themed , no cold-load band flash
      cal('prerender', {
        calLink,
        type: 'modal',
      })
    })()
  }, [calLink])

  // Fallback: if Cal isn't configured, link to the request-demo page instead of rendering nothing.
  if (!calLink) {
    return (
      <a href="/lp/request-demo" className={cn(className)}>
        {children}
      </a>
    )
  }

  return (
    <button
      type={type}
      className={cn(className)}
      data-cal-namespace={CAL_NAMESPACE}
      data-cal-link={calLink}
      data-cal-config='{"layout":"month_view","useSlotsViewOnSmallScreen":"true","theme":"dark"}'
      {...props}
    >
      {children}
    </button>
  )
}