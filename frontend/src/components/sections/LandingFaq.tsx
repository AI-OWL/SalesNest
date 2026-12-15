'use client'

import { FAQ } from '@/components/ui/faq-section'

/**
 * Audience-tabbed FAQ on the #F6F7FA architectural canvas.
 */
export function LandingFaq() {
  return (
    <section
      id="faq"
      className="relative z-10 overflow-hidden bg-[#F6F7FA] py-20 sm:py-28"
      aria-label="Frequently asked questions"
    >
      <FAQ />
    </section>
  )
}
