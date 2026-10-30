'use client'

import { FAQ } from '@/components/ui/faq-section'

/**
 * Landing snap screen — audience tabbed FAQ before Pricing.
 */
export function LandingFaq() {
  return (
    <section
      id="faq"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-[#f4f7fc]"
      aria-label="Frequently asked questions"
    >
      <div className="reveal flex h-full min-h-0 w-full flex-col justify-center py-[calc(3.75rem+clamp(0.75rem,2vh,1.5rem))]">
        <FAQ />
      </div>
    </section>
  )
}
