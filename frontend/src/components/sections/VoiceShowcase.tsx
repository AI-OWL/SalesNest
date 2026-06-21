'use client'

import { Car, Building2, Cpu, Shield, Landmark, HeartPulse, Store, Users } from 'lucide-react'
import FeatureSection from '@/components/ui/feature-section'

export function VoiceShowcase() {
  const tasks = [
    {
      title: 'Automobile',
      subtitle: 'Showroom, trade-ins, EV, lease, and fleet',
      icon: <Car className="h-4 w-4" />,
    },
    {
      title: 'Real estate',
      subtitle: 'Residential and commercial client calls',
      icon: <Building2 className="h-4 w-4" />,
    },
    {
      title: 'SaaS & B2B',
      subtitle: 'Discovery, demos, pricing, and renewals',
      icon: <Cpu className="h-4 w-4" />,
    },
    {
      title: 'Insurance',
      subtitle: 'Claims, new business, and renewals',
      icon: <Shield className="h-4 w-4" />,
    },
    {
      title: 'Finance',
      subtitle: 'Lending, wealth, and business banking',
      icon: <Landmark className="h-4 w-4" />,
    },
    {
      title: 'Healthcare',
      subtitle: 'Providers, payers, and life sciences',
      icon: <HeartPulse className="h-4 w-4" />,
    },
    {
      title: 'Retail',
      subtitle: 'Store, wholesale, and e-commerce',
      icon: <Store className="h-4 w-4" />,
    },
    {
      title: 'Recruiting',
      subtitle: 'Candidates, hiring managers, and contracts',
      icon: <Users className="h-4 w-4" />,
    },
  ]

  return (
    <div id="voice">
      <FeatureSection
        badgeText="Voice intelligence"
        title="Practice that sounds like the real call"
        description="Live-scored sessions with objection personas, pacing feedback, and transcript intelligence your managers can skim in seconds."
        chips={['Persona-tuned drills', 'Instant score feedback', 'Coach-ready transcript notes']}
        tasks={tasks}
        className="min-h-[78vh] py-[clamp(3rem,8vh,6rem)]"
      />
    </div>
  )
}
