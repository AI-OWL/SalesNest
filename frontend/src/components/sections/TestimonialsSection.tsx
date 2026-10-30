'use client'

import { TestimonialCarousel } from '@/components/ui/profile-card-testimonial-carousel'

export function TestimonialsSection() {
  return (
    <section
      id="testimonials"
      className="relative flex h-full min-h-0 flex-col overflow-hidden px-[clamp(16px,4vw,48px)] pb-[clamp(0.75rem,2vh,1.5rem)] pt-[4.75rem]"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-[28%] h-[min(40vw,280px)] w-[min(80vw,640px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.1)_0%,transparent_70%)]"
        aria-hidden
      />
      <div className="relative mx-auto mb-4 w-full max-w-2xl shrink-0 text-center sm:mb-6">
        <p className="reveal font-mono text-sn-xs font-medium uppercase tracking-[0.32em] text-[#505058]">
          Proof
        </p>
        <h2 className="reveal reveal-delay-1 mt-2 font-display text-[clamp(1.55rem,3vw,2.5rem)] font-bold leading-[1.12] tracking-[-0.035em] text-[color:var(--text)]">
          Teams that{' '}
          <span className="text-[#4f8ef7]">train everyone</span>
        </h2>
        <p className="reveal reveal-delay-2 mt-3 text-sn-base text-[color:var(--text-40)]">
          Tap play. Hear what changed when new and tenured reps trained like the deal was live.
        </p>
      </div>
      <div className="flex min-h-0 flex-1 items-center">
        <TestimonialCarousel />
      </div>
    </section>
  )
}
