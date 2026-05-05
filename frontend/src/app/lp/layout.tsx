import type { ReactNode } from 'react'
import { LandingNav } from '@/components/nav/LandingNav'
import { Footer } from '@/components/Footer'

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="obsidian-cosmos flex min-h-screen flex-col not-italic">
      <LandingNav />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  )
}
