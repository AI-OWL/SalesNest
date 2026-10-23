'use client'

import FeaturedSectionStats from '@/components/ui/featured-section-stats'

/**
 * After "We believe" — what SalesNest changes for the team,
 * using the same outcome numbers as the impact section.
 */
export function TeamOutcomes() {
  return (
    <section
      id="outcomes"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-white"
      aria-label="What SalesNest changes for your team"
    >
      <div className="w-full py-[clamp(1rem,3vh,2rem)] pt-[calc(4rem+clamp(0.75rem,2vh,1.25rem))]">
        <FeaturedSectionStats
          lead="We train the whole floor, not just the newest seats."
          support="Hatch turns your process into practice for new hires, experienced reps, and everyone in between, so skill gaps show up in drills instead of the forecast."
          stats={[
            { value: 'All levels', label: 'New, ramping, and tenured on one process' },
            { value: '4×', label: 'More coaching touchpoints across the floor' },
            { value: '98%', label: 'Drills before the live call' },
            { value: '2.4×', label: 'Discovery readiness for every seat' },
          ]}
          chartData={[
            { name: 'Wk 1', value: 22 },
            { name: 'Wk 2', value: 28 },
            { name: 'Wk 4', value: 34 },
            { name: 'Wk 6', value: 41 },
            { name: 'Wk 8', value: 47 },
            { name: 'Wk 10', value: 52 },
            { name: 'Wk 12', value: 58 },
          ]}
          chartLabel="Team readiness over a Hatch cohort"
        />
      </div>
    </section>
  )
}
