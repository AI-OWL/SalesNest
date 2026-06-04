import { LANDING_HERO_SUBTITLE } from '@/content/landingHero'
import { LandingPageClient } from '@/app/LandingPageClient'
import '@/styles/obsidian-cosmos.css'

export default function LandingPage() {
  return <LandingPageClient heroSubtitle={LANDING_HERO_SUBTITLE} />
}
