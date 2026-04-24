'use client'

import { Nav } from '@/components/nav/Nav'
import { Footer } from '@/components/Footer'
import { ObsidianMarketingChrome } from '@/components/cosmos/ObsidianMarketingChrome'
import { HelpCenterContent } from '@/components/help/HelpCenterContent'

export default function HelpCenterPage() {
  return (
    <div className="obsidian-cosmos flex min-h-screen flex-col scroll-smooth">
      <ObsidianMarketingChrome />
      <Nav />
      <HelpCenterContent />
      <Footer />
    </div>
  )
}
