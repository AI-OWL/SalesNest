'use client'

import {
  BookOpenCheck,
  BrainCircuit,
  LineChart,
  Mic2,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { ProcessSection } from '@/components/ui/how-we-do-it-process-overview'
import { useDemoBooking } from '@/components/landing/DemoBookingProvider'

const PROCESS_ITEMS = [
  {
    icon: BrainCircuit,
    title: 'Capture your playbook',
    description: 'Products, buyers, talk tracks, and real conversations become your source of truth.',
    tone: 'sky' as const,
  },
  {
    icon: BookOpenCheck,
    title: 'Build the training',
    description: 'Hatch turns that knowledge into modules and drills for every tenure on the floor.',
    tone: 'emerald' as const,
  },
  {
    icon: Mic2,
    title: 'Practice the hard calls',
    description: 'Reps rehearse discovery, objections, and close before revenue is on the line.',
    tone: 'amber' as const,
  },
  {
    icon: ShieldCheck,
    title: 'See who is ready',
    description: 'Managers get skill gaps, progress, and clear coaching priorities.',
    tone: 'rose' as const,
  },
  {
    icon: Users,
    title: 'Coach the whole floor',
    description: 'One system for new hires, experienced sellers, and everyone in between.',
    tone: 'indigo' as const,
  },
  {
    icon: LineChart,
    title: 'Prove what works',
    description: 'Readiness trends show up before forecast risk, not after the deal slips.',
    tone: 'blue' as const,
  },
]

/**
 * Landing snap screen — How SalesNest works, process overview layout.
 */
export function Journey() {
  const { openDemoBooking, isConfigured } = useDemoBooking()

  return (
    <section
      id="journey"
      className="relative z-10 flex h-full min-h-0 flex-col justify-center overflow-x-hidden overflow-y-auto bg-white"
      aria-label="How SalesNest works"
    >
      <div className="w-full pt-[calc(4rem+clamp(0.5rem,1.5vh,1rem))] pb-[clamp(0.5rem,1.5vh,1rem)]">
        <ProcessSection
          compact
          subtitle="How we work"
          title="Your process, trained into every seat"
          description="Capture how you sell, train every rep to that standard, practice before live deals, and coach the whole floor."
          buttonText="Book a demo"
          items={PROCESS_ITEMS}
          onButtonClick={isConfigured ? openDemoBooking : undefined}
          buttonHref="/lp/request-demo"
        />
      </div>
    </section>
  )
}
