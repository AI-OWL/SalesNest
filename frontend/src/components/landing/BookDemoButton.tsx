'use client'

import type { ComponentPropsWithoutRef } from 'react'
import { useDemoBooking } from '@/components/landing/DemoBookingProvider'
import { cn } from '@/lib/utils'

type BookDemoButtonProps = ComponentPropsWithoutRef<'button'> & {
  /** When false, falls back to navigation (for pages outside the provider). */
  preferModal?: boolean
  fallbackHref?: string
}

export function BookDemoButton({
  className,
  children,
  onClick,
  preferModal = true,
  fallbackHref = '/lp/request-demo',
  type = 'button',
  ...props
}: BookDemoButtonProps) {
  const { openDemoBooking } = useDemoBooking()

  return (
    <button
      type={type}
      className={cn(className)}
      onClick={(event) => {
        onClick?.(event)
        if (event.defaultPrevented) return
        if (preferModal) {
          openDemoBooking()
          return
        }
        window.location.href = fallbackHref
      }}
      {...props}
    >
      {children}
    </button>
  )
}
