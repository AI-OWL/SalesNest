'use client'

import { Mic, AudioLines, ShieldCheck, FileText, Sparkles } from 'lucide-react'
import FeatureSection from '@/components/ui/feature-section'

export function VoiceShowcase() {
  const tasks = [
    {
      title: 'Live objection simulation',
      subtitle: 'Buyer personas react in real-time',
      icon: <Mic className="h-4 w-4" />,
    },
    {
      title: 'Pacing and filler detection',
      subtitle: 'Find weak moments instantly',
      icon: <AudioLines className="h-4 w-4" />,
    },
    {
      title: 'Compliance-safe coaching',
      subtitle: 'Governance checks before rollout',
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      title: 'Transcript intelligence',
      subtitle: 'Auto highlights for managers',
      icon: <FileText className="h-4 w-4" />,
    },
    {
      title: 'Next-best response cues',
      subtitle: 'Hatch nudges for stronger framing',
      icon: <Sparkles className="h-4 w-4" />,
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
