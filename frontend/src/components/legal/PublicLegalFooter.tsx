import { cn } from '@/lib/utils'

const PRIVACY_HREF = '/privacy'
const TERMS_HREF = '/terms'
const CONTACT_EMAIL = 'info@salesnest.org'

type PublicLegalFooterProps = {
  /** Marketing / legal pages vs auth shell. */
  variant?: 'marketing' | 'auth'
  className?: string
}

/**
 * Minimal public legal links — plain anchors, no JS required.
 */
export function PublicLegalFooter({ variant = 'marketing', className }: PublicLegalFooterProps) {
  const linkClass =
    variant === 'auth'
      ? 'text-[color:var(--text-40)] underline-offset-2 transition-colors hover:text-[color:var(--text)] hover:underline'
      : 'text-[color:var(--text-40)] underline-offset-2 transition-colors hover:text-[color:var(--text)] hover:underline'

  return (
    <footer
      className={cn(
        'shrink-0 border-t border-[color:var(--line2)] bg-transparent',
        variant === 'marketing' && 'border-[color:color-mix(in_oklab,var(--text)_8%,transparent)]',
        className,
      )}
    >
      <nav
        className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6 py-8 text-xs leading-relaxed sm:text-sm"
        aria-label="Legal and contact"
      >
        <a href={PRIVACY_HREF} className={linkClass}>
          Privacy Policy
        </a>
        <a href={TERMS_HREF} className={linkClass}>
          Terms of Service
        </a>
        <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
          Contact: {CONTACT_EMAIL}
        </a>
      </nav>
    </footer>
  )
}
