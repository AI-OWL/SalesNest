'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect } from 'react'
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
  console.log('[DEMO-DEBUG] DemoBookingModal render, open =', open, 'hasCalendar =', hasCalendar)

  useEffect(() => {
    if (open) console.log('[DEMO-DEBUG] DemoBookingModal MOUNTED overlay, branch =', hasCalendar ? 'calendar' : 'form')
  }, [open, hasCalendar])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      const overlay = document.querySelector('[role="dialog"]')
      console.log('[DEMO-DEBUG] dialog element:', overlay)
      console.log('[DEMO-DEBUG] dialog computed bg:', overlay ? getComputedStyle(overlay).backgroundColor : 'none')
      const calEmbed = document.querySelector('iframe.cal-embed, cal-inline, cal-modal-box')
      console.log('[DEMO-DEBUG] cal embed element:', calEmbed?.tagName, calEmbed)
      const calModalBox = document.querySelector('cal-modal-box')
      console.log('[DEMO-DEBUG] cal-modal-box present?', !!calModalBox)
    }, 800)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => {
      console.log('[BOX-DEBUG] ===== modal element sizes =====')

      const dialog = document.querySelector('[role="dialog"]')
      if (!dialog) {
        console.log('[BOX-DEBUG] no dialog found')
        return
      }

      // Walk from the dialog down through its subtree, logging boxes with a real size.
      const logEl = (el: Element, label: string) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        console.log(
          `[BOX-DEBUG] ${label}`,
          `<${el.tagName.toLowerCase()}>`,
          `class="${(el.getAttribute('class') || '').slice(0, 80)}"`,
          `size=${Math.round(r.width)}x${Math.round(r.height)}`,
          `bg=${cs.backgroundColor}`,
          `border=${cs.borderWidth} ${cs.borderColor}`,
          el,
        )
      }

      logEl(dialog, 'DIALOG (your shell)')

      // Direct children of the dialog
      Array.from(dialog.children).forEach((child, i) => logEl(child, `dialog.child[${i}]`))

      // Cal wrapper elements
      const calInline = document.querySelector('cal-inline')
      if (calInline) {
        logEl(calInline, 'CAL-INLINE (cal wrapper)')
        Array.from(calInline.children).forEach((c, i) => logEl(c, `cal-inline.child[${i}]`))
      }

      // The actual booker card inside Cal
      const booker = document.querySelector('[data-testid="booker-container"]')
      if (booker) {
        logEl(booker, 'BOOKER-CONTAINER (inner card — the one we keep)')
        if (booker.parentElement) logEl(booker.parentElement, 'BOOKER parent')
        if (booker.parentElement?.parentElement) logEl(booker.parentElement.parentElement, 'BOOKER grandparent')
      }

      console.log('[BOX-DEBUG] ===== end =====')
    }, 1000)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (!open) return
    const colors = ['red', 'lime', 'cyan', 'magenta', 'yellow', 'orange'] as const
    const outlined: HTMLElement[] = []
    let colorIndex = 0

    const t = setTimeout(() => {
      console.log('[OUTLINE-DEBUG] ===== colored outlines =====')

      const dialog = document.querySelector('[role="dialog"]')
      const overlayRoot = dialog?.parentElement
      const calInline = document.querySelector('cal-inline')
      const iframe = document.querySelector('iframe.cal-embed')

      const targets: { label: string; el: Element | null | undefined }[] = [
        { label: 'OVERLAY ROOT (fixed inset-0)', el: overlayRoot },
        { label: 'DIALOG shell', el: dialog },
      ]

      if (dialog) {
        Array.from(dialog.children).forEach((child, i) => {
          targets.push({ label: `dialog.child[${i}]`, el: child })
        })
      }

      targets.push(
        { label: 'CAL-INLINE', el: calInline },
        { label: 'IFRAME.cal-embed', el: iframe },
      )

      for (const { label, el } of targets) {
        if (!el || !(el instanceof HTMLElement)) {
          console.log(`[OUTLINE-DEBUG] ${label}: not found`)
          continue
        }

        const color = colors[colorIndex % colors.length]
        colorIndex += 1

        el.style.outline = `3px solid ${color}`
        el.style.outlineOffset = '-3px'
        outlined.push(el)

        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        console.log(
          `[OUTLINE-DEBUG] ${label}`,
          `color=${color}`,
          `<${el.tagName.toLowerCase()}>`,
          `size=${Math.round(r.width)}x${Math.round(r.height)}`,
          `bg=${cs.backgroundColor}`,
          `border=${cs.borderWidth} ${cs.borderColor}`,
          `boxShadow=${cs.boxShadow}`,
          el,
        )
      }

      console.log('[OUTLINE-DEBUG] ===== end =====')
    }, 1200)

    return () => {
      clearTimeout(t)
      for (const el of outlined) {
        el.style.outline = ''
        el.style.outlineOffset = ''
      }
    }
  }, [open])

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
            aria-label={hasCalendar ? 'Book a demo' : 'Request a demo'}
            className={cn(
              'relative z-[1] flex w-full flex-col overflow-hidden',
              hasCalendar
                ? 'w-[1040px] max-w-[96vw] h-auto max-h-[92dvh] bg-transparent'
                : 'h-auto max-h-[92dvh] max-w-[min(96vw,520px)] rounded-2xl border border-[#2a2a2a] bg-[#0a0a0a] shadow-[0_32px_100px_rgba(0,0,0,0.65)]',
            )}
            initial={{ opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {hasCalendar
              ? (console.log('[DEMO-DEBUG] rendering CALENDAR branch'), (
                  <div className="min-h-0">
                    <DemoBookingCalendar />
                  </div>
                ))
              : (console.log('[DEMO-DEBUG] rendering FORM branch'), (
                  <div className="overflow-y-auto px-5 pb-6 pt-12 sm:px-8 sm:pb-8">
                    <RequestDemoForm compact />
                  </div>
                ))}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}