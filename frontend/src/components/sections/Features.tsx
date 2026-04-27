'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type FeatureBlock = {
  id: string
  leftLabel: string
  rightLabel: string
  title: ReactNode
}

const blocks: FeatureBlock[] = [
  {
    id: 'dna',
    leftLabel: 'Foundation',
    rightLabel: 'DNA Engine',
    title: (
      <>
        Capture your team&apos;s
        <br />
        operating DNA
      </>
    ),
  },
  {
    id: 'voice',
    leftLabel: 'Practice',
    rightLabel: 'AI Voice',
    title: (
      <>
        Coach every rep
        <br />
        in live simulation
      </>
    ),
  },
  {
    id: 'intel',
    leftLabel: 'Execution',
    rightLabel: 'Call Intel',
    title: (
      <>
        Pre-call to post-call
        <br />
        intelligence in one flow
      </>
    ),
  },
  {
    id: 'reporting',
    leftLabel: 'Managers',
    rightLabel: 'Reporting',
    title: (
      <>
        Automatic reports
        <br />
        without dashboard work
      </>
    ),
  },
]

/**
 * Capabilities walkthrough — normal document scroll (no pinned / sticky stage).
 * Replaces the previous full-screen scroll FX so the section scrolls with the landing page.
 */
export function Features() {
  return (
    <section id="features" className="relative border-y border-[color:var(--line)] bg-[var(--bg)] text-[color:var(--t1)]">
      <div className="mx-auto max-w-6xl px-6 pb-10 pt-16 text-center md:pb-14 md:pt-20">
        <div className="section-eyebrow">What we build for you</div>
        <h2 className="mt-2 text-balance font-semibold leading-[0.98] tracking-tight text-[color:var(--t1)] [font-size:clamp(1.35rem,4.2vw,3.25rem)]">
          <span className="block">From chaos to a team that</span>
          <span className="block text-[color:var(--blue)]">trains itself</span>
        </h2>
      </div>

      <div className="mx-auto max-w-6xl px-6 pb-16 md:pb-24">
        {blocks.map((s, i) => (
          <article
            key={s.id}
            className={cn(
              'relative overflow-hidden border-t border-[color:var(--line)] py-14 md:min-h-[min(72vh,720px)] md:py-20',
            )}
          >
            <div
              className={cn('pointer-events-none absolute inset-0 -z-10', i % 2 === 0 ? 'bg-[var(--bg)]' : 'bg-[var(--s1)]')}
              aria-hidden
            />

            <div className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)_minmax(0,0.9fr)] md:gap-x-10 md:gap-y-6">
              <p
                className="text-left text-[11px] font-medium uppercase tracking-[0.2em] md:text-[12px]"
                style={{ color: 'var(--t3)' }}
              >
                {s.leftLabel}
              </p>
              <h3
                className="text-balance text-left font-semibold leading-tight tracking-tight md:text-center [font-size:clamp(1.5rem,2.8vw,2.75rem)]"
                style={{ color: 'var(--t1)' }}
              >
                {s.title}
              </h3>
              <p
                className="text-left text-[11px] font-medium uppercase tracking-[0.2em] md:text-right md:text-[12px]"
                style={{ color: 'var(--t3)' }}
              >
                {s.rightLabel}
              </p>
            </div>
          </article>
        ))}
      </div>

      <div className="border-t border-[color:var(--line)] py-8 text-center" style={{ color: 'var(--t3)', fontSize: '11px' }}>
        SalesNest
      </div>
    </section>
  )
}
