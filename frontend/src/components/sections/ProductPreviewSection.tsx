'use client'

import Image from 'next/image'
import { ArrowRight, Play } from 'lucide-react'
import { BookDemoButton } from '@/components/landing/BookDemoButton'
import { cn } from '@/lib/utils'

type ProductPreviewSectionProps = {
  /** Optional product screenshot — leave empty for the placeholder. */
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
  'Turn Company Information into Hatch practice modules, voice role plays, and manager ready proof so every new hire rehearses before pipeline is on the line.'

export function ProductPreviewSection({
  imageSrc = null,
  imageAlt = 'SalesNest product preview',
  subtitle = DEFAULT_SUBTITLE,
  className,
}: ProductPreviewSectionProps) {
  return (
    <section
      id="preview"
      className={cn(
        'relative flex w-full items-center px-[clamp(24px,5vw,48px)] py-[clamp(1.5rem,4vh,3rem)]',
        className,
      )}
    >
      <div className="mx-auto grid h-full min-h-0 w-full max-w-7xl grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.25fr)] lg:gap-12 xl:gap-14">
        {/* Left — copy */}
        <div className="flex max-w-xl flex-col items-start text-left lg:max-w-none">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-[color:var(--border)] bg-[color:var(--bg2)] py-1.5 pl-1.5 pr-3.5">
            <div className="flex -space-x-2">
              {AVATARS.map((avatar) => (
                <span
                  key={avatar.alt}
                  className="relative size-7 overflow-hidden rounded-full border-2 border-[color:var(--bg2)] bg-[color:var(--bg3)]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={avatar.src} alt="" className="size-full object-cover" />
                </span>
              ))}
            </div>
            <span className="text-sm font-medium text-[color:var(--text-subhead)]">
              Join leading sales teams
              <span className="ml-1 text-[color:var(--text-40)]" aria-hidden>
                →
              </span>
            </span>
          </div>

          <h1 className="mt-4 font-display text-[clamp(1.7rem,3.6vw,3.35rem)] font-bold leading-[1.08] tracking-[-0.035em] text-[color:var(--text)] sm:mt-6">
            Make Great Sales Performance Repeatable
          </h1>

          <p className="mt-4 max-w-md text-[clamp(0.95rem,1.3vw,1.1rem)] leading-relaxed text-[color:var(--text-subhead)]">
            {subtitle}
          </p>

          <BookDemoButton className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[color:var(--brand)] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(79,142,247,0.22)] transition-colors hover:bg-[color:var(--brand-hover)]">
            Book a demo
            <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
          </BookDemoButton>

          <p className="mt-3 text-sm text-[color:var(--text-40)]">
            No setup fee. Works in 48 hours.
          </p>
        </div>

        {/* Right — product screenshot + hover CTA */}
        <div className="group relative w-full min-w-0 lg:-mr-2 xl:-mr-4">
          <div
            className={cn(
              'relative aspect-[3016/1654] w-full max-h-[min(34dvh,280px)] overflow-hidden rounded-2xl border border-[color:var(--border)] sm:max-h-[min(40dvh,360px)] lg:max-h-[min(52dvh,520px)]',
              'bg-[color:var(--bg2)] shadow-[0_24px_70px_color-mix(in_oklab,var(--text)_12%,transparent)]',
            )}
          >
            {imageSrc ? (
              <Image
                src={imageSrc}
                alt={imageAlt}
                fill
                priority
                className="object-contain object-center"
                sizes="(max-width: 1024px) 100vw, 720px"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
                <div className="rounded-xl border border-dashed border-[color:var(--border-hover)] bg-[color:var(--bg3)] px-5 py-8">
                  <p className="text-sm font-semibold text-[color:var(--text)]">
                    Product screenshot
                  </p>
                  <p className="mt-1.5 max-w-[16rem] text-xs leading-relaxed text-[color:var(--text-40)]">
                    Drop your image here. Pass <code className="text-[color:var(--brand)]">imageSrc</code> to this section.
                  </p>
                </div>
              </div>
            )}

            {/* Hover / focus overlay */}
            <div
              className={cn(
                'absolute inset-0 flex items-center justify-center bg-[color:color-mix(in_oklab,var(--cosmos-base)_18%,transparent)] transition-opacity duration-200',
                'opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100',
                'group-focus-within:opacity-100',
              )}
            >
              <BookDemoButton
                className={cn(
                  'inline-flex items-center gap-2.5 rounded-full px-5 py-3 text-sm font-semibold text-white',
                  'bg-black/60 backdrop-blur-md transition-transform duration-200',
                  'hover:bg-black/70 hover:scale-[1.03]',
                  'shadow-[0_12px_40px_rgba(0,0,0,0.35)]',
                )}
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-white/15">
                  <Play className="size-3.5 fill-white text-white" aria-hidden />
                </span>
                How it&apos;s used
              </BookDemoButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
