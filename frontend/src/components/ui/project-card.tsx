'use client'

import * as React from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface ProjectCardProps extends React.HTMLAttributes<HTMLDivElement> {
  imgSrc?: string
  imgAlt?: string
  title: string
  description?: string
  link: string
  linkText?: string
  onCtaClick?: () => void
  meta?: string
  headerSlot?: React.ReactNode
  headerClassName?: string
  headerOverlay?: React.ReactNode
  badges?: React.ReactNode
  footerSlot?: React.ReactNode
  externalLink?: boolean
}

const ProjectCard = React.forwardRef<HTMLDivElement, ProjectCardProps>(
  (
    {
      className,
      imgSrc,
      imgAlt,
      title,
      description,
      link,
      linkText = 'View Project',
      onCtaClick,
      meta,
      headerSlot,
      headerClassName,
      headerOverlay,
      badges,
      footerSlot,
      externalLink,
      ...props
    },
    ref,
  ) => {
    const isInternal = link.startsWith('/') && !externalLink

    const ctaClassName =
      'group/button mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[color:var(--blue)] transition-all duration-300 hover:text-[color:var(--blue-h)] hover:underline'

    const ctaContent = (
      <>
        {linkText}
        <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover/button:translate-x-1" />
      </>
    )

    return (
      <div
        ref={ref}
        className={cn(
          'group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl',
          'border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-sm',
          'transition-all duration-500 ease-in-out hover:-translate-y-1 hover:border-[color:var(--line2)] hover:shadow-[0_12px_40px_rgba(0,0,0,0.35)]',
          className,
        )}
        {...props}
      >
        <div
          className={cn(
            'relative aspect-[16/9] overflow-hidden bg-[color:var(--s3)]',
            headerClassName,
          )}
        >
          {headerSlot ? (
            headerSlot
          ) : imgSrc ? (
            // eslint-disable-next-line @next/next/no-img-element -- arbitrary external URLs from library cards
            <img
              src={imgSrc}
              alt={imgAlt ?? title}
              className="h-full w-full object-cover transition-transform duration-700 ease-in-out group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <div className="h-full w-full bg-[color:var(--s3)]" aria-hidden />
          )}
          {headerOverlay ? (
            <>
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[color:color-mix(in_oklab,var(--s2)_72%,transparent)] to-transparent"
                aria-hidden
              />
              <div className="absolute inset-0 z-[1] flex flex-col justify-between p-3.5">
                {headerOverlay}
              </div>
            </>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col p-6">
          <h3 className="line-clamp-2 text-lg font-bold leading-snug tracking-tight text-[color:var(--t1)]">
            {title}
          </h3>
          {meta ? (
            <p className="mt-1.5 line-clamp-1 text-sm text-[color:var(--t2)]">{meta}</p>
          ) : null}
          {description ? (
            <p className="mt-3 line-clamp-3 flex-1 text-sm leading-relaxed text-[color:var(--t1)]">
              {description}
            </p>
          ) : (
            <div className="flex-1" />
          )}

          {badges ? <div className="mt-4 flex flex-wrap gap-1.5">{badges}</div> : null}

          {onCtaClick ? (
            <button type="button" className={ctaClassName} onClick={(e) => { e.stopPropagation(); onCtaClick() }}>
              {ctaContent}
            </button>
          ) : isInternal ? (
            <Link href={link} className={ctaClassName} onClick={(e) => e.stopPropagation()}>
              {ctaContent}
            </Link>
          ) : (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className={ctaClassName}
              onClick={(e) => e.stopPropagation()}
            >
              {ctaContent}
            </a>
          )}

          {footerSlot ? (
            <div className="mt-3 border-t border-[color:var(--line)] pt-3">{footerSlot}</div>
          ) : null}
        </div>
      </div>
    )
  },
)
ProjectCard.displayName = 'ProjectCard'

export { ProjectCard }
