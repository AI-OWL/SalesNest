'use client'

import { TestimonialCarousel } from '@/components/ui/profile-card-testimonial-carousel'
import { EyebrowPill } from '@/components/landing/DribbblePrimitives'

export function TestimonialsSection() {
  return (
    <section
      id="testimonials"
      className="relative overflow-hidden bg-[#F6F7FA] py-20 sm:py-28"
    >
      <div className="relative mx-auto flex w-full max-w-6xl flex-col items-center px-5 sm:px-8">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <EyebrowPill>Proof</EyebrowPill>
          <h2 className="mt-6 font-display text-[clamp(1.85rem,4vw,3.05rem)] font-semibold leading-[1.1] tracking-[-0.032em] text-[#020202]">
            Teams that{' '}
            <span className="text-[#8E8F98]">train everyone</span>
          </h2>
          <p className="mt-4 text-[0.98rem] text-[#5F6063] sm:text-[1.04rem]">
            Tap play. Hear what changed when new and tenured reps trained like the deal was live.
          </p>
        </div>

        <div className="w-full">
          <TestimonialCarousel />
        </div>
      </div>
    </section>
  )
}
