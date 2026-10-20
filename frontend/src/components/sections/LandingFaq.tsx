'use client'

import { FAQ } from '@/components/ui/faq-section'

/**
 * Landing snap screen — audience tabbed FAQ before Pricing.
 */
export function LandingFaq() {
  return (
    <section
      id="faq"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-white"
      aria-label="Frequently asked questions"
    >
      <div className="w-full pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))] pb-[clamp(0.75rem,2vh,1.5rem)]">
        <FAQ compact />
      </div>
    </section>
  )
}
