'use client'

import * as React from 'react'
import Image from 'next/image'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { BookOpen, Check, Copy, Dna, Link2, Sparkles, Upload } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// --- ReferralCard (generic; theme-aware via shadcn tokens + optional className) ---

export interface ReferralStep {
  icon: React.ReactNode
  text: React.ReactNode
}

export interface ReferralCardProps {
  badgeText: string
  title: string
  description: string
  imageUrl: string
  steps: ReferralStep[]
  referralLink: string
  className?: string
}

const cardVariants = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.42, ease: [0.22, 1, 0.36, 1] as const } },
}

const itemVariants = {
  hidden: { opacity: 0, x: -8 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const } },
}

const listVariants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08, delayChildren: 0.12 } },
}

const contentContainerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.06, delayChildren: 0.06 },
  },
}

/**
 * Referral-style explainer card (badge, title, steps, copy link).
 * For dark product shells pass `className` with token overrides (see `CompanyDnaGuideCard`).
 */
export function ReferralCard({
  badgeText,
  title,
  description,
  imageUrl,
  steps,
  referralLink,
  className,
}: ReferralCardProps) {
  const [copied, setCopied] = React.useState(false)
  const reduceMotion = useReducedMotion()
  const isUnsplash = imageUrl.includes('images.unsplash.com')

  const handleCopy = () => {
    void navigator.clipboard.writeText(referralLink).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  const surface = cn(
    'relative w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-lg sm:p-8',
    className,
  )

  const inner = (
    <>
      {isUnsplash ? (
        <Image
          src={imageUrl}
          alt=""
          width={160}
          height={160}
          className="pointer-events-none absolute right-6 top-6 h-28 w-28 select-none object-contain opacity-[0.72] sm:right-8 sm:top-8 sm:h-32 sm:w-32"
          aria-hidden
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- arbitrary remote URLs
        <img
          src={imageUrl}
          alt=""
          className="pointer-events-none absolute right-6 top-6 h-28 w-28 select-none object-contain opacity-[0.72] sm:right-8 sm:top-8 sm:h-32 sm:w-32"
        />
      )}

      <motion.div className="relative z-10" variants={contentContainerVariants} initial="hidden" animate="visible">
        <motion.div variants={itemVariants} className="mb-3 inline-block rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground sm:text-sm">
          {badgeText}
        </motion.div>

        <motion.h2 variants={itemVariants} className="mb-1 pr-24 text-2xl font-bold tracking-tight sm:text-3xl">
          {title}
        </motion.h2>
        <motion.p variants={itemVariants} className="mb-5 max-w-[42ch] text-sm text-muted-foreground sm:mb-6">
          {description}
        </motion.p>

        <div className="mb-5 sm:mb-6">
          <motion.h3 variants={itemVariants} className="mb-3 text-sm font-semibold sm:mb-4">
            How it works
          </motion.h3>
          <motion.ul className="space-y-2.5 sm:space-y-3" variants={listVariants} initial="hidden" animate="visible">
            {steps.map((step, index) => (
              <motion.li key={index} variants={itemVariants} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:size-3.5">
                  {step.icon}
                </span>
                <span className="text-sm leading-snug text-muted-foreground">{step.text}</span>
              </motion.li>
            ))}
          </motion.ul>
        </div>

        <div>
          <motion.h3 variants={itemVariants} className="mb-2 text-sm font-semibold">
            Your invite link
          </motion.h3>
          <motion.div variants={itemVariants} className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-2">
            <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-background px-3 py-2">
              <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <p className="truncate text-xs sm:text-sm">{referralLink}</p>
            </div>
            <Button type="button" onClick={handleCopy} className="w-full shrink-0 sm:w-auto" variant="default">
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="copied"
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: 6 }}
                    className="flex items-center gap-2"
                  >
                    <Check className="size-4" aria-hidden />
                    Copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy"
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: 6 }}
                    className="flex items-center gap-2"
                  >
                    <Copy className="size-4" aria-hidden />
                    Copy link
                  </motion.span>
                )}
              </AnimatePresence>
            </Button>
          </motion.div>
        </div>
      </motion.div>
    </>
  )

  if (reduceMotion) {
    return <div className={surface}>{inner}</div>
  }

  return (
    <motion.div initial="hidden" animate="visible" variants={cardVariants} className={surface}>
      {inner}
    </motion.div>
  )
}

// --- Company DNA: same layout rhythm, SalesNest tokens, actions + share ---

const dnaBadgeTone: Record<'strong' | 'progress' | 'attention', string> = {
  strong:
    'border-[color:color-mix(in_oklab\,var(--blue)_32%\,var(--line2))] bg-[color:color-mix(in_oklab\,var(--blue)_10%\,var(--s4))] text-[color:var(--t1)]',
  progress: 'border-[color:color-mix(in_oklab\,var(--a)_35%\,var(--line2))] bg-[color:var(--at)] text-[color:var(--t1)]',
  attention: 'border-[color:color-mix(in_oklab\,var(--r)_35%\,var(--line2))] bg-[color:color-mix(in_oklab\,var(--r)_12%\,var(--s4))] text-[color:var(--t1)]',
}

/** Decorative — allowed in `next.config.js` `images.remotePatterns`. */
const DNA_GUIDE_ILLUSTRATION =
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=320&h=320&fit=crop&q=80'

export interface CompanyDnaGuideCardProps {
  badgeText: string
  badgeTone: keyof typeof dnaBadgeTone
  companyName: string
  description: string
  overallPercent: number
  lastUpdatedLabel: string
  readinessLine: string
  shareUrl: string
  onAddContent: () => void
  onRegenerate: () => void
  className?: string
  /** When true, omits hero image / duplicate title & stats — use inside a split page hero. */
  embedded?: boolean
  /** With `embedded`, hides the long “How it works” list — share link + actions only. */
  compactEmbedded?: boolean
}

const dnaCardVariants = cardVariants
const dnaItemVariants = itemVariants
const dnaListVariants = listVariants
const dnaContentContainerVariants = contentContainerVariants

/**
 * Company DNA overview: explains the loop, surfaces health, copy link for teammates, primary actions.
 * Layout inspired by referral-card — tuned for dark workspace tokens.
 */
export function CompanyDnaGuideCard({
  badgeText,
  badgeTone,
  companyName,
  description,
  overallPercent,
  lastUpdatedLabel,
  readinessLine,
  shareUrl,
  onAddContent,
  onRegenerate,
  className,
  embedded = false,
  compactEmbedded = false,
}: CompanyDnaGuideCardProps) {
  const [copied, setCopied] = React.useState(false)
  const reduceMotion = useReducedMotion()

  const handleCopy = () => {
    void navigator.clipboard.writeText(shareUrl).then(() => {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    })
  }

  const steps: ReferralStep[] = embedded
    ? [
        {
          icon: <Upload className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <span className="text-[color:var(--t3)]">
              <span className="font-medium text-[color:var(--t2)]">Add sources</span> — we read PDFs, docs, and notes you upload.
            </span>
          ),
        },
        {
          icon: <Sparkles className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <span className="text-[color:var(--t3)]">
              <span className="font-medium text-[color:var(--t2)]">Hatch keeps the profile fresh</span> — product, buyers, and objections stay aligned.
            </span>
          ),
        },
        {
          icon: <BookOpen className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <span className="text-[color:var(--t3)]">
              <span className="font-medium text-[color:var(--t2)]">Build from Library</span> — generate modules grounded in this DNA.
            </span>
          ),
        },
      ]
    : [
        {
          icon: <Upload className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <>
              <span className="font-medium text-[color:var(--t2)]">Add sources</span> — PDFs, docs, call notes, or pasted
              talk tracks.
            </>
          ),
        },
        {
          icon: <Sparkles className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <>
              <span className="font-medium text-[color:var(--t2)]">Hatch updates your profile</span> — product, buyers,
              objections, and competitors stay in sync.
            </>
          ),
        },
        {
          icon: <BookOpen className="size-3.5" strokeWidth={2} aria-hidden />,
          text: (
            <>
              <span className="font-medium text-[color:var(--t2)]">Build training</span> — go to Library and generate
              modules from this DNA.
            </>
          ),
        },
      ]

  const surface = cn(
    'relative w-full overflow-hidden text-[color:var(--t1)]',
    embedded
      ? cn(
          'flex h-full min-h-0 flex-col rounded-none border-0 bg-transparent shadow-none',
          compactEmbedded ? 'p-0 sm:p-0' : 'p-6 sm:p-8',
        )
      : 'max-w-md rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6 shadow-[0_2px_18px_rgba(0,0,0,0.22)] sm:p-8',
    className,
  )

  const inner = (
    <>
      {!embedded ? (
        <Image
          src={DNA_GUIDE_ILLUSTRATION}
          alt=""
          width={176}
          height={176}
          className="pointer-events-none absolute right-4 top-4 size-24 select-none rounded-2xl object-cover opacity-[0.55] ring-1 ring-[color:var(--line2)] sm:right-6 sm:top-6 sm:size-28"
          aria-hidden
        />
      ) : null}

      <motion.div
        className={cn('relative z-10', embedded && 'flex min-h-0 flex-1 flex-col')}
        variants={dnaContentContainerVariants}
        initial="hidden"
        animate="visible"
      >
        {!embedded ? (
          <motion.div
            variants={dnaItemVariants}
            className={cn(
              'mb-3 inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold sm:text-xs',
              dnaBadgeTone[badgeTone],
            )}
          >
            {badgeText}
          </motion.div>
        ) : null}

        {!embedded ? (
          <motion.div variants={dnaItemVariants} className="mb-1 flex items-center gap-2 pr-20 sm:pr-28">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[color:color-mix(in_oklab\,var(--blue)_14%\,transparent)] text-[color:var(--blue)]">
              <Dna className="size-[17px]" strokeWidth={2} aria-hidden />
            </span>
            <h2 className="min-w-0 text-xl font-bold leading-tight tracking-[-0.03em] sm:text-2xl">{companyName}</h2>
          </motion.div>
        ) : null}

        {!embedded ? (
          <motion.p variants={dnaItemVariants} className="mb-4 max-w-[44ch] text-[13px] leading-relaxed text-[color:var(--t3)] sm:mb-5 sm:text-sm">
            {description}
          </motion.p>
        ) : null}

        {!embedded ? (
          <motion.div
            variants={dnaItemVariants}
            className="mb-5 grid grid-cols-2 gap-2 sm:mb-6 sm:grid-cols-3 sm:gap-3"
          >
            <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)]/40 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Strength</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[color:var(--t1)]">{overallPercent}%</p>
            </div>
            <div className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)]/40 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Updated</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-[color:var(--t2)]">{lastUpdatedLabel}</p>
            </div>
            <div className="col-span-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s4)]/40 px-3 py-2 sm:col-span-1">
              <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">Modules</p>
              <p className="mt-0.5 line-clamp-2 text-[11px] font-medium leading-snug text-[color:var(--t2)]">{readinessLine}</p>
            </div>
          </motion.div>
        ) : null}

        {!(embedded && compactEmbedded) ? (
          <div className={cn('mb-4 sm:mb-5', embedded && 'min-h-0 flex-1')}>
            <motion.h3 variants={dnaItemVariants} className="mb-2 text-[12px] font-semibold text-[color:var(--t1)] sm:text-[13px]">
              {embedded ? 'How it works' : 'How Company DNA works'}
            </motion.h3>
            <motion.ul className="space-y-2 sm:space-y-2.5" variants={dnaListVariants} initial="hidden" animate="visible">
              {steps.map((step, index) => (
                <motion.li key={index} variants={dnaItemVariants} className="flex items-start gap-2.5 sm:gap-3">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] bg-[color:var(--s4)]/50 text-[color:var(--blue)] [&_svg]:size-3.5">
                    {step.icon}
                  </span>
                  <span className="text-[12px] leading-snug text-[color:var(--t3)] sm:text-[13px]">{step.text}</span>
                </motion.li>
              ))}
            </motion.ul>
          </div>
        ) : null}

        <div className={embedded && !compactEmbedded ? 'mt-auto' : ''}>
          <motion.h3 variants={dnaItemVariants} className="mb-1.5 text-[12px] font-semibold text-[color:var(--t1)] sm:text-[13px]">
            {embedded && compactEmbedded ? 'Team link' : 'Share with your team'}
          </motion.h3>
          <motion.p variants={dnaItemVariants} className="mb-2 text-[11px] leading-snug text-[color:var(--t2)] sm:text-xs">
            {embedded && compactEmbedded
              ? 'Same workspace sign-in as the rest of SalesNest.'
              : embedded
                ? 'Same sign-in rules as the rest of SalesNest.'
                : 'Anyone with this link can open Company DNA in this workspace (same sign-in rules apply).'}
          </motion.p>
          <motion.div variants={dnaItemVariants} className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-2">
            <div className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2">
              <Link2 className="size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
              <p className="truncate text-[11px] text-[color:var(--t2)] sm:text-xs">{shareUrl}</p>
            </div>
            <Button
              type="button"
              onClick={handleCopy}
              className="w-full shrink-0 border-[color:var(--line2)] bg-[color:var(--s4)] text-[color:var(--t1)] hover:bg-[color:var(--s3)] sm:w-auto"
              variant="secondary"
            >
              <AnimatePresence mode="wait" initial={false}>
                {copied ? (
                  <motion.span
                    key="copied"
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: 6 }}
                    className="flex items-center gap-2"
                  >
                    <Check className="size-4" aria-hidden />
                    Copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="copy"
                    initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: 6 }}
                    className="flex items-center gap-2"
                  >
                    <Copy className="size-4" aria-hidden />
                    Copy link
                  </motion.span>
                )}
              </AnimatePresence>
            </Button>
          </motion.div>
        </div>

        <motion.div
          variants={dnaItemVariants}
          className={cn(
            'mt-4 flex flex-col gap-2 sm:mt-5 sm:flex-row sm:gap-2',
            embedded && compactEmbedded && 'mt-3 sm:mt-4',
          )}
        >
          <Button
            type="button"
            className="w-full border-0 !bg-[color:var(--blue)] !text-white hover:!bg-[color:var(--blue)] hover:opacity-95 sm:flex-1"
            onClick={onAddContent}
          >
            Add content
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full border-[color:var(--line2)] bg-transparent text-[color:var(--t1)] hover:bg-[color:var(--s4)] sm:flex-1"
            onClick={onRegenerate}
          >
            Regenerate
          </Button>
        </motion.div>
      </motion.div>
    </>
  )

  if (reduceMotion) {
    return <div className={surface}>{inner}</div>
  }

  return (
    <motion.div initial="hidden" animate="visible" variants={dnaCardVariants} className={surface}>
      {inner}
    </motion.div>
  )
}
