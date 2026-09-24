'use client'

import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  BarChart3,
  Building2,
  GraduationCap,
  MapPin,
  Mic2,
  Puzzle,
  Settings,
  Shield,
  Users,
} from 'lucide-react'
import { ProductPlatformMockup } from '@/components/nav/ProductPlatformMockup'

type CapabilityItem = {
  icon: LucideIcon
  title: string
  body: string
  href: string
}

const CORE_CAPABILITIES: CapabilityItem[] = [
  {
    icon: GraduationCap,
    title: 'Train',
    body: 'Build training around your products, process, and sales standards.',
    href: '/lp/product/ai-module-builder',
  },
  {
    icon: Mic2,
    title: 'Practice',
    body: 'Give reps realistic conversations before they happen with customers.',
    href: '/lp/product/voice-role-play',
  },
  {
    icon: Users,
    title: 'Coach',
    body: 'Turn performance insights into focused coaching opportunities.',
    href: '/lp/product/readiness-analytics',
  },
  {
    icon: BarChart3,
    title: 'Measure',
    body: 'See readiness, progress, and skill gaps across your team.',
    href: '/lp/product/readiness-analytics',
  },
]

const FOR_LEADERS: CapabilityItem[] = [
  {
    icon: Building2,
    title: 'Team Performance',
    body: 'Get visibility into individual and team progress.',
    href: '/lp/product/readiness-analytics',
  },
  {
    icon: MapPin,
    title: 'Multi-Location Management',
    body: 'Create consistency across teams, stores, and locations.',
    href: '/lp/product/multi-location-management',
  },
]

const ADDITIONAL_CAPABILITIES: CapabilityItem[] = [
  {
    icon: Puzzle,
    title: 'Integrations',
    body: 'Connect your tools',
    href: '/lp/product/crm-sync',
  },
  {
    icon: Shield,
    title: 'Security',
    body: 'Enterprise-ready protection',
    href: '/lp/product/security',
  },
  {
    icon: Settings,
    title: 'Administration',
    body: 'Built for scale',
    href: '/lp/product/administration',
  },
]

function MegaCapabilityCard({
  item,
  onNavigate,
}: {
  item: CapabilityItem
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

/** Inline links for Integrations, Security, and Administration — no card boxes. */
function MegaAdditionalCapabilityCard({
  item,
  onNavigate,
}: {
  item: CapabilityItem
  onNavigate: () => void
}) {
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="group block min-w-0 py-1 transition-colors"
    >
      <span className="flex items-center gap-2">
        <Icon
          className="size-4 shrink-0 text-[color:var(--brand)] transition-colors group-hover:text-[color:var(--brand-hover)]"
          aria-hidden
        />
        <span className="text-sm font-extrabold tracking-[-0.02em] text-[color:var(--text)] transition-colors group-hover:text-[color:var(--brand)]">
          {item.title}
        </span>
      </span>
      <span className="mt-1 block pl-6 text-xs leading-relaxed text-[color:var(--text-subhead)]">
        {item.body}
      </span>
    </Link>
  )
}

export function ProductMegaMenuPanel({ onNavigate }: { onNavigate: () => void }) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-center">
      <div className="mx-auto grid w-full max-w-[1180px] flex-1 grid-cols-1 gap-8 px-6 py-8 lg:grid-cols-[220px_minmax(0,1fr)] lg:px-8">
      <div className="landing-mega-aside border-b pb-6 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
        <p className="border-l-2 border-[color:var(--brand)] pl-4 text-lg font-extrabold tracking-[-0.03em] text-[color:var(--text)]">
          Product
        </p>
        <p className="mt-4 pl-4 text-sm leading-relaxed text-[color:var(--text-subhead)]">
          A complete platform to train, practice, coach, and measure your sales team — all in one
          place.
        </p>
        <Link
          href="/lp/product"
          onClick={onNavigate}
          className="mt-5 inline-flex items-center gap-1 pl-4 text-sm font-semibold text-[color:var(--brand)] transition-colors hover:text-[color:var(--brand-hover)]"
        >
          Explore all product features
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      <div className="space-y-7">
        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
            Core capabilities
          </p>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {CORE_CAPABILITIES.map((item) => (
              <MegaCapabilityCard key={item.title} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>

        <div>
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
            For leaders
          </p>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            {FOR_LEADERS.map((item) => (
              <MegaCapabilityCard key={item.title} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>

        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-40)]">
            Additional capabilities
          </p>
          <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
            {ADDITIONAL_CAPABILITIES.map((item) => (
              <MegaAdditionalCapabilityCard key={item.title} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </div>
      </div>

      <div className="w-full shrink-0 p-6 lg:w-auto lg:p-8 lg:pl-4 lg:pr-8">
      <aside className="landing-mega-platform-panel mx-auto flex w-full max-w-[360px] flex-col p-5 sm:p-6 lg:mx-0">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.28em] text-[#4f8ef7]">
          THE SALESNEST PLATFORM
        </p>
        <h3 className="mt-3 text-xl font-extrabold leading-snug tracking-[-0.03em] text-[color:var(--text)]">
          Turn your sales standard into repeatable performance.
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-[color:var(--text-subhead)]">
          See how SalesNest brings training, practice, coaching, and performance visibility into one
          platform.
        </p>
        <Link
          href="/auth/login"
          onClick={onNavigate}
          className="mt-5 inline-flex w-fit items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[color:var(--brand-hover)]"
        >
          Explore the platform
          <ArrowRight className="size-4" aria-hidden />
        </Link>
        <ProductPlatformMockup className="mt-6" />
      </aside>
      </div>
    </div>
  )
}
