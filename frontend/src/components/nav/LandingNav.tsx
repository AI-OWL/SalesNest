'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV_LINKS = [
  { href: '#features', label: 'Product' },
  { href: '#journey', label: 'Pipeline' },
  { href: '#voice', label: 'Voice' },
  { href: '#teams', label: 'Teams' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#cta', label: 'Contact' },
] as const

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <motion.header
      initial={{ y: -10, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'fixed left-0 right-0 top-0 z-[100] h-16 border-b transition-[background,backdrop-filter,border-color] duration-300',
        scrolled
          ? 'border-white/[0.06] bg-[#0D1117]/72 backdrop-blur-md'
          : 'border-transparent bg-transparent',
      )}
    >
      <nav className="relative mx-auto flex h-full w-full max-w-[min(100%,160rem)] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <Link
          href="/"
          className="shrink-0 font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight text-[var(--text)]"
          onClick={() => setOpen(false)}
        >
          Sales<span className="text-[var(--teal)]">Nest</span>
        </Link>

        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center justify-center gap-1 md:flex lg:gap-2">
          {NAV_LINKS.map(({ href, label }) => (
            <a
              key={href}
              href={href}
              className="rounded-md px-3 py-2 text-sm font-medium text-[rgba(230,225,215,0.78)] transition-colors hover:text-[var(--teal)]"
            >
              {label}
            </a>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/auth/login"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-[rgba(230,225,215,0.78)] transition-colors hover:text-[var(--teal)] sm:inline-block"
          >
            Log in
          </Link>
          <Link
            href="/lp/request-demo"
            className="hidden rounded-md bg-[var(--teal)] px-3 py-2 text-sm font-semibold text-[#0D1117] shadow-sm transition-opacity hover:opacity-90 md:inline-block"
          >
            Book a demo
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[rgba(230,225,215,0.85)] hover:bg-white/5 hover:text-white md:hidden"
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute left-0 right-0 top-full overflow-hidden border-b border-white/[0.06] bg-[#0D1117]/95 backdrop-blur-md md:hidden"
          >
            <div className="flex max-h-[min(70vh,28rem)] flex-col gap-1 overflow-y-auto px-4 py-4">
              {NAV_LINKS.map(({ href, label }) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-lg px-3 py-3 text-base font-medium text-[rgba(230,225,215,0.9)] hover:bg-white/5 hover:text-[var(--teal)]"
                  onClick={() => setOpen(false)}
                >
                  {label}
                </a>
              ))}
              <hr className="my-2 border-white/[0.08]" />
              <Link
                href="/auth/login"
                className="rounded-lg px-3 py-3 text-base font-medium text-[rgba(230,225,215,0.9)] hover:bg-white/5"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
              <Link
                href="/lp/request-demo"
                className="mx-3 mb-2 mt-1 rounded-lg bg-[var(--teal)] py-3 text-center text-base font-semibold text-[#0D1117]"
                onClick={() => setOpen(false)}
              >
                Book a demo
              </Link>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.header>
  )
}
