'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { getCalLink } from '@/config/demo-booking'
import { cn } from '@/lib/utils'

const HERO_SELECTOR = '.sn-cosmos-hero-inner[data-landing-snap]'
/** Appear as soon as the hero starts leaving the viewport. */
const SHOW_WHEN_HERO_BELOW = 0.9

const springIn = { type: 'spring' as const, stiffness: 380, damping: 28, mass: 0.85 }

/**
 * Single floating “Book a demo” CTA — fades in after scrolling past the hero.
 * Portaled to document.body so fixed positioning stays viewport-relative.
 */
export function FloatingBookDemoBar() {
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const calLink = getCalLink()

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const hero = document.querySelector(HERO_SELECTOR)
    if (!hero) {
      const onScroll = () => setVisible(window.scrollY > 16)
      onScroll()
      window.addEventListener('scroll', onScroll, { passive: true })
      return () => window.removeEventListener('scroll', onScroll)
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(entry.intersectionRatio < SHOW_WHEN_HERO_BELOW)
      },
      { threshold: [0, 0.25, 0.5, 0.75, 0.9, 1] },
    )
    observer.observe(hero)
    return () => observer.disconnect()
  }, [])

  if (!mounted) return null

  const buttonClass = cn(
    'group inline-flex items-center gap-2.5 rounded-full px-5 py-3',
    'bg-[#4f8ef7] text-[15px] font-bold text-white',
    'shadow-[0_0_0_1px_rgba(79,142,247,0.28),0_12px_40px_-10px_rgba(79,142,247,0.55),0_8px_24px_rgba(0,0,0,0.35)]',
    'transition-[background,box-shadow,transform] duration-200',
    'hover:bg-[#3d7de0] hover:shadow-[0_0_0_1px_rgba(79,142,247,0.4),0_16px_48px_-8px_rgba(79,142,247,0.65),0_10px_28px_rgba(0,0,0,0.4)]',
    'active:scale-[0.97]',
  )

  const label = (
    <>
      Book a demo
      <ArrowRight
        className="size-4 transition-transform duration-200 group-hover:translate-x-0.5"
        strokeWidth={2.25}
        aria-hidden
      />
    </>
  )

  return createPortal(
    <AnimatePresence>
      {visible ? (
        <motion.div
          key="floating-book-demo"
          role="region"
          aria-label="Book a demo"
          initial={{ opacity: 0, x: '-50%', y: 'calc(-50% + 28px)', scale: 0.88, filter: 'blur(8px)' }}
          animate={{ opacity: 1, x: '-50%', y: '-50%', scale: 1, filter: 'blur(0px)' }}
          exit={{ opacity: 0, x: '-50%', y: 'calc(-50% + 16px)', scale: 0.94, filter: 'blur(4px)' }}
          transition={springIn}
          className="pointer-events-auto fixed left-1/2 top-1/2 z-[9998]"
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            {calLink ? (
              <BookDemoButton className={buttonClass}>{label}</BookDemoButton>
            ) : (
              <Link href="/lp/request-demo" className={buttonClass}>
                {label}
              </Link>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
