'use client'

import { useRef } from 'react'
import {
  motion,
  useScroll,
  useSpring,
  useTransform,
  useMotionValue,
  useVelocity,
  useAnimationFrame,
} from 'framer-motion'
import { cn } from '@/lib/utils'

/** Wrap `v` into `[min, max)` for seamless horizontal loops. */
function wrap(min: number, max: number, v: number): number {
  const rangeSize = max - min
  return ((((v - min) % rangeSize) + rangeSize) % rangeSize) + min
}

export interface ParallaxTextProps {
  children: string
  baseVelocity?: number
  className?: string
  /** Extra classes on the inner sliding row (typography, color). */
  innerClassName?: string
}

/**
 * Horizontal copy that drifts with time and reacts to scroll velocity.
 * Good for marquee strips, section dividers, or ambient motion.
 */
export function ParallaxText({ children, baseVelocity = 100, className, innerClassName }: ParallaxTextProps) {
  const baseX = useMotionValue(0)
  const { scrollY } = useScroll()
  const scrollVelocity = useVelocity(scrollY)
  const smoothVelocity = useSpring(scrollVelocity, { damping: 50, stiffness: 400 })
  const velocityFactor = useTransform(smoothVelocity, [0, 1000], [0, 5], { clamp: false })

  const x = useTransform(baseX, (v) => `${wrap(-20, -45, v)}%`)

  const directionFactor = useRef(1)
  useAnimationFrame((_t, delta) => {
    let moveBy = directionFactor.current * baseVelocity * (delta / 1000)

    if (velocityFactor.get() < 0) {
      directionFactor.current = -1
    } else if (velocityFactor.get() > 0) {
      directionFactor.current = 1
    }

    moveBy += directionFactor.current * moveBy * velocityFactor.get()
    baseX.set(baseX.get() + moveBy)
  })

  return (
    <div
      className={cn('m-0 mt-px flex flex-nowrap overflow-hidden leading-[0.8] tracking-tighter', className)}
    >
      <motion.div
        style={{ x }}
        className={cn(
          'flex flex-nowrap whitespace-nowrap text-6xl font-semibold uppercase will-change-transform',
          innerClassName,
        )}
      >
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="mr-8 block">
            {children}{' '}
          </span>
        ))}
      </motion.div>
    </div>
  )
}

/** Full-viewport demo from the integration spec — use on isolated pages only. */
export function ParallaxTextScrollDemo() {
  return (
    <div
      className="mt-[10px] flex min-h-screen w-full flex-col justify-center overflow-auto bg-white font-sans text-gray-800 antialiased"
      style={{
        backgroundImage: `
          linear-gradient(to right, #e5e7eb 1px, transparent 1px),
          linear-gradient(to bottom, #e5e7eb 1px, transparent 1px)
        `,
        backgroundSize: '24px 24px',
      }}
    >
      <section className="relative py-2">
        <ParallaxText baseVelocity={-5}>Framer Motion</ParallaxText>
      </section>
      <section className="relative py-2">
        <ParallaxText baseVelocity={5}>Scroll Velocity</ParallaxText>
      </section>
      <section className="relative py-2">
        <ParallaxText baseVelocity={-3}>Smooth Animation</ParallaxText>
      </section>
      <div className="h-screen" />
    </div>
  )
}

export default ParallaxTextScrollDemo
