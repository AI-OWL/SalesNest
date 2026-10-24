'use client'

import { motion, type MotionValue, useTransform } from 'framer-motion'
import { cn } from '@/lib/utils'

export type LandingBackdropVariant = 'signal' | 'flow'

type LandingSectionBackdropProps = {
  /** `signal` — problem/evidence (cool blue). `flow` — journey/process (mint + blue). */
  variant?: LandingBackdropVariant
  className?: string
  /** When set, orbs parallax with landing scroll (Wapi-style). */
  scrollProgress?: MotionValue<number>
}

function ParallaxOrb({
  progress,
  yRange,
  className,
}: {
  progress: MotionValue<number>
  yRange: [number, number]
  className: string
}) {
  const y = useTransform(progress, [0, 1], yRange)
  return <motion.div className={className} style={{ y }} />
}

/**
 * Light marketing section canvas — YC / modern SaaS pattern:
 * warm paper base, subtle dot grid, soft mesh blobs, light vignette.
 */
export function LandingSectionBackdrop({
  variant = 'signal',
  className,
  scrollProgress,
}: LandingSectionBackdropProps) {
  const isFlow = variant === 'flow'

  const orbAClass = cn(
    'landing-section-backdrop__orb landing-section-backdrop__orb--drift absolute rounded-full blur-3xl',
    isFlow
      ? 'landing-section-backdrop__orb--flow-a -right-[12%] top-[4%] h-[min(56vh,440px)] w-[min(62vw,560px)]'
      : 'landing-section-backdrop__orb--signal-a -left-[14%] top-[6%] h-[min(52vh,420px)] w-[min(58vw,520px)]',
  )
  const orbBClass = cn(
    'landing-section-backdrop__orb absolute rounded-full blur-3xl',
    isFlow
      ? 'landing-section-backdrop__orb--flow-b -left-[16%] bottom-[0%] h-[min(48vh,400px)] w-[min(54vw,500px)]'
      : 'landing-section-backdrop__orb--signal-b -right-[10%] bottom-[2%] h-[min(46vh,380px)] w-[min(52vw,480px)]',
  )
  const orbCClass = cn(
    'landing-section-backdrop__orb landing-section-backdrop__orb--center absolute left-1/2 top-[38%] h-[min(36vh,300px)] w-[min(72vw,640px)] -translate-x-1/2 rounded-full blur-[72px]',
    isFlow ? 'landing-section-backdrop__orb--flow-c' : 'landing-section-backdrop__orb--signal-c',
  )

  return (
    <div
      className={cn('landing-section-backdrop pointer-events-none absolute inset-0 overflow-hidden', className)}
      aria-hidden
    >
      <div className="landing-section-backdrop__base absolute inset-0" />
      <div className="landing-section-backdrop__grid absolute inset-0" />

      {scrollProgress ? (
        <>
          <ParallaxOrb progress={scrollProgress} yRange={[48, -36]} className={orbAClass} />
          <ParallaxOrb progress={scrollProgress} yRange={[-32, 40]} className={orbBClass} />
          <ParallaxOrb progress={scrollProgress} yRange={[20, -24]} className={orbCClass} />
        </>
      ) : (
        <>
          <div className={orbAClass} />
          <div className={orbBClass} />
          <div className={orbCClass} />
        </>
      )}

      <div className="landing-section-backdrop__sheen absolute inset-0" />
      <div className="landing-section-backdrop__vignette absolute inset-0" />
      <div className="landing-section-backdrop__noise absolute inset-0 opacity-[0.35]" />
    </div>
  )
}
