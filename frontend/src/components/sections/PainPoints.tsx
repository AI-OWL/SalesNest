'use client'

import { FeatureSteps, type FeatureStepItem } from '@/components/ui/feature-section'
import { PainPointIllustration } from '@/components/sections/PainPointIllustration'

const features: FeatureStepItem[] = [
  {
    step: 'Training',
    title: 'Inconsistent Training',
    content:
      'Every rep may receive a different version of what great looks like. Same company, four “right” ways to sell.',
    illustration: <PainPointIllustration id="training" />,
  },
  {
    step: 'Visibility',
    title: 'Limited Visibility',
    content:
      'Skill gaps stay hidden until they hit the forecast, after the call that would have told you is already gone.',
    illustration: <PainPointIllustration id="visibility" />,
  },
  {
    step: 'Coaching',
    title: 'Limited Coaching Capacity',
    content:
      'You cannot sit on every call. Calendars fill. Coaching becomes a privilege, not a system.',
    illustration: <PainPointIllustration id="coaching" />,
  },
  {
    step: 'Revenue',
    title: 'Live Revenue Risk',
    content:
      'Discovery, objections, qualification get practiced in the one place you cannot afford to practice: with the buyer.',
    illustration: <PainPointIllustration id="revenue" />,
  },
]

export function PainPoints() {
  return (
    <section id="pain-points">
      <p className="mb-[-1.5rem] pt-6 text-center font-[family-name:var(--font-mono)] text-[10px] font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
        Sound familiar?
      </p>
      <FeatureSteps
        features={features}
        autoPlayInterval={4000}
        imageHeight="lg:h-[440px]"
        title={
          <>
            Great selling exists on your team.{' '}
            <em className="not-italic text-[#4f8ef7] [font-style:italic]">It just doesn’t happen consistently.</em>
          </>
        }
      />
    </section>
  )
}
