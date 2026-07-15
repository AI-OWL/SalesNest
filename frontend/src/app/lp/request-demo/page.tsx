'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  DemoBookingCalendar,
  DemoBookingCalendarSkeleton,
  useDemoBookingAvailable,
} from '@/components/landing/DemoBookingCalendar'
import { RequestDemoForm } from '@/components/landing/RequestDemoForm'

function RequestDemoContent() {
  const searchParams = useSearchParams()
  const fromOnboarding = searchParams.get('source') === 'onboarding'
  const hasCalendar = useDemoBookingAvailable()

  if (hasCalendar) {
    return (
      <div className="flex min-h-[calc(100dvh-4rem)] flex-col px-4 pb-10 pt-24 sm:px-6 sm:pt-28">
        <div className="mx-auto w-full max-w-[1180px]">
          <div className="overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[#0a0a0a] shadow-[0_24px_80px_rgba(0,0,0,0.45)]">
            <Suspense fallback={<DemoBookingCalendarSkeleton />}>
              <DemoBookingCalendar
                showEventDetails
                className="h-[min(82dvh,860px)] min-h-[560px]"
              />
            </Suspense>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="px-6 pb-16 pt-24 sm:pb-24 sm:pt-28">
      <RequestDemoForm fromOnboarding={fromOnboarding} />
    </div>
  )
}

export default function RequestDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center px-6 pt-24">
          <DemoBookingCalendarSkeleton />
        </div>
      }
    >
      <RequestDemoContent />
    </Suspense>
  )
}
