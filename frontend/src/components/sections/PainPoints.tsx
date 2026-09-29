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
      'Discovery, objections, qualification get practiced in the one place you cannot afford to practice: with the prospect.',
    illustration: <PainPointIllustration id="revenue" />,
  },
]

export function PainPoints() {
  return (
    <section id="pain-points" className="flex h-full min-h-0 flex-col overflow-hidden">
      <p className="shrink-0 pt-[4.75rem] text-center font-[family-name:var(--font-mono)] text-sn-xs font-medium uppercase tracking-[0.32em] text-[#4f8ef7]">
        Sound familiar?
      </p>
      <FeatureSteps
        features={features}
        autoPlayInterval={4000}
        className="min-h-0 flex-1 !px-[clamp(16px,4vw,48px)] !pb-[clamp(0.75rem,2vh,1.5rem)] !pt-3"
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
