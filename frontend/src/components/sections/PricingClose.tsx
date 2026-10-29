'use client'

import { ArrowRight, CircleCheck } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'

const INCLUDED = [
  'Training tailored to your company and sales process',
  'Realistic voice practice for sales conversations',
  'Turn real sales conversations into training opportunities',
  'Create new training content in minutes',
  'Video supported lessons and training',
  'No setup or onboarding fees',
]

/**
 * Closing section: what every plan includes, plus the demo closer.
 */
export function PricingClose() {
  return (
    <section
      id="pricing"
      className="relative flex h-full min-h-0 flex-col justify-center overflow-y-auto px-[clamp(16px,4vw,48px)] pb-8 pt-20"
    >
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="reveal">
          <p className="font-mono text-sn-xs font-medium uppercase tracking-[0.32em] text-[#505058]">

          </p>
          <h2 className="mt-3 font-display text-[clamp(1.6rem,3vw,2.4rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[color:var(--text)]">
          Built to perform. Designed to scale.
          </h2>
          <p className="mt-3 max-w-xl text-sn-base leading-relaxed text-[color:var(--text-40)]">
          Every plan includes the core SalesNest platform. Pricing scales with usage, team size, and organizational needs, so SalesNest can grow from a single sales team to an entire organization.

          </p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {INCLUDED.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-sm text-[color:var(--text)]">
                <CircleCheck className="mt-0.5 size-4 shrink-0 text-[#4f8ef7]" aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="reveal reveal-delay-2 rounded-2xl border border-[color:var(--border)] bg-[color:color-mix(in_oklab,var(--bg2)_70%,transparent)] px-7 py-8 text-center backdrop-blur-md">
          <p className="font-mono text-sn-xs font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
            Get started
          </p>
          <h3 className="mt-4 font-display text-[clamp(26px,3vw,36px)] font-bold tracking-[-0.04em] text-[color:var(--text)]">
            Ready to make performance repeatable?
          </h3>
          <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-[color:var(--text-40)]">
            Every deal starts with a walkthrough so the plan matches your rooftops, not a generic checkout.
          </p>
          <div className="mt-7 flex justify-center">
            <BookDemoButton className="inline-flex items-center gap-2 rounded-xl border-0 bg-[#4f8ef7] px-7 py-3.5 text-sn-base font-bold text-white shadow-[0_14px_44px_-10px_rgba(79,142,247,0.55)] hover:bg-[#3d7de0]">
              Book a discovery call
              <ArrowRight className="h-4 w-4" aria-hidden />
            </BookDemoButton>
          </div>
        </div>
      </div>
    </section>
  )
}
