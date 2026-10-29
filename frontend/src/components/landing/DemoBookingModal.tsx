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
            className="absolute inset-0 bg-black/70 backdrop-blur-[6px]"
            onClick={onClose}
          />

          <button
            type="button"
            onClick={onClose}
            className="fixed right-6 top-6 z-[120] inline-flex size-10 items-center justify-center rounded-full bg-black/40 text-[#e5e7eb] backdrop-blur-sm transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            <X className="size-5" strokeWidth={1.75} />
          </button>

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={hasCalendar ? 'Book a discovery call' : 'Request a demo'}
            className={cn(
              'relative z-[1] flex w-full flex-col overflow-hidden',
              hasCalendar
                ? 'w-[1040px] max-w-[96vw] h-auto max-h-[92dvh] rounded-2xl bg-[#1a1a1a]'
                : 'h-auto max-h-[92dvh] max-w-[min(96vw,520px)] rounded-2xl border border-[#2a2a2a] bg-[#0a0a0a] shadow-[0_32px_100px_rgba(0,0,0,0.65)]',
            )}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {hasCalendar ? (
              <div className="demo-cal-embed min-h-0 bg-[#1a1a1a]">
                <DemoBookingCalendar />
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