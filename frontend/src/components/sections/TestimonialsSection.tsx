'use client'

import { TestimonialCarousel } from '@/components/ui/profile-card-testimonial-carousel'

export function TestimonialsSection() {
  return (
    <section
      id="testimonials"
      className="relative overflow-hidden px-[clamp(24px,5vw,48px)] py-[clamp(4rem,10vh,7rem)]"
    >
      <div
        className="pointer-events-none absolute left-1/2 top-[28%] h-[min(40vw,280px)] w-[min(80vw,640px)] -translate-x-1/2 bg-[radial-gradient(ellipse_at_center,rgba(79,142,247,0.1)_0%,transparent_70%)]"
        aria-hidden
      />
      <div className="relative mx-auto mb-10 max-w-2xl text-center">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.32em] text-[#505058]">
          Proof
        </p>
        <h2 className="mt-3 font-display text-[clamp(28px,4vw,44px)] font-bold tracking-[-0.035em] text-[color:var(--text)]">
          Teams that{' '}
          <em className="not-italic text-[#4f8ef7] [font-style:italic]">ramp faster</em>
        </h2>
        <p className="mt-3 text-[15px] text-[color:var(--text-40)]">
          Tap play. Hear what changed when the team trained like the deal was live.
        </p>
      </div>
      <TestimonialCarousel />
    </section>
  )
}
