'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { DemoBookingModal } from '@/components/landing/DemoBookingModal'
import { isDemoBookingConfigured } from '@/config/demo-booking'

type DemoBookingContextValue = {
  open: boolean
  openDemoBooking: () => void
  closeDemoBooking: () => void
  isConfigured: boolean
}

const DemoBookingContext = createContext<DemoBookingContextValue | null>(null)

export function useDemoBooking(): DemoBookingContextValue {
  const ctx = useContext(DemoBookingContext)
  if (!ctx) {
    throw new Error('useDemoBooking must be used within DemoBookingProvider')
  }
  return ctx
}

export function DemoBookingProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const configured = isDemoBookingConfigured()
  console.log('[DEMO-DEBUG] Provider render, open =', open)

  const openDemoBooking = useCallback(() => {
    console.log('[DEMO-DEBUG] Provider: openDemoBooking() called → open=true')
    setOpen(true)
  }, [])

  const closeDemoBooking = useCallback(() => {
    setOpen(false)
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDemoBooking()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, closeDemoBooking])

  const value = useMemo(
    () => ({
      open,
      openDemoBooking,
      closeDemoBooking,
      isConfigured: configured,
    }),
    [open, openDemoBooking, closeDemoBooking, configured],
  )

  return (
    <DemoBookingContext.Provider value={value}>
      {children}
      <DemoBookingModal open={open} onClose={closeDemoBooking} />
    </DemoBookingContext.Provider>
  )
}
