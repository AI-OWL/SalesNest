'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import { ArrowRight, BookOpen, ShieldCheck, Target, Users } from 'lucide-react'

type CompanyMenuItem = {
  icon: LucideIcon
  title: string
  body: string
  href: string
}

const ABOUT_ITEMS: CompanyMenuItem[] = [
  {
    icon: BookOpen,
    title: 'Our Story',
    body: 'Why we built SalesNest and the problem we set out to solve.',
    href: '/lp/company',
  },
  {
    icon: Target,
    title: 'Our Mission',
    body: 'Make great sales performance easier to develop, measure, and repeat.',
    href: '/lp/company',
  },
]

const TRUST_ITEMS: CompanyMenuItem[] = [
  {
    icon: ShieldCheck,
    title: 'Security & Privacy',
    body: 'How SalesNest protects company and customer information.',
    href: '/lp/product/security',
  },
  {
    icon: Users,
    title: 'Contact',
    body: 'Talk with our team about SalesNest, partnerships, or support.',
    href: '/lp/request-demo',
  },
]

function MegaCompanyCard({
  item,
  onNavigate,
}: {
  item: CompanyMenuItem
  onNavigate: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="group grid grid-cols-[40px_minmax(0,1fr)] gap-3 rounded-2xl border border-transparent p-2.5 transition-colors hover:border-[color:var(--border)] hover:bg-[color:color-mix(in_oklab,var(--bg3)_55%,transparent)] sm:gap-4 sm:p-3"
    >
      <span
        className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--brand)] transition-colors group-hover:border-[color:color-mix(in_oklab,var(--brand)_42%,transparent)] group-hover:bg-[color:color-mix(in_oklab,var(--brand)_18%,transparent)] sm:size-10"
      >
        <Icon className="size-4 sm:size-5" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold tracking-[-0.02em] text-[color:var(--text)] group-hover:text-[color:var(--brand)] sm:text-base">
          {item.title}
        </span>
        <span className="mt-1 block text-sm leading-relaxed text-[color:var(--text-subhead)]">
          {item.body}
        </span>
      </span>
    </Link>
  )
}

function CompanyPurposeWave() {
  return (
    <svg
      className="pointer-events-none absolute bottom-0 left-0 w-full text-[color:color-mix(in_oklab,var(--brand)_14%,transparent)]"
      viewBox="0 0 360 72"
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        fill="currentColor"
        d="M0 48 C60 24 120 56 180 40 C240 24 300 52 360 36 L360 72 L0 72 Z"
      />
      <path
        fill="currentColor"
        fillOpacity="0.55"
        d="M0 58 C72 42 144 64 216 50 C288 36 324 54 360 46 L360 72 L0 72 Z"
      />
    </svg>
  )
}

export function CompanyMegaMenuPanel({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center">
      <div className="mx-auto grid w-full max-w-[1180px] flex-1 grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8">
        <div className="landing-mega-aside border-b pb-6 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
          <p className="border-l-2 border-[color:var(--brand)] pl-4 text-lg font-extrabold tracking-[-0.03em] text-[color:var(--text)]">
            Company
          </p>
          <p className="mt-4 pl-4 text-sm leading-relaxed text-[color:var(--text-subhead)]">
            Learn about the team, vision, and principles behind SalesNest.
          </p>
          <Link
            href="/lp/company"
            onClick={onNavigate}
            className="mt-5 inline-flex items-center gap-1 pl-4 text-sm font-semibold text-[color:var(--brand)] transition-colors hover:text-[color:var(--brand-hover)]"
          >
            About SalesNest
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>

        <div className="space-y-7">
          <div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
              About
            </p>
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {ABOUT_ITEMS.map((item) => (
                <MegaCompanyCard key={item.title} item={item} onNavigate={onNavigate} />
              ))}
            </div>
          </div>

          <div>
            <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
              Trust & company
            </p>
            <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
              {TRUST_ITEMS.map((item) => (
                <MegaCompanyCard key={item.title} item={item} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full shrink-0 p-6 lg:w-auto lg:p-8 lg:pl-4 lg:pr-8">
        <aside className="landing-mega-company-panel relative mx-auto flex w-full max-w-[360px] flex-col overflow-hidden p-5 sm:p-6 lg:mx-0">
          <CompanyPurposeWave />
          <div className="relative z-[1]">
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.28em] text-[#4f8ef7]">
              OUR PURPOSE
            </p>
            <h3 className="mt-3 text-xl font-extrabold leading-snug tracking-[-0.03em] text-[color:var(--text)]">
              Building the standard for modern sales development.
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[color:var(--text-subhead)]">
              SalesNest was created to help organizations develop stronger sales teams through consistent
              training, realistic practice, and measurable performance.
            </p>
            <Link
              href="/lp/company"
              onClick={onNavigate}
              className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[color:var(--brand-hover)]"
            >
              About SalesNest
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
