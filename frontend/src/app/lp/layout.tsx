import type { ReactNode } from 'react'
import '@/styles/obsidian-cosmos.css'
import { DemoBookingProvider } from '@/components/landing/DemoBookingProvider'
import { LandingNav } from '@/components/nav/LandingNav'
import { MarketingThemeScope } from '@/components/theme/MarketingThemeScope'

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <MarketingThemeScope>
      <DemoBookingProvider>
        <div className="obsidian-cosmos flex min-h-screen flex-col not-italic">
          <LandingNav />
          <main className="flex-1">{children}</main>
        </div>
      </DemoBookingProvider>
    </MarketingThemeScope>
  )
}
