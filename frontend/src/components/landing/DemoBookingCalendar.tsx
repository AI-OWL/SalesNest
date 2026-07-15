'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import {
  DEMO_BOOKING_EMBED_CONFIG,
  parseDemoBooking,
  type ParsedDemoBooking,
} from '@/config/demo-booking'
import { cn } from '@/lib/utils'

const Cal = dynamic(() => import('@calcom/embed-react').then((m) => m.default), {
  ssr: false,
  loading: () => <DemoBookingCalendarSkeleton />,
})

type DemoBookingCalendarProps = {
  className?: string
  /** When true, Cal.com shows its own event header (full page). Modal uses false. */
  showEventDetails?: boolean
}

export function DemoBookingCalendarSkeleton() {
  return (
    <div className="flex h-full min-h-[420px] w-full flex-col items-center justify-center gap-3 bg-[#0a0a0a] text-[#9ca3af]">
      <div className="size-9 animate-spin rounded-full border-2 border-[#2a2a2a] border-t-[#4f8ef7]" />
      <p className="text-sm">Loading calendar…</p>
    </div>
  )
}

function CalComEmbed({
  booking,
  showEventDetails,
}: {
  booking: ParsedDemoBooking
  showEventDetails: boolean
}) {
  const calLink = booking.calLink ?? ''

  useEffect(() => {
    if (!calLink) return undefined
    let mounted = true
    void import('@calcom/embed-react').then(({ getCalApi }) => {
      void getCalApi().then((cal) => {
        if (!mounted) return
        cal('ui', {
          theme: DEMO_BOOKING_EMBED_CONFIG.theme,
          layout: DEMO_BOOKING_EMBED_CONFIG.layout,
          hideEventTypeDetails: !showEventDetails,
          styles: {
            branding: {
              brandColor: DEMO_BOOKING_EMBED_CONFIG.brandColor,
            },
          },
        })
      })
    })
    return () => {
      mounted = false
    }
  }, [calLink, showEventDetails])

  if (!booking.calLink) return null

  return (
    <Cal
      calLink={booking.calLink}
      calOrigin={booking.calOrigin}
      config={{
        theme: DEMO_BOOKING_EMBED_CONFIG.theme,
        layout: DEMO_BOOKING_EMBED_CONFIG.layout,
        'ui.color-scheme': 'dark',
      }}
      style={{ width: '100%', height: '100%', minHeight: '100%', overflow: 'auto' }}
    />
  )
}

function IframeEmbed({ src, title }: { src: string; title: string }) {
  const [loaded, setLoaded] = useState(false)

  return (
    <div className="relative h-full min-h-0 w-full bg-[#0a0a0a]">
      {!loaded ? <DemoBookingCalendarSkeleton /> : null}
      <iframe
        src={src}
        title={title}
        className={cn('h-full w-full border-0', loaded ? 'opacity-100' : 'opacity-0')}
        loading="lazy"
        allow="payment *; clipboard-write"
        onLoad={() => setLoaded(true)}
      />
    </div>
  )
}

export function DemoBookingCalendar({
  className,
  showEventDetails = true,
}: DemoBookingCalendarProps) {
  const booking = parseDemoBooking()

  if (!booking) return null

  return (
    <div className={cn('h-full min-h-0 w-full overflow-hidden bg-[#0a0a0a]', className)}>
      {booking.provider === 'calcom' && booking.calLink ? (
        <CalComEmbed booking={booking} showEventDetails={showEventDetails} />
      ) : booking.iframeUrl ? (
        <IframeEmbed src={booking.iframeUrl} title="Schedule a SalesNest demo" />
      ) : null}
    </div>
  )
}

export function useDemoBookingAvailable(): boolean {
  return Boolean(parseDemoBooking())
}
