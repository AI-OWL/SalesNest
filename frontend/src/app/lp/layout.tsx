import type { ReactNode } from 'react'
import { Nav } from '@/components/nav/Nav'
import { Footer } from '@/components/Footer'
import { ObsidianMarketingChrome } from '@/components/cosmos/ObsidianMarketingChrome'

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="obsidian-cosmos flex min-h-screen flex-col not-italic">
      <ObsidianMarketingChrome />
      <Nav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
