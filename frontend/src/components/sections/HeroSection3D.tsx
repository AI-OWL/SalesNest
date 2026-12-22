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
    <div className="flex h-full min-h-0 flex-col bg-[color:var(--cosmos-base)]">
      <div
        className={[
          'sn-cosmos-hero-inner relative flex h-full min-h-0 flex-col overflow-hidden',
          flowStyles.wrap,
          flowStyles.gridAccent,
          isLightShell ? flowStyles.gridAccentLight : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <ProductPreviewSection
          className="relative z-[1] flex min-h-0 flex-1 items-center justify-center px-[clamp(16px,4vw,48px)] pb-4 pt-[4.75rem] md:pb-6"
          imageSrc="/landing/preview-2.png"
          subtitle={subtitle}
        />

        <div className="relative z-[1] w-full shrink-0 border-t border-[color:var(--border)] bg-[color:var(--bg2)]">
          <StatsTicker />
        </div>
      </div>
    </div>
  )
}
