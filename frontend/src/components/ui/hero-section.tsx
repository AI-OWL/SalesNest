'use client'

/**
 * Legacy animated blueprint hero removed , landing uses `NexusHero` from
 * `hero-section-nexus.tsx`. This file keeps shared CTAs for reuse.
 */

import Link from 'next/link'
import { ArrowRight, Play } from 'lucide-react'

const TEAL = '#2DD4BF'
const colors = { 100: '#e6e1d7' }

export function SalesNestHeroFooter() {
  return (
    <>
      <Link
        href="/onboarding"
        className="inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-sm font-semibold shadow-lg transition hover:brightness-110"
        style={{ background: TEAL, color: '#0D1117', boxShadow: '0 12px 40px rgba(45,212,191,0.2)' }}
      >
        Get started free
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <Link
        href="/lp/request-demo"
        className="inline-flex items-center gap-3 rounded-xl border px-5 py-3 text-sm transition hover:bg-white/[0.04]"
        style={{ borderColor: 'rgba(200,180,160,0.25)', color: colors[100] }}
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15">
          <Play className="ml-0.5 h-3.5 w-3.5" aria-hidden />
        </span>
        Watch demo
      </Link>
    </>
  )
}
