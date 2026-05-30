'use client'

import * as React from 'react'
import { Marquee } from '@/components/ui/3d-testimonails'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

/** Curated Unsplash portraits (allowed in next.config remotePatterns). */
const testimonials = [
  {
    name: 'Jordan Lee',
    username: '@jordan',
    body: 'Ramp scorecards finally match how our team actually sells.',
    img: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=128&h=128&fit=crop&crop=face',
    tag: 'RevOps',
  },
  {
    name: 'Priya Shah',
    username: '@priya',
    body: 'Coaching moments are visible without living in spreadsheets.',
    img: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=128&h=128&fit=crop&crop=face',
    tag: 'Enablement',
  },
  {
    name: 'Marcus Cole',
    username: '@marcus',
    body: 'Reps practice pitches before they hit real prospects — huge win.',
    img: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=128&h=128&fit=crop&crop=face',
    tag: 'Sales leader',
  },
  {
    name: 'Elena Ruiz',
    username: '@elena',
    body: 'Onboarding time dropped; managers see readiness at a glance.',
    img: 'https://images.unsplash.com/photo-1544005313-94ddf0286ad2?w=128&h=128&fit=crop&crop=face',
    tag: 'GTM',
  },
  {
    name: 'Sam Okonkwo',
    username: '@sam',
    body: 'Clean handoffs between marketing, sales, and CS on one surface.',
    img: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=128&h=128&fit=crop&crop=face',
    tag: 'CS leadership',
  },
  {
    name: 'Taylor Kim',
    username: '@taylor',
    body: 'The product feels calm and fast — our team actually adopted it.',
    img: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=128&h=128&fit=crop&crop=face',
    tag: 'AE team',
  },
] as const

function TestimonialCard({
  img,
  name,
  username,
  body,
  tag,
}: (typeof testimonials)[number]) {
  return (
    <div
      className={cn(
        'sn-auth-tcard w-[200px] shrink-0 rounded-xl transition-transform duration-300 hover:border-[color:var(--border-hover)]',
      )}
    >
      <div className="p-4 pt-4">
        <div className="flex items-center gap-2.5">
          <Avatar className="size-9 border border-[color:var(--border)]">
            <AvatarImage src={img} alt="" />
            <AvatarFallback className="bg-[color:color-mix(in_oklab,var(--brand)_12%,transparent)] text-xs font-semibold text-[color:var(--brand)]">
              {name[0]}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 flex-col">
            <p className="truncate text-sm font-medium text-[color:var(--text)]">{name}</p>
            <p className="truncate text-[11px] font-medium text-[color:var(--text-40)]">{username}</p>
          </div>
        </div>
        <span className="sn-auth-tag mt-2 inline-block rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide">
          {tag}
        </span>
        <blockquote className="mt-2.5 text-[13px] leading-snug text-[color:var(--text)]">&ldquo;{body}&rdquo;</blockquote>
      </div>
    </div>
  )
}

const columnClass = 'h-[min(72vh,520px)] max-h-full w-[200px] shrink-0 [--duration:52s] [--gap:0.75rem] opacity-95'

/**
 * Decorative 3D testimonial columns for the auth left rail — teal/indigo accents, dark glass cards.
 */
function testimonialStrip() {
  return testimonials.map((review) => <TestimonialCard key={review.username} {...review} />)
}

export function AuthLoginLeft3dTestimonials({ className }: { className?: string }) {
  return (
    <div
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
      aria-hidden
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_40%,color-mix(in_oklab,var(--brand)_10%,transparent),transparent_65%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_50%_45%_at_80%_20%,color-mix(in_oklab,var(--brand)_8%,transparent),transparent_55%)]" />

      <div className="flex h-full w-full items-center justify-center [perspective:1100px]">
        <div
          className="pointer-events-auto flex flex-row items-stretch gap-3 sm:gap-4"
          style={{
            transform:
              'translateX(-12px) translateY(8px) translateZ(-80px) rotateX(18deg) rotateY(-12deg) rotateZ(9deg)',
            transformStyle: 'preserve-3d',
          }}
        >
          <Marquee vertical pauseOnHover repeat={3} className={columnClass}>
            {testimonialStrip()}
          </Marquee>
          <Marquee vertical pauseOnHover reverse repeat={3} className={columnClass}>
            {testimonialStrip()}
          </Marquee>
          <Marquee vertical pauseOnHover repeat={3} className={cn(columnClass, '[--duration:46s]')}>
            {testimonialStrip()}
          </Marquee>
          <Marquee vertical pauseOnHover reverse repeat={3} className={cn(columnClass, '[--duration:58s]')}>
            {testimonialStrip()}
          </Marquee>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[18%] bg-gradient-to-b from-[color:var(--cosmos-base)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-[22%] bg-gradient-to-t from-[color:var(--cosmos-base)]" />
      <div className="pointer-events-none absolute inset-y-0 left-0 z-[1] w-[12%] bg-gradient-to-r from-[color:var(--cosmos-base)]" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-[1] w-[14%] bg-gradient-to-l from-[color:var(--cosmos-base)]" />
    </div>
  )
}
