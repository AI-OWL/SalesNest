'use client'

import { motion } from 'framer-motion'
import { Users, BarChart3, Shield, Sparkles, Link2, Gauge } from 'lucide-react'
import { fadeUp, staggerContainer, viewportOnce } from '@/lib/animations'
import RadialOrbitalTimeline, { type TimelineItem } from '@/components/ui/radial-orbital-timeline'

const teamTimelineData: TimelineItem[] = [
  {
    id: 1,
    date: 'Now',
    category: 'Enablement',
    icon: Users,
    title: 'Team readiness dashboard',
    content: 'See rep practice streaks, skill progression, and completion rates. Coach with evidence instead of gut feel.',
    relatedIds: [2, 3],
    status: 'completed',
    energy: 92,
  },
  {
    id: 2,
    date: 'Live',
    category: 'Analytics',
    icon: BarChart3,
    title: 'Skill & scenario analytics',
    content: 'Track performance by module, difficulty, and talk track to focus coaching where it improves pipeline outcomes.',
    relatedIds: [1, 4, 5],
    status: 'in-progress',
    energy: 84,
  },
  {
    id: 3,
    date: 'Secure',
    category: 'Governance',
    icon: Shield,
    title: 'Governance you can stand behind',
    content: 'Enterprise controls and export friendly summaries for RevOps, compliance, and security reviews.',
    relatedIds: [1, 6],
    status: 'completed',
    energy: 78,
  },
  {
    id: 4,
    date: 'Adaptive',
    category: 'Coaching',
    icon: Sparkles,
    title: 'Adaptive coaching loops',
    content: 'Use Hatch guided feedback loops to tighten weak talk tracks before they become missed opportunities.',
    relatedIds: [2, 5],
    status: 'in-progress',
    energy: 68,
  },
  {
    id: 5,
    date: 'Forecast',
    category: 'Signals',
    icon: Gauge,
    title: 'Forecast confidence signals',
    content: 'Expose who is ready to carry quota with confidence scoring that leadership can trust.',
    relatedIds: [2, 4, 6],
    status: 'pending',
    energy: 56,
  },
  {
    id: 6,
    date: 'Ops',
    category: 'Connected',
    icon: Link2,
    title: 'Connected enablement graph',
    content: 'Map content, behavior, and outcomes in one orbit so teams can make faster enablement decisions.',
    relatedIds: [3, 5],
    status: 'pending',
    energy: 46,
  },
]

export function ForTeams() {
  return (
    <section
      id="teams"
      className="flex min-h-[100dvh] w-full items-center py-16 md:py-20"
    >
      <div className="mx-auto w-full max-w-[1180px] px-5 sm:px-8 lg:px-12">
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          className="mx-auto mb-10 max-w-3xl text-center md:mb-12"
        >
          <motion.div variants={fadeUp} className="section-eyebrow text-[color:var(--text-40)]">For teams</motion.div>
          <motion.h2
            variants={fadeUp}
            className="mt-3 text-balance font-[family-name:var(--font-display)] text-[clamp(2rem,4.2vw,3.35rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-[color:var(--text)]"
          >
            Built for managers who live in the forecast
          </motion.h2>
          <motion.p
            variants={fadeUp}
            className="mx-auto mt-3 max-w-2xl text-[clamp(0.94rem,1.2vw,1.05rem)] leading-relaxed text-[color:var(--text-40)]"
          >
            Readiness signals, not vanity charts — so you know who is sharp before they hit the dialer.
          </motion.p>
        </motion.div>

        <RadialOrbitalTimeline timelineData={teamTimelineData} className="h-[62vh] min-h-[440px] w-full" />
      </div>
    </section>
  )
}
