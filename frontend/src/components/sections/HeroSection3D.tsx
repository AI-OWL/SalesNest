'use client'

import { ProductPreviewSection } from '@/components/sections/ProductPreviewSection'
import { StatsTicker } from '@/components/sections/StatsTicker'

type HeroSection3DProps = {
  subtitle: string
}

export function HeroSection3D({ subtitle }: HeroSection3DProps) {
  return (
    <div className="relative flex w-full flex-col bg-[#F6F7FA]">
      <ProductPreviewSection
        className="relative z-[1] w-full pb-10 pt-20 sm:pb-14 sm:pt-24 lg:pt-24"
        imageSrc="/landing/preview-2.png"
        subtitle={subtitle}
      />

      <div className="relative z-[1] w-full border-y border-black/[0.05] bg-[#F6F7FA]">
        <StatsTicker />
      </div>
    </div>
  )
}
