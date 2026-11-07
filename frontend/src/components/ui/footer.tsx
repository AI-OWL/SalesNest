'use client'

import Link from 'next/link'
import { DIcons } from 'dicons'
import { useTheme } from 'next-themes'
import type { ComponentType } from 'react'
import { SalesNestLogo } from '@/components/layout/SalesNestLogo'

function handleScrollTop() {
  window.scroll({
    top: 0,
    behavior: 'smooth',
  })
}

type IconProps = { className?: string; strokeWidth?: number }
const Icons = DIcons as unknown as Record<string, ComponentType<IconProps>>

function Icon({
  name,
  className,
  strokeWidth,
}: {
  name: string
  className?: string
  strokeWidth?: number
}) {
  const Comp = Icons[name]
  if (!Comp) return null
  return <Comp className={className} strokeWidth={strokeWidth} />
}

const navigation = {
  sections: [
    {
      id: 'product',
      items: [
        { name: 'Features', href: '#features' },
        { name: 'Pricing', href: '#pricing' },
        { name: 'Voice', href: '#voice' },
      ],
    },
    {
      id: 'journey',
      items: [
        { name: 'Journey', href: '#journey' },
        { name: 'Teams', href: '#teams' },
        { name: 'Contact', href: '#cta' },
      ],
    },
    {
      id: 'resources',
      items: [
        { name: 'Get Started', href: '/auth/login?tab=create' },
        { name: 'Log in', href: '/auth/login' },
        { name: 'Demo', href: '/lp/request-demo' },
      ],
    },
    {
      id: 'legal',
      items: [
        { name: 'Privacy', href: '/privacy' },
        { name: 'Terms', href: '/terms' },
        { name: 'Support', href: 'mailto:info@salesnest.org?subject=Support' },
      ],
    },
  ],
}

const underline =
  'rounded-xl border border-dotted border-white/20 p-2 transition-transform hover:-translate-y-0.5 hover:border-white/40'

function ThemeToggle() {
  const { setTheme } = useTheme()

  return (
    <div className="flex items-center justify-center">
      <div className="flex items-center rounded-full border border-dotted border-white/30 bg-white/[0.02] px-2 py-1">
        <button
          onClick={() => setTheme('light')}
          className="mr-3 rounded-full bg-black p-2 text-white dark:bg-background dark:text-white"
          aria-label="Switch to light theme"
          type="button"
        >
          <Icon name="Sun" className="h-5 w-5" strokeWidth={1} />
        </button>

        <button type="button" onClick={handleScrollTop} aria-label="Scroll to top">
          <Icon name="ArrowUp" className="h-3 w-3 text-white/80" />
        </button>

        <button
          onClick={() => setTheme('dark')}
          className="ml-3 rounded-full p-2 text-black dark:bg-black dark:text-white"
          aria-label="Switch to dark theme"
          type="button"
        >
          <Icon name="Moon" className="h-5 w-5" strokeWidth={1} />
        </button>
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="mx-auto w-full border-b border-t border-white/10 px-2 text-white/80">
      <div className="relative mx-auto grid max-w-7xl items-center justify-center gap-4 px-6 pb-0 pt-6 md:flex">
        <Link href="/" aria-label="SalesNest home">
          <SalesNestLogo variant="full" className="text-base sm:text-lg" />
        </Link>
        <p className="bg-transparent text-center text-xs leading-4 text-white/60 md:text-left">
          SalesNest helps enablement teams build repeatable training systems with Hatch-driven coaching, reporting, and
          role-based ramp plans. We focus on clarity over complexity, so managers and reps can improve fast.
        </p>
      </div>

      <div className="mx-auto max-w-7xl px-6 py-6">
        <div className="border-b border-dotted border-white/20" />
        <div className="py-6">
          <div className="grid grid-cols-2 gap-4 leading-6 md:flex md:flex-row md:justify-between">
            {navigation.sections.map((section) => (
              <div key={section.id}>
                <ul role="list" className="flex flex-col space-y-1.5">
                  {section.items.map((item) => (
                    <li key={item.name} className="flow-root">
                      {item.href.startsWith('/') ? (
                        <Link
                          href={item.href}
                          className="text-sm text-white/60 transition-colors hover:text-white md:text-xs"
                        >
                          {item.name}
                        </Link>
                      ) : (
                        <a
                          href={item.href}
                          className="text-sm text-white/60 transition-colors hover:text-white md:text-xs"
                          target={item.href.startsWith('http') ? '_blank' : undefined}
                          rel={item.href.startsWith('http') ? 'noreferrer' : undefined}
                        >
                          {item.name}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="border-b border-dotted border-white/20" />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-4 px-6 py-4">
        <div className="flex flex-wrap items-center justify-center gap-3.5">
          <a aria-label="Mail" href="mailto:info@salesnest.org" className={underline}>
            <Icon name="Mail" className="h-5 w-5" />
          </a>
          <a aria-label="X" href="https://x.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="X" className="h-5 w-5" />
          </a>
          <a aria-label="Instagram" href="https://instagram.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="Instagram" className="h-5 w-5" />
          </a>
          <a aria-label="Threads" href="https://threads.net" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="Threads" className="h-5 w-5" />
          </a>
          <a aria-label="WhatsApp" href="https://whatsapp.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="WhatsApp" className="h-5 w-5" />
          </a>
          <a aria-label="Behance" href="https://behance.net" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="Behance" className="h-5 w-5" />
          </a>
          <a aria-label="Facebook" href="https://facebook.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="Facebook" className="h-5 w-5" />
          </a>
          <a aria-label="LinkedIn" href="https://linkedin.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="LinkedIn" className="h-5 w-5" />
          </a>
          <a aria-label="YouTube" href="https://youtube.com" rel="noreferrer" target="_blank" className={underline}>
            <Icon name="YouTube" className="h-5 w-5" />
          </a>
        </div>
        <ThemeToggle />
      </div>

      <div className="mx-auto mb-5 mt-4 flex max-w-7xl flex-col justify-between text-center text-xs">
        <div className="flex flex-row flex-wrap items-center justify-center gap-1 text-white/55">
          <span>© {new Date().getFullYear()} SalesNest LLC. All rights reserved.</span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">Made with</span>
          <Icon name="Heart" className="mx-1 hidden h-4 w-4 animate-pulse text-red-500 sm:inline" />
          <span className="hidden sm:inline">by</span>
          <span className="cursor-pointer font-bold text-white transition-colors hover:text-teal-400">
            <Link aria-label="SalesNest LLC home" href="/">
              SalesNest LLC
            </Link>
          </span>
        </div>
      </div>
    </footer>
  )
}

export default ThemeToggle
