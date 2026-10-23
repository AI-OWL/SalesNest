'use client'

import InkOrbitFeatures from '@/components/ui/ink-orbit-features'

/**
 * Platform snap screen — playbook panel only (no multi stage scroll).
 */
export function PlatformFeatures() {
  return (
    <section
      id="platform"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-[#f4f7fc]"
      aria-label="SalesNest platform"
    >
      <div className="w-full pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))] pb-[clamp(1rem,2.5vh,1.75rem)]">
        <InkOrbitFeatures
          embedded
          revealStage={0}
          theme="light"
          brand="SalesNest"
          tag="Platform"
          title={'From playbook\nto *every* rep'}
          collaboration={{
            title: 'Shared process',
            description:
              'Talk tracks, buyers, and winning scenarios live in one place so new and tenured reps sell the same way.',
          }}
          reports={{
            title: 'Readiness reports',
            description:
              'Practice scores and skill gaps across the floor print into reports managers can coach from the same day.',
          }}
          integrations={{
            title: 'Your tools, connected',
            description:
              'HubSpot, Salesforce, Slack, and Gmail feed deal context into training and practice for every seat.',
            tools: ['HubSpot', 'Salesforce', 'Slack', 'Gmail'],
          }}
          insights={{
            title: 'Readiness trend',
            description:
              'See who is improving week by week — rookies and veterans — before forecast risk shows up.',
            values: [22, 26, 24, 31, 29, 36, 34, 41, 39, 47, 52, 58],
            forecastFrom: 8,
          }}
        />
      </div>
    </section>
  )
}
