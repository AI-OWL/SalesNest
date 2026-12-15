'use client'

import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Play } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import {
  AmbientSpheres,
  LUMINOUS_PILL_CTA,
} from '@/components/landing/DribbblePrimitives'
import { HeroIsometricDiorama } from '@/components/landing/IsometricIllustrations'
import { cn } from '@/lib/utils'

type ProductPreviewSectionProps = {
  imageSrc?: string | null
  imageAlt?: string
  subtitle?: string
  className?: string
}

const AVATARS = [
  { src: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=64&h=64&fit=crop&crop=face', alt: 'Sales leader' },
  { src: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=64&h=64&fit=crop&crop=face', alt: 'AE' },
  { src: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=64&h=64&fit=crop&crop=face', alt: 'Manager' },
]

const DEFAULT_SUBTITLE =
  'Turn Company Information into practice modules, voice role plays, and manager ready proof so every new hire rehearses before pipeline is on the line.'

export function ProductPreviewSection({
  subtitle = DEFAULT_SUBTITLE,
  className,
}: ProductPreviewSectionProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion() ?? false
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  })

  // Scroll-linked parallax matching the Dribbble hero exit
  const dioramaY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -64])
  const dioramaScale = useTransform(scrollYProgress, [0, 1], reduceMotion ? [1, 1] : [1, 0.94])
  const copyY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, -28])

  return (
    <section
      ref={sectionRef}
      id="preview"
      className={cn(
        'relative flex w-full flex-col items-center overflow-hidden bg-[#F6F7FA] px-5 sm:px-8',
        className,
      )}
    >
      <AmbientSpheres variant="hero" />

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-col items-center text-center">
        {/* Soft-3D Isometric Glass Diorama (exact Dribbble 0.5s hero aesthetic) */}
        <motion.div
          style={{ y: dioramaY, scale: dioramaScale }}
          className="relative w-full max-w-[740px]"
        >
          <HeroIsometricDiorama />

          {/* Subtle floating "How it's used" pill centered on the diorama */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
            <BookDemoButton className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-black/[0.06] bg-white/90 px-4 py-1.5 text-[0.78rem] font-medium text-[#020202] shadow-[0_10px_28px_-10px_rgba(34,70,212,0.22)] backdrop-blur-md transition-transform duration-200 hover:scale-[1.03]">
              <span className="flex size-5 items-center justify-center rounded-full bg-[#4F9EE4] text-white">
                <Play className="size-2.5 translate-x-[0.5px] fill-white text-white" aria-hidden />
              </span>
              How it&apos;s used
            </BookDemoButton>
          </div>
        </motion.div>

        {/* Hero copy & CTA */}
        <motion.div style={{ y: copyY }} className="flex flex-col items-center">
          <div className="mt-4 inline-flex items-center gap-2.5 rounded-full border border-[#4F9EE4]/35 bg-white/90 py-1.5 pl-1.5 pr-4 shadow-[0_6px_20px_-8px_rgba(79,158,228,0.22)]">
            <div className="flex -space-x-2">
              {AVATARS.map((avatar) => (
                <span
                  key={avatar.alt}
                  className="relative size-6 overflow-hidden rounded-full border-2 border-white bg-[#E6E4EE]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={avatar.src} alt="" className="size-full object-cover" />
                </span>
              ))}
            </div>
            <span className="text-[0.8rem] font-medium text-[#5F6063]">
              Join leading sales teams
              <span className="ml-1 text-[#4F9EE4]" aria-hidden>
                →
              </span>
            </span>
          </div>

          <h1 className="mt-5 max-w-3xl font-display text-[clamp(2.1rem,5vw,3.85rem)] font-bold leading-[1.08] tracking-[-0.035em] text-[#020202] text-balance">
            Make Great Sales{' '}
            <span className="text-[#8E8F98]">Performance</span> Repeatable
          </h1>

          <p className="mt-4 max-w-xl text-[clamp(0.95rem,1.25vw,1.06rem)] leading-relaxed text-[#5F6063] text-pretty">
            {subtitle}
          </p>

          <div className="mt-7 flex flex-col items-center gap-2.5">
            <BookDemoButton className={LUMINOUS_PILL_CTA}>
              Book a discovery call
              <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
            </BookDemoButton>

            <p className="text-[0.8rem] text-[#A2A2A8]">
              No setup fee. Works in 48 hours.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
