'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { PhoneCall } from 'lucide-react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { useDemoBooking } from '@/components/landing/DemoBookingProvider'
import { cn } from '@/lib/utils'

export type FaqItem = {
  question: string
  answer: string
}

export type FaqAudience = {
  id: string
  label: string
  items: FaqItem[]
}

export const LANDING_FAQ_AUDIENCES: FaqAudience[] = [
  {
    id: 'owners',
    label: 'Owners',
    items: [
      {
        question: 'How is this different from just hiring more experienced reps?',
        answer:
          'Experienced reps still ramp on your specific offer, your specific objections, and your specific competitors. Every new hire starts from zero on that, no matter how many years of general sales experience they bring.',
      },
      {
        question: 'We have 6 locations. Will this just create 6 different versions of the truth?',
        answer:
          'No. Company Information is set once and shared across every location you choose, with a clear owner and manager permission split so brand level facts stay consistent while local teams keep the flexibility they need.',
      },
      {
        question: 'What happens to our data if we stop paying?',
        answer:
          'You keep access to export your own content, call recordings, and customer data before cancellation. Nothing is held hostage, and nothing of yours is used to train models for other companies.',
      },
      {
        question: 'Is this just another subscription that becomes shelfware in 3 months?',
        answer:
          'That is the actual risk with most training tools. The product is built to surface itself inside the work reps already do, before a real call and inside a real deal, rather than asking anyone to remember to log in separately.',
      },
    ],
  },
  {
    id: 'managers',
    label: 'Managers',
    items: [
      {
        question: 'Will this just take time away from reps actually selling?',
        answer:
          'It is designed as a 3 to 5 minute prep before a real call a rep was already going to make, not a scheduled training block competing with selling time.',
      },
      {
        question: 'My best rep does not need this. Will it waste their time?',
        answer:
          'Experienced reps can test out of modules they already know, and their real calls can become the training material for everyone else instead of making them sit through content.',
      },
      {
        question: 'How do I know this is actually working, not just generating busywork?',
        answer:
          'You get a direct comparison: close rate for reps who practiced before a call versus those who did not. Real outcome data, not just completion percentages.',
      },
      {
        question: 'I do not have time to review every rep call. How does this help me specifically?',
        answer:
          'You get a short list of exactly who needs your attention this week, by name, with a one click action. Not a dashboard you have to interpret yourself.',
      },
    ],
  },
  {
    id: 'reps',
    label: 'Reps',
    items: [
      {
        question: 'Is this just more training I have to sit through?',
        answer:
          'No. It is framed around your next real call and your commission, not a course to complete. Most of what you do here is 5 minute prep before a call you are already making.',
      },
      {
        question: 'Will my manager see me struggling and use it against me?',
        answer:
          'Scores are there to help you improve before a real call, not to be used as a gotcha. Wins get shared publicly while rough patches stay private between you and your manager.',
      },
      {
        question: 'Does practicing on an AI actually help with real customers?',
        answer:
          'The AI prospect is built from your company objections and real deal data, not a generic script, so it reacts the way an actual prospect in your market would.',
      },
      {
        question: 'What is in it for me, specifically?',
        answer:
          'Faster ramp means hitting commission sooner, and the leaderboard and recognition system means good work gets seen, not just good luck with easy leads.',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      {
        question: 'How do we justify this cost against other priorities?',
        answer:
          'Faster ramp time and reduced turnover are both real, calculable savings. Every week of slower ramp has a dollar cost, and this is built to prove the before and after, not just claim it.',
      },
      {
        question: 'What is the ROI timeline?',
        answer:
          'Most of the value compounds. Company Information setup takes days, and the main benefit, faster ramp and better close rates, builds over the following weeks and months as real call data accumulates.',
      },
    ],
  },
]

export type FAQProps = {
  audiences?: FaqAudience[]
  title?: string
  description?: string
  className?: string
  compact?: boolean
}

function FAQ({
  audiences = LANDING_FAQ_AUDIENCES,
  title = 'Questions from every seat on the floor',
  description = 'Pick your role. Jump to the answers that match how you buy, coach, or sell with SalesNest.',
  className,
  compact = false,
}: FAQProps) {
  const { openDemoBooking, isConfigured } = useDemoBooking()
  const [tab, setTab] = useState(audiences[0]?.id ?? 'owners')
  const active = audiences.find((a) => a.id === tab) ?? audiences[0]

  return (
    <div className={cn('w-full', compact ? 'py-4 sm:py-6' : 'py-2', className)}>
      <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
        <div className="grid w-full grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-14">
          <div className="flex min-w-0 flex-col gap-5">
            <span className="inline-flex w-fit items-center rounded-full border border-[#4F9EE4]/45 bg-white/80 px-4 py-1 text-[0.75rem] font-medium text-[#4F9EE4]">
              FAQ
            </span>
            <h2 className="max-w-xl text-left font-display text-[clamp(1.85rem,3.6vw,2.9rem)] font-semibold leading-[1.1] tracking-[-0.032em] text-[#020202]">
              {title}
            </h2>
            <p className="max-w-xl text-left text-[0.98rem] leading-relaxed text-[#5F6063] sm:text-[1.04rem]">
              {description}
            </p>
            {isConfigured ? (
              <Button
                type="button"
                className="mt-2 h-auto w-fit gap-2 rounded-full border-0 bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] px-6 py-3 text-[0.9rem] font-medium text-white shadow-[0_14px_30px_-8px_rgba(79,158,228,0.6)] hover:brightness-[1.03]"
                onClick={openDemoBooking}
              >
                Any questions? Reach out
                <PhoneCall className="size-4" aria-hidden />
              </Button>
            ) : (
              <Button
                asChild
                className="mt-2 h-auto w-fit gap-2 rounded-full border-0 bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] px-6 py-3 text-[0.9rem] font-medium text-white shadow-[0_14px_30px_-8px_rgba(79,158,228,0.6)] hover:brightness-[1.03]"
              >
                <Link href="/lp/request-demo">
                  Any questions? Reach out
                  <PhoneCall className="size-4" aria-hidden />
                </Link>
              </Button>
            )}
          </div>

          <div className="flex min-w-0 w-full flex-col gap-5">
            <div
              role="tablist"
              aria-label="FAQ by role"
              className="flex w-fit flex-wrap gap-1 rounded-full border border-black/[0.06] bg-white p-1 shadow-[0_8px_24px_-12px_rgba(34,70,212,0.12)]"
            >
              {audiences.map((audience) => {
                const selected = audience.id === active?.id
                return (
                  <button
                    key={audience.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    id={`faq-tab-${audience.id}`}
                    aria-controls={`faq-panel-${audience.id}`}
                    className={cn(
                      'relative isolate rounded-full px-4 py-2 text-[0.85rem] font-medium transition-colors',
                      selected ? 'text-white' : 'text-[#5F6063] hover:text-[#020202]',
                    )}
                    onClick={() => setTab(audience.id)}
                  >
                    {selected ? (
                      <motion.span
                        layoutId="faq-tab-pill"
                        className="absolute inset-0 -z-10 rounded-full bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] shadow-[0_8px_18px_-6px_rgba(79,158,228,0.55)]"
                        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                      />
                    ) : null}
                    <span className="relative z-10">{audience.label}</span>
                  </button>
                )
              })}
            </div>

            {active ? (
              <div
                role="tabpanel"
                id={`faq-panel-${active.id}`}
                aria-labelledby={`faq-tab-${active.id}`}
                className="min-w-0 w-full rounded-[26px] border border-black/[0.055] bg-white px-6 py-2 shadow-[0_18px_48px_-24px_rgba(34,70,212,0.1)]"
              >
                <Accordion
                  key={active.id}
                  type="single"
                  collapsible
                  className="w-full"
                  defaultValue={`${active.id}-0`}
                >
                  {active.items.map((item, index) => (
                    <AccordionItem
                      key={item.question}
                      value={`${active.id}-${index}`}
                      className="border-black/[0.06] last:border-b-0"
                    >
                      <AccordionTrigger className="py-5 text-left text-[0.98rem] font-medium text-[#020202] hover:text-[#4F9EE4] sm:text-[1.02rem]">
                        {item.question}
                      </AccordionTrigger>
                      <AccordionContent className="text-[0.92rem] leading-relaxed text-[#5F6063] sm:text-[0.96rem]">
                        {item.answer}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

export { FAQ }
