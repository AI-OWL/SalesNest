'use client'

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

/** Shared motion easing matching SalesNest + Outcrowd fluid deceleration. */
export const LANDING_EASE = [0.22, 1, 0.36, 1] as const

/** Signature luminous sky-blue pill CTA styling from the Dribbble reference. */
export const LUMINOUS_PILL_CTA =
  'inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#6EA8FE_0%,#4F9EE4_100%)] px-6 py-3 text-[0.9rem] font-medium text-white shadow-[0_14px_30px_-8px_rgba(79,158,228,0.62)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-[1.03] hover:shadow-[0_18px_36px_-8px_rgba(79,158,228,0.75)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9EE4]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F7FA]'

/** Centered sky-blue hairline eyebrow pill ("SQL Integration", "Native Integration", "Contacts"). */
export function EyebrowPill({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border border-[#4F9EE4]/45 bg-white/80 px-4 py-1 text-[0.75rem] font-medium tracking-[0.01em] text-[#4F9EE4] shadow-[0_2px_10px_-4px_rgba(79,158,228,0.22)] backdrop-blur-sm',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Soft matte 3D white/lavender atmospheric spheres at section edges. */
export function AmbientSpheres({
  variant = 'balanced',
}: {
  variant?: 'balanced' | 'hero' | 'left' | 'right'
}) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {(variant === 'balanced' || variant === 'left' || variant === 'hero') && (
        <div
          className="absolute -left-24 bottom-[-4rem] size-[20rem] rounded-full sm:size-[26rem]"
          style={{
            background:
              'radial-gradient(circle at 35% 30%, #FFFFFF 0%, #F4F3F9 52%, #E6E4EE 100%)',
            boxShadow: 'inset -18px -24px 48px rgba(162, 162, 168, 0.14)',
            opacity: 0.9,
          }}
        />
      )}
      {(variant === 'balanced' || variant === 'right' || variant === 'hero') && (
        <div
          className="absolute -right-24 top-[10%] size-[18rem] rounded-full sm:size-[24rem]"
          style={{
            background:
              'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #F5F5FA 56%, #E6E4EE 100%)',
            boxShadow: 'inset -16px -22px 44px rgba(162, 162, 168, 0.14)',
            opacity: 0.85,
          }}
        />
      )}
    </div>
  )
}

/** Crisp white rounded container with subtle fanned cards stacked behind it. */
export function StackedDeckCard({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div className="relative mx-auto w-full">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-6 -bottom-3 top-4 -rotate-[2.2deg] rounded-[28px] border border-black/[0.04] bg-white/70 shadow-[0_14px_34px_-22px_rgba(34,70,212,0.12)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-3 -bottom-1.5 top-2 rotate-[1.4deg] rounded-[28px] border border-black/[0.045] bg-white/85 shadow-[0_14px_34px_-20px_rgba(34,70,212,0.1)]"
      />
      <div
        className={cn(
          'relative rounded-[28px] border border-black/[0.055] bg-white p-6 shadow-[0_22px_54px_-24px_rgba(34,70,212,0.12)] sm:p-8',
          className,
        )}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Signature Dribbble tall white card with sky-blue icon, centered title,
 * and a rising lime-green (#C9F38E / #9BE04D) semi-circle dome that reveals the description on hover/active.
 */
export function LimeRevealCard({
  icon,
  indexLabel,
  title,
  subtitle,
  description,
  active = false,
  onSelect,
  className,
}: {
  icon: ReactNode
  indexLabel?: string
  title: string
  subtitle?: string
  description: string
  active?: boolean
  onSelect?: () => void
  className?: string
}) {
  const reduceMotion = useReducedMotion() ?? false

  return (
    <motion.button
      type="button"
      onClick={onSelect}
      whileHover={reduceMotion ? undefined : { y: -4 }}
      transition={{ duration: 0.25, ease: LANDING_EASE }}
      className={cn(
        'group relative flex min-h-[340px] w-full flex-col items-center justify-start overflow-hidden rounded-[26px] border border-black/[0.055] bg-white px-6 pb-8 pt-8 text-center shadow-[0_14px_40px_-22px_rgba(34,70,212,0.1)] transition-[border-color,box-shadow] duration-300 hover:border-[#4F9EE4]/30 hover:shadow-[0_24px_54px_-24px_rgba(34,70,212,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4F9EE4]/50 sm:min-h-[355px]',
        active && 'border-[#9BE04D]/60 shadow-[0_24px_54px_-24px_rgba(34,70,212,0.16)]',
        className,
      )}
    >
      {/* Top icon + step number */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-[#F3F8FF] text-[#4F9EE4] transition-transform duration-300 group-hover:scale-105">
          {icon}
        </div>
        {indexLabel ? (
          <span className="mt-3 text-[0.7rem] font-medium tracking-[0.14em] text-[#A2A2A8]">
            {indexLabel}
          </span>
        ) : null}
        <h3 className="mt-2 max-w-[16ch] text-[1.15rem] font-medium leading-[1.22] tracking-[-0.02em] text-[#020202]">
          {title}
        </h3>
        {subtitle ? (
          <p className="mt-1 text-[0.78rem] font-medium text-[#4F9EE4]">{subtitle}</p>
        ) : null}
      </div>

      {/* Subtle diagonal hairline accent at rest (matching Dribbble resting card) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-10 h-px -rotate-[12deg] bg-gradient-to-r from-transparent via-black/[0.06] to-transparent transition-opacity duration-300 group-hover:opacity-0"
      />

      {/* Rising lime-green semi-circle dome */}
      <div
        className={cn(
          'pointer-events-none absolute -bottom-10 left-1/2 flex h-[178px] w-[124%] -translate-x-1/2 flex-col items-center justify-start rounded-t-[999px] bg-[#D8F79A] px-10 pt-7 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          active
            ? 'translate-y-0 opacity-100'
            : 'translate-y-[70%] opacity-85 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
        )}
      >
        <p
          className={cn(
            'max-w-[26ch] text-[0.83rem] leading-[1.45] text-[#1A260D] transition-opacity duration-200',
            active
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100',
          )}
        >
          {description}
        </p>
      </div>
    </motion.button>
  )
}
