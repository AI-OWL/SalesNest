'use client'

import { FullScreenScrollFX } from '@/components/ui/full-screen-scroll-fx'

const sections = [
  {
    id: 'dna',
    leftLabel: 'Foundation',
    rightLabel: 'DNA Engine',
    title: <>Capture your team&apos;s<br />operating DNA</>,
    background: '',
    renderBackground: () => (
      <div className="absolute inset-0 bg-[radial-gradient(120%_70%_at_20%_10%,rgba(45,212,191,0.22),transparent_55%),linear-gradient(180deg,#0D1117_0%,#090d16_100%)]" />
    ),
  },
  {
    id: 'voice',
    leftLabel: 'Practice',
    rightLabel: 'AI Voice',
    title: <>Coach every rep<br />in live simulation</>,
    background: '',
    renderBackground: () => (
      <div className="absolute inset-0 bg-[radial-gradient(110%_70%_at_80%_12%,rgba(99,102,241,0.2),transparent_58%),linear-gradient(180deg,#0D1117_0%,#0a0f1b_100%)]" />
    ),
  },
  {
    id: 'intel',
    leftLabel: 'Execution',
    rightLabel: 'Call Intel',
    title: <>Pre-call to post-call<br />intelligence in one flow</>,
    background: '',
    renderBackground: () => (
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_5%,rgba(45,212,191,0.16),transparent_52%),radial-gradient(100%_70%_at_10%_90%,rgba(251,191,36,0.12),transparent_58%),linear-gradient(180deg,#0D1117_0%,#0b101b_100%)]" />
    ),
  },
  {
    id: 'reporting',
    leftLabel: 'Managers',
    rightLabel: 'Reporting',
    title: <>Automatic reports<br />without dashboard work</>,
    background: '',
    renderBackground: () => (
      <div className="absolute inset-0 bg-[radial-gradient(120%_75%_at_85%_15%,rgba(45,212,191,0.2),transparent_58%),linear-gradient(180deg,#0D1117_0%,#0a0f17_100%)]" />
    ),
  },
]

export function Features() {
  return (
    <section id="features" className="relative overflow-hidden bg-[#0D1117]">
      <FullScreenScrollFX
        sections={sections}
        header={
          <>
            <div className="section-eyebrow">What we build for you</div>
            <div>From chaos to a team that</div>
            <div className="text-[#2DD4BF]">trains itself</div>
          </>
        }
        footer={<div className="text-[rgba(245,245,245,0.42)]">SalesNest</div>}
        showProgress
        durations={{ change: 0.7, snap: 800 }}
        colors={{
          text: 'rgba(245,245,245,0.95)',
          overlay: 'rgba(8,11,17,0.48)',
          pageBg: '#0D1117',
          stageBg: '#07090f',
        }}
        className="border-y border-white/[0.06]"
      />
    </section>
  )
}
