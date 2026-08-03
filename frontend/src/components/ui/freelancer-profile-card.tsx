'use client'

import * as React from 'react'
import Image from 'next/image'
import { motion } from 'framer-motion'
import { Bookmark, Star } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'

type MotionConflictHtml = Pick<
  React.HTMLAttributes<HTMLDivElement>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart' | 'onAnimationEnd' | 'onAnimationIteration'
>

export interface FreelancerProfileCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | keyof MotionConflictHtml> {
  name: string
  /** Subtitle under name (e.g. role or rank line). */
  title: string
  avatarSrc: string
  bannerSrc: string
  /** 0 to 5 display (e.g. average score / 20). */
  rating: number
  duration: string
  rate: string
  tools: React.ReactNode
  /** @deprecated use onCta */
  onGetInTouch?: () => void
  onBookmark?: () => void
  ctaLabel?: string
  onCta?: () => void
  hideBookmark?: boolean
  hideCta?: boolean
  /** Match SalesNest Hatch / team surfaces (dark tokens). */
  variant?: 'default' | 'enterprise'
  /** Disable hover scale inside modals. */
  disableHoverScale?: boolean
  className?: string
}

const cardVariants = {
  initial: { opacity: 0, y: 16 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0, 0, 0.2, 1] as const },
  },
  hover: {
    scale: 1.02,
    transition: { duration: 0.25 },
  },
}

const contentVariants = {
  initial: {},
  animate: {
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.12,
    },
  },
}

const itemVariants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28 } },
}

export const FreelancerProfileCard = React.forwardRef<HTMLDivElement, FreelancerProfileCardProps>(
  (
    {
      className,
      name,
      title,
      avatarSrc,
      bannerSrc,
      rating,
      duration,
      rate,
      tools,
      onGetInTouch,
      onBookmark,
      ctaLabel,
      onCta,
      hideBookmark = false,
      hideCta = false,
      variant = 'default',
      disableHoverScale = false,
      ...props
    },
    ref,
  ) => {
    const avatarName = name
      .split(' ')
      .map((n) => n[0])
      .join('')

    const handleCta = onCta ?? onGetInTouch
    const label = ctaLabel ?? 'Get in touch'
    const ent = variant === 'enterprise'

    return (
      <motion.div
        ref={ref}
        className={cn(
          'relative w-full max-w-sm overflow-hidden rounded-2xl shadow-lg',
          ent
            ? 'border border-[color:color-mix(in_oklab,var(--line2)_48%,transparent)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-[0_12px_40px_-24px_rgba(0,0,0,0.65)]'
            : 'border border-border bg-card text-card-foreground',
          className,
        )}
        variants={cardVariants}
        initial="initial"
        animate="animate"
        whileHover={disableHoverScale ? undefined : 'hover'}
        {...props}
      >
        <div className={cn('relative h-32 w-full', ent ? 'bg-[color:var(--s3)]' : '')}>
          <Image
            src={bannerSrc}
            alt=""
            fill
            className="object-cover opacity-95"
            sizes="(max-width: 640px) 100vw, 384px"
            unoptimized
          />
        </div>

        {!hideBookmark ? (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className={cn(
              'absolute right-4 top-4 h-9 w-9 rounded-lg backdrop-blur-sm',
              ent
                ? 'border border-[color:color-mix(in_oklab,var(--line2)_40%,transparent)] bg-[color:var(--s1)]/75 text-[color:var(--t2)] hover:bg-[color:var(--s3)]'
                : 'bg-background/50 text-card-foreground/80 hover:bg-background/70',
            )}
            onClick={onBookmark}
            aria-label="Bookmark profile"
          >
            <Bookmark className="h-4 w-4" />
          </Button>
        ) : null}

        <div className="absolute left-1/2 top-32 -translate-x-1/2 -translate-y-1/2">
          <Avatar className="h-20 w-20 border-4 border-[color:var(--s2)] shadow-md" size="lg">
            <AvatarImage src={avatarSrc} alt={name} />
            <AvatarFallback className={ent ? 'bg-[color:var(--s4)] text-[color:var(--t1)]' : ''}>{avatarName}</AvatarFallback>
          </Avatar>
        </div>

        <motion.div className={cn('px-6 pb-6 pt-12')} variants={contentVariants} initial="initial" animate="animate">
          <motion.div className="mb-4 flex items-start justify-between gap-3" variants={itemVariants}>
            <div className="min-w-0">
              <h2 className={cn('text-xl font-semibold tracking-tight', ent ? 'text-[color:var(--t1)]' : 'text-card-foreground')}>{name}</h2>
              <p className={cn('text-sm', ent ? 'text-[color:var(--t2)]' : 'text-muted-foreground')}>{title}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1.5">
              <div className="flex gap-1.5">{tools}</div>
              <span className={cn('text-xs', ent ? 'text-[color:var(--t3)]' : 'text-muted-foreground')}>Practice</span>
            </div>
          </motion.div>

          <motion.div
            className={cn(
              'my-6 flex items-center justify-around rounded-xl p-4',
              ent
                ? 'border border-[color:color-mix(in_oklab,var(--line2)_38%,transparent)] bg-[color:var(--s1)]/50'
                : 'border border-border bg-background/30',
            )}
            variants={itemVariants}
          >
            <StatItem icon={Star} value={rating.toFixed(1)} label="score / 5" ent={ent} />
            <Divider ent={ent} />
            <StatItem value={duration} label="volume" ent={ent} />
            <Divider ent={ent} />
            <StatItem value={rate} label="XP" ent={ent} />
          </motion.div>

          {!hideCta && handleCta ? (
            <motion.div variants={itemVariants}>
              <Button
                type="button"
                className={cn(
                  'w-full',
                  ent && 'bg-[color:var(--blue)] text-white hover:bg-[color:color-mix(in_oklab,var(--blue)_88%,black)]',
                )}
                size="lg"
                onClick={handleCta}
              >
                {label}
              </Button>
            </motion.div>
          ) : null}
        </motion.div>
      </motion.div>
    )
  },
)
FreelancerProfileCard.displayName = 'FreelancerProfileCard'

function StatItem({
  icon: Icon,
  value,
  label,
  ent,
}: {
  icon?: React.ElementType
  value: string | number
  label: string
  ent: boolean
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-1 text-center sm:px-2">
      <div className="flex items-center gap-1">
        {Icon ? (
          <Icon className={cn('h-4 w-4', ent ? 'text-[color:var(--t3)]' : 'text-muted-foreground')} />
        ) : null}
        <span className={cn('text-base font-semibold tabular-nums', ent ? 'text-[color:var(--t1)]' : 'text-card-foreground')}>{value}</span>
      </div>
      <span className={cn('text-[10px] uppercase tracking-wide', ent ? 'text-[color:var(--t3)]' : 'text-muted-foreground')}>{label}</span>
    </div>
  )
}

function Divider({ ent }: { ent: boolean }) {
  return (
    <div
      className={cn(
        'h-10 w-px shrink-0',
        ent ? 'bg-[color:color-mix(in_oklab,var(--line2)_55%,transparent)]' : 'bg-border',
      )}
    />
  )
}
