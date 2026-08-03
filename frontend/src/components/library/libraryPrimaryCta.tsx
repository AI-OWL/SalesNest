import type { ButtonHTMLAttributes, ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Matches {@link CompanyDnaResumeStrip} “Continue” , shared library primary actions. */
export const libraryPrimaryCtaClass =
  'inline-flex shrink-0 items-center justify-center gap-0.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:pointer-events-none disabled:opacity-50'

export const libraryPrimaryCtaClassLg =
  'inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-[color:var(--blue)] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40 disabled:pointer-events-none disabled:opacity-50'

type LibraryPrimaryCtaButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  showChevron?: boolean
  size?: 'sm' | 'lg'
}

export function LibraryPrimaryCtaButton({
  className,
  children,
  showChevron = true,
  size = 'sm',
  type = 'button',
  ...props
}: LibraryPrimaryCtaButtonProps) {
  return (
    <button
      type={type}
      className={cn(size === 'lg' ? libraryPrimaryCtaClassLg : libraryPrimaryCtaClass, className)}
      {...props}
    >
      {children}
      {showChevron ? <ChevronRight className="size-3.5 opacity-90" aria-hidden /> : null}
    </button>
  )
}

type LibraryPrimaryCtaLinkProps = {
  href: string
  className?: string
  children: ReactNode
  showChevron?: boolean
  size?: 'sm' | 'lg'
}

export function LibraryPrimaryCtaLink({
  href,
  className,
  children,
  showChevron = true,
  size = 'sm',
}: LibraryPrimaryCtaLinkProps) {
  return (
    <Link
      href={href}
      className={cn(size === 'lg' ? libraryPrimaryCtaClassLg : libraryPrimaryCtaClass, className)}
    >
      {children}
      {showChevron ? <ChevronRight className="size-3.5 opacity-90" aria-hidden /> : null}
    </Link>
  )
}
