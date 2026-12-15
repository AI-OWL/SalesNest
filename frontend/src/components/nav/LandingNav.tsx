'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import {
  BarChart3,
  BrainCircuit,
  ChevronDown,
  Library,
  Menu,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { CompanyMegaMenuPanel } from '@/components/nav/CompanyMegaMenuPanel'
import { ProductMegaMenuPanel } from '@/components/nav/ProductMegaMenuPanel'

type MegaMenuKey = 'Product' | 'Solutions' | 'Company' | 'Resources'

type NavLink = {
  href: string
  label: string
  megaMenu?: MegaMenuKey
}

const NAV_LINKS: NavLink[] = [
  { href: '/lp/product', label: 'Product', megaMenu: 'Product' },
  { href: '/#pricing', label: 'Solutions', megaMenu: 'Solutions' },
  { href: '/lp/company', label: 'Company', megaMenu: 'Company' },
  { href: '/lp/resources', label: 'Resources', megaMenu: 'Resources' },
]

const MEGA_MENUS = {
  Solutions: {
    eyebrow: 'Solutions',
    asideBody: 'Packages scoped to your team and rollout.',
    title: 'Packages scoped to your team and rollout.',
    cta: 'Get pricing',
    href: '/#pricing',
    groups: [
      {
        label: 'Plans',
        items: [
          {
            icon: Users,
            title: 'Seat based pricing',
            body: 'Based on reps, voice practice, and manager seats.',
          },
          {
            icon: ShieldCheck,
            title: 'Enterprise rollout',
            body: 'CRM integrations, SSO, and launch support for larger teams.',
          },
        ],
      },
    ],
  },
  Resources: {
    eyebrow: 'Resources',
    asideBody: 'Guides for building better sales practice, rollout playbooks, and readiness measurement.',
    title: 'Guides for building better sales practice.',
    cta: 'Open resources',
    href: '/lp/resources',
    groups: [
      {
        label: 'Learn',
        items: [
          { icon: Library, title: 'Resource center', body: 'Playbooks, setup guidance, and rollout ideas.' },
          { icon: BarChart3, title: 'Readiness guides', body: 'How to measure whether training is working.' },
          {
            icon: BrainCircuit,
            title: 'Training notes',
            body: 'Best practices for Company Information and module creation.',
          },
        ],
      },
    ],
  },
} as const

export function LandingNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const [activeMenu, setActiveMenu] = useState<MegaMenuKey | null>(null)

  useEffect(() => {
    const root = document.querySelector<HTMLElement>('.cosmos-landing-root')
    const getScrollTop = () => root?.scrollTop ?? window.scrollY
    const onScroll = () => setScrolled(getScrollTop() > window.innerHeight * 0.55)
    const target: HTMLElement | Window = root ?? window
    target.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => target.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (open) document.body.style.overflow = 'hidden'
    else document.body.style.overflow = ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  const closeMegaMenu = () => setActiveMenu(null)

  return (
    <div className="fixed inset-x-0 top-0 z-[100] flex justify-center">
    <motion.header
      layout
      initial={false}
      animate={{ y: 0, opacity: 1 }}
      transition={{
        opacity: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
        y: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
        layout: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
      }}
      onMouseLeave={() => setActiveMenu(null)}
      className={cn(
        'w-full transition-[background,backdrop-filter,box-shadow,border-radius] duration-300',
        scrolled
          ? 'mt-3 h-14 max-w-[min(92%,72rem)] rounded-2xl border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_94%,transparent)] shadow-[0_12px_32px_color-mix(in_oklab,var(--text)_10%,transparent)] backdrop-blur-xl'
          : 'mt-0 h-16 max-w-full rounded-none border-b border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_88%,transparent)] backdrop-blur-xl',
      )}
    >
      <nav className="relative mx-auto flex h-full w-full max-w-[min(100%,160rem)] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <Link
          href="/"
          className="shrink-0 leading-none"
          onClick={() => setOpen(false)}
          aria-label="SalesNest home"
        >
          <SalesNestLogo variant="full" priority className="text-lg sm:text-xl" />
        </Link>

        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center justify-center gap-1 md:flex lg:gap-2">
          {NAV_LINKS.map(({ href, label, megaMenu }) => (
            <Link
              key={href}
              href={href}
              onMouseEnter={() => setActiveMenu(megaMenu ?? null)}
              onFocus={() => setActiveMenu(megaMenu ?? null)}
              onClick={closeMegaMenu}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-[color:var(--text-40)] transition-colors hover:text-[color:var(--text)]',
                activeMenu === megaMenu && megaMenu && 'text-[color:var(--text)]',
              )}
            >
              {label}
              {megaMenu ? (
                <ChevronDown
                  className={cn(
                    'size-3.5 shrink-0 opacity-70 transition-transform duration-200',
                    activeMenu === megaMenu && 'rotate-180',
                  )}
                  aria-hidden
                />
              ) : null}
            </Link>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <Link
            href="/auth/login"
            className="hidden rounded-md px-3 py-2 text-sm font-medium text-[color:var(--text-40)] transition-colors hover:text-[color:var(--text)] sm:inline-block"
          >
            Log in
          </Link>
          <BookDemoButton
            className="hidden rounded-full bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] px-4 py-2 text-sm font-medium whitespace-nowrap text-white shadow-[0_10px_24px_-8px_rgba(79,158,228,0.65)] transition-all hover:brightness-[1.03] md:inline-block"
          >
            Book a discovery call
          </BookDemoButton>
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[color:var(--text-40)] hover:bg-[color:var(--border)] hover:text-[color:var(--text)] md:hidden"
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
            className="landing-mega-backdrop absolute left-0 right-0 top-full hidden max-h-[calc(100dvh-5rem)] overflow-y-auto overscroll-contain border-y border-[color:var(--border)] text-[color:var(--text)] md:block"
          >
            {activeMenu === 'Product' ? (
              <ProductMegaMenuPanel onNavigate={closeMegaMenu} />
            ) : activeMenu === 'Company' ? (
              <CompanyMegaMenuPanel onNavigate={closeMegaMenu} />
            ) : (
              <div className="mx-auto grid max-w-[1180px] grid-cols-[220px_minmax(0,1fr)_300px] gap-8 px-8 py-8">
                <div className="landing-mega-aside border-r pr-6">
                  <p className="border-l-2 border-[color:var(--brand)] pl-4 text-lg font-extrabold tracking-[-0.03em] text-[color:var(--text)]">
                    {MEGA_MENUS[activeMenu].eyebrow}
                  </p>
                  <p className="mt-4 pl-4 text-sm leading-relaxed text-[color:var(--text-subhead)]">
                    {MEGA_MENUS[activeMenu].asideBody}
                  </p>
                </div>
                <div className="grid gap-7">
                  {MEGA_MENUS[activeMenu].groups.map((group) => (
                    <div key={group.label}>
                      <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
                        {group.label}
                      </p>
                      <div className="grid gap-5 sm:grid-cols-2">
                        {group.items.map((item) => {
                          const Icon = item.icon
                          const itemHref = MEGA_MENUS[activeMenu].href

                          return (
                            <Link
                              key={item.title}
                              href={itemHref}
                              onClick={closeMegaMenu}
                              className="group grid grid-cols-[40px_minmax(0,1fr)] gap-4 rounded-2xl border border-transparent p-3 transition-colors hover:border-[color:var(--border)] hover:bg-[color:color-mix(in_oklab,var(--bg3)_55%,transparent)]"
                            >
                              <span className="flex size-10 items-center justify-center rounded-xl border border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--brand)] transition-colors group-hover:border-[color:color-mix(in_oklab,var(--brand)_42%,transparent)] group-hover:bg-[color:color-mix(in_oklab,var(--brand)_18%,transparent)]">
                                <Icon className="size-5" aria-hidden />
                              </span>
                              <span>
                                <span className="block text-base font-extrabold tracking-[-0.02em] text-[color:var(--text)] group-hover:text-[color:var(--brand)]">
                                  {item.title}
                                </span>
                                <span className="mt-1.5 block text-sm leading-relaxed text-[color:var(--text-subhead)]">
                                  {item.body}
                                </span>
                              </span>
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="landing-mega-card rounded-2xl p-5">
                  <p className="text-lg font-extrabold leading-snug tracking-[-0.03em] text-[color:var(--text)]">
                    {MEGA_MENUS[activeMenu].title}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[color:var(--text-subhead)]">
                    Explore SalesNest without leaving the clean landing page. The menu opens only when
                    you need more detail.
                  </p>
                  <Link
                    href={MEGA_MENUS[activeMenu].href}
                    onClick={closeMegaMenu}
                    className="mt-5 inline-flex rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[color:var(--brand-hover)]"
                  >
                    {MEGA_MENUS[activeMenu].cta}
                  </Link>
                </div>
              </div>
            )}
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
            className="absolute left-0 right-0 top-full overflow-hidden border-b border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_94%,transparent)] backdrop-blur-md md:hidden"
          >
            <div className="flex max-h-[min(70vh,28rem)] flex-col gap-1 overflow-y-auto px-4 py-4">
              {NAV_LINKS.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  className="rounded-lg px-3 py-3 text-base font-medium text-[color:var(--text-40)] transition-colors hover:bg-[color:var(--bg3)] hover:text-[color:var(--text)]"
                  onClick={() => setOpen(false)}
                >
                  {label}
                </Link>
              ))}
              <hr className="my-2 border-[color:var(--border)]" />
              <Link
                href="/auth/login"
                className="rounded-lg px-3 py-3 text-base font-medium text-[color:var(--text-40)] transition-colors hover:bg-[color:var(--bg3)] hover:text-[color:var(--text)]"
                onClick={() => setOpen(false)}
              >
                Log in
              </Link>
              <BookDemoButton
                className="mx-3 mb-2 mt-1 w-[calc(100%-1.5rem)] rounded-lg bg-[var(--brand)] py-3 text-center text-base font-semibold text-white hover:bg-[color:var(--brand-hover)]"
                onClick={() => setOpen(false)}
              >
                Book a discovery call
              </BookDemoButton>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.header>
    </div>
  )
}
