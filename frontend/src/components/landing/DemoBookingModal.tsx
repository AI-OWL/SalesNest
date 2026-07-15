'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import {
  DemoBookingCalendar,
  useDemoBookingAvailable,
} from '@/components/landing/DemoBookingCalendar'
import { RequestDemoForm } from '@/components/landing/RequestDemoForm'
import { cn } from '@/lib/utils'

type DemoBookingModalProps = {
  open: boolean
  onClose: () => void
}

export function DemoBookingModal({ open, onClose }: DemoBookingModalProps) {
  const hasCalendar = useDemoBookingAvailable()

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="demo-booking-overlay"
          className="fixed inset-0 z-[115] flex items-center justify-center p-4 sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <button
            type="button"
            aria-label="Close booking calendar"
            className="absolute inset-0 bg-black/80 backdrop-blur-[6px]"
            onClick={onClose}
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={hasCalendar ? 'Book a demo' : 'Request a demo'}
            className={cn(
              'relative z-[1] flex w-full flex-col overflow-hidden rounded-2xl border border-[#2a2a2a] bg-[#0a0a0a] shadow-[0_32px_100px_rgba(0,0,0,0.65)]',
              hasCalendar
                ? 'h-[min(92dvh,880px)] max-w-[min(96vw,1180px)]'
                : 'h-auto max-h-[92dvh] max-w-[min(96vw,520px)]',
            )}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 z-20 inline-flex size-10 items-center justify-center rounded-full text-[#e5e7eb] transition-colors hover:bg-white/10 hover:text-white sm:right-4 sm:top-4"
              aria-label="Close"
            >
              <X className="size-5" strokeWidth={1.75} />
            </button>

            {hasCalendar ? (
              <div className="min-h-0 flex-1 pt-1">
                <DemoBookingCalendar showEventDetails className="h-full min-h-[min(88dvh,840px)]" />
              </div>
            ) : (
              <div className="overflow-y-auto px-5 pb-6 pt-12 sm:px-8 sm:pb-8">
                <RequestDemoForm compact />
              </div>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
