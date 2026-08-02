'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { ProductPreviewSection } from '@/components/sections/ProductPreviewSection'
import { StatsTicker } from '@/components/sections/StatsTicker'
import flowStyles from '@/components/cosmos/CosmosFlowBoundary.module.css'

type HeroSection3DProps = {
  subtitle: string
}

export function HeroSection3D({ subtitle }: HeroSection3DProps) {
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isLightShell = mounted && resolvedTheme === 'light'

  return (
    <div className="bg-[color:var(--cosmos-base)]">
      <div
        className={[
          'cosmos-landing-snap-section sn-cosmos-hero-inner relative flex min-h-dvh flex-col snap-start overflow-hidden',
          flowStyles.wrap,
          flowStyles.gridAccent,
          isLightShell ? flowStyles.gridAccentLight : '',
        ]
          .filter(Boolean)
          .join(' ')}
        data-landing-snap
      >
        <ProductPreviewSection
          className="relative z-[1] flex flex-1 min-h-0 items-center justify-center pt-20 pb-8 md:pt-24 md:pb-10"
          imageSrc="/landing/preview-2.png"
          subtitle={subtitle}
        />

        <div className="relative z-[1] w-full border-t border-[color:var(--border)] bg-[color:var(--bg2)]">
          <StatsTicker />
        </div>
      </div>
    </div>
  )
}
