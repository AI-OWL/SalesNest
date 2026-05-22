'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { BarChart3, BrainCircuit, Library, Menu, Mic2, Plug, ShieldCheck, Users, X } from 'lucide-react'
import { cn } from '@/lib/utils'

const NAV_LINKS = [
  { href: '/lp/product', label: 'Product' },
  { href: '/lp/company', label: 'Company' },
  { href: '/lp/pricing', label: 'Pricing' },
  { href: '/lp/resources', label: 'Resources' },
] as const

const MEGA_MENUS = {
  Product: {
    eyebrow: 'Product',
    title: 'Train reps from real company context.',
    cta: 'Explore product',
    href: '/lp/product',
    groups: [
      {
        label: 'Platform',
        items: [
          {
            icon: BrainCircuit,
            title: 'Company DNA',
            body: 'Website, documents, and CRM context in one report card.',
            href: '/lp/product/company-dna',
          },
          {
            icon: Library,
            title: 'Hatch module builder',
            body: 'Generate role-based onboarding and practice modules.',
            href: '/lp/product/ai-module-builder',
          },
          {
            icon: Mic2,
            title: 'Voice role-play',
            body: 'Rehearse discovery and objections before real leads.',
            href: '/lp/product/voice-role-play',
          },
        ],
      },
      {
        label: 'For managers',
        items: [
          {
            icon: BarChart3,
            title: 'Readiness analytics',
            body: 'See progress, gaps, and coaching priorities clearly.',
            href: '/lp/product/readiness-analytics',
          },
          {
            icon: Plug,
            title: 'CRM sync',
            body: 'Connect pipeline context to training moments.',
            href: '/lp/product/crm-sync',
          },
        ],
      },
    ],
  },
  Company: {
    eyebrow: 'Company',
    title: 'Built for teams that want practice before pressure.',
    cta: 'About SalesNest',
    href: '/lp/company',
    groups: [
      {
        label: 'Company',
        items: [
          { icon: Users, title: 'Our mission', body: 'Make every rep safer and sharper before pipeline is at risk.' },
          { icon: ShieldCheck, title: 'Trust and privacy', body: 'Designed for responsible Hatch practice and manager visibility.' },
        ],
      },
    ],
  },
  Resources: {
    eyebrow: 'Resources',
    title: 'Guides for building better sales practice.',
    cta: 'Open resources',
    href: '/lp/resources',
    groups: [
      {
        label: 'Learn',
        items: [
          { icon: Library, title: 'Resource center', body: 'Playbooks, setup guidance, and rollout ideas.' },
          { icon: BarChart3, title: 'Readiness guides', body: 'How to measure whether training is working.' },
          { icon: BrainCircuit, title: 'Hatch training notes', body: 'Best practices for Company DNA and module creation.' },
        ],
      },
    ],
  },
  Pricing: {
    eyebrow: 'Pricing',
    title: 'Packages scoped to your team and rollout.',
    cta: 'Get pricing',
    href: '/lp/pricing',
    groups: [
      {
        label: 'Plans',
        items: [
          {
            icon: Users,
            title: 'Seat-based pricing',
            body: 'Based on reps, voice roleplay volume, and manager seats.',
            href: '/lp/pricing',
          },
          {
            icon: ShieldCheck,
            title: 'Enterprise rollout',
            body: 'CRM integrations, SSO, and launch support for larger teams.',
            href: '/lp/pricing',
          },
        ],
      },
    ],
  },
} as const

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeMenu, setActiveMenu] = useState<keyof typeof MEGA_MENUS | null>(null)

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
      onMouseLeave={() => setActiveMenu(null)}
      className={cn(
        'fixed left-0 right-0 top-0 z-[100] h-16 border-b transition-[background,backdrop-filter,border-color] duration-300',
        scrolled
          ? 'border-white/[0.07] bg-[#1C1C1F]/72 backdrop-blur-md'
          : 'border-transparent bg-transparent',
      )}
    >
      <nav className="relative mx-auto flex h-full w-full max-w-[min(100%,160rem)] items-center justify-between gap-4 px-4 sm:px-8 lg:px-12">
        <Link
          href="/"
          className="shrink-0 font-[family-name:var(--font-display)] text-lg font-extrabold tracking-tight text-[#F2F2F7]"
          onClick={() => setOpen(false)}
        >
          SalesNest
        </Link>

        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center justify-center gap-1 md:flex lg:gap-2">
          {NAV_LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onMouseEnter={() =>
                setActiveMenu(
                  label in MEGA_MENUS ? (label as keyof typeof MEGA_MENUS) : null,
                )
              }
              onFocus={() =>
                setActiveMenu(
                  label in MEGA_MENUS ? (label as keyof typeof MEGA_MENUS) : null,
                )
              }
              className={cn(
                'rounded-md px-3 py-2 text-sm font-medium text-[#8E8E9A] transition-colors hover:text-[#F2F2F7]',
                activeMenu === label && 'text-[#F2F2F7]',
              )}
            >
              {label}
            </Link>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/auth/login"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-[#8E8E9A] transition-colors hover:text-[#F2F2F7] sm:inline-block"
          >
            Log in
          </Link>
          <Link
            href="/lp/request-demo"
            className="hidden rounded-md bg-[var(--teal)] px-3 py-2 text-sm font-semibold text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#3D7DE0] md:inline-block"
          >
            Book a demo
          </Link>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#8E8E9A] hover:bg-white/5 hover:text-[#F2F2F7] md:hidden"
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {activeMenu ? (
          <motion.div
            key={activeMenu}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute left-0 right-0 top-full hidden border-y border-white/[0.08] bg-[radial-gradient(760px_240px_at_70%_0%,rgba(79,142,247,0.16),transparent_68%),linear-gradient(180deg,#18181B_0%,#141416_100%)] text-[#F2F2F7] shadow-[0_28px_90px_rgba(0,0,0,0.42)] md:block"
          >
            <div className="mx-auto grid max-w-[1180px] grid-cols-[220px_minmax(0,1fr)_300px] gap-8 px-8 py-8">
              <div className="border-r border-white/[0.08] pr-6">
                <p className="border-l-2 border-[#4F8EF7] pl-4 text-lg font-extrabold tracking-[-0.03em] text-[#F2F2F7]">
                  {MEGA_MENUS[activeMenu].eyebrow}
                </p>
                <p className="mt-4 pl-4 text-sm leading-relaxed text-[#8E8E9A]">
                  Explore the pieces of SalesNest that help reps practice, improve, and prove readiness.
                </p>
              </div>
              <div className="grid gap-7">
                {MEGA_MENUS[activeMenu].groups.map((group) => (
                  <div key={group.label}>
                    <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[#62626C]">{group.label}</p>
                    <div className="grid gap-5 sm:grid-cols-2">
                      {group.items.map((item) => {
                        const Icon = item.icon
                        const itemHref = 'href' in item ? item.href : MEGA_MENUS[activeMenu].href

                        return (
                          <Link
                            key={item.title}
                            href={itemHref}
                            className="group grid grid-cols-[40px_minmax(0,1fr)] gap-4 rounded-2xl border border-transparent p-3 transition-colors hover:border-white/[0.08] hover:bg-white/[0.04]"
                          >
                            <span className="flex size-10 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-[#6FA3FF] transition-colors group-hover:border-[#4F8EF7]/40 group-hover:bg-[#4F8EF7]/12">
                              <Icon className="size-5" aria-hidden />
                            </span>
                            <span>
                              <span className="block text-base font-extrabold tracking-[-0.02em] text-[#F2F2F7] group-hover:text-[#6FA3FF]">
                                {item.title}
                              </span>
                              <span className="mt-1.5 block text-sm leading-relaxed text-[#8E8E9A]">{item.body}</span>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#1C1C1F] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
                <p className="text-lg font-extrabold leading-snug tracking-[-0.03em] text-[#F2F2F7]">{MEGA_MENUS[activeMenu].title}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#8E8E9A]">
                  Explore SalesNest without leaving the clean landing page. The menu opens only when you need more detail.
                </p>
                <Link
                  href={MEGA_MENUS[activeMenu].href}
                  className="mt-5 inline-flex rounded-xl bg-[#4F8EF7] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#3D7DE0]"
                >
                  {MEGA_MENUS[activeMenu].cta}
                </Link>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute left-0 right-0 top-full overflow-hidden border-b border-white/[0.07] bg-[#1C1C1F]/95 backdrop-blur-md md:hidden"
          >
            <div className="flex max-h-[min(70vh,28rem)] flex-col gap-1 overflow-y-auto px-4 py-4">
              {NAV_LINKS.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-lg px-3 py-3 text-base font-medium text-[#8E8E9A] hover:bg-white/5 hover:text-[#F2F2F7]"
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ))}
              <hr className="my-2 border-white/[0.07]" />
              <Link
                href="/auth/login"
                className="rounded-lg px-3 py-3 text-base font-medium text-[#8E8E9A] hover:bg-white/5"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
              <Link
                href="/lp/request-demo"
                className="mx-3 mb-2 mt-1 rounded-lg bg-[var(--teal)] py-3 text-center text-base font-semibold text-[#FFFFFF] hover:bg-[#3D7DE0]"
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
