import type { LegalDocument } from '@/content/legal/types'
import { cn } from '@/lib/utils'

type LegalDocumentContentProps = {
  document: LegalDocument
  /** Modal auth skin vs standalone marketing page. */
  variant?: 'default' | 'auth' | 'page'
  className?: string
}

function SectionBlock({
  index,
  title,
  lead,
  paragraphs,
  bullets,
  linkedParagraph,
  variant,
}: {
  index: number
  title: string
  lead?: string
  paragraphs?: string[]
  bullets?: string[]
  linkedParagraph?: LegalDocument['sections'][number]['linkedParagraph']
  variant: 'default' | 'auth' | 'page'
}) {
  const isAuth = variant === 'auth'
  const isPage = variant === 'page'

  return (
    <section
      className={cn(
        'rounded-xl border px-4 py-4 sm:px-5 sm:py-5',
        isAuth && 'sn-legal-modal-section',
        isPage && 'border-[color:var(--line2)] bg-[color:var(--s1)]',
        !isAuth && !isPage && 'border-[color:var(--line2)] bg-[color:var(--s1)]',
      )}
    >
      <div className="mb-3 flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-sn-xs font-semibold tabular-nums',
            isAuth
              ? 'sn-legal-modal-index'
              : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]',
          )}
          aria-hidden
        >
          {index}
        </span>
        <div className="min-w-0 space-y-1">
          <h2
            className={cn(
              'text-sn-base font-semibold leading-snug tracking-tight',
              isAuth || isPage ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
            )}
          >
            {title}
          </h2>
          {lead ? (
            <p
              className={cn(
                'text-sn-base leading-relaxed',
                isAuth || isPage ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
              )}
            >
              {lead}
            </p>
          ) : null}
        </div>
      </div>

      {bullets?.length ? (
        <ul className="ml-9 space-y-2.5">
          {bullets.map((item) => (
            <li
              key={item.slice(0, 64)}
              className={cn(
                'relative pl-4 text-sn-base leading-[1.65] before:absolute before:left-0 before:top-[0.55em] before:size-1.5 before:rounded-full',
                isAuth || isPage
                  ? 'text-[color:var(--text-subhead)] before:bg-[color:var(--brand)]'
                  : 'text-[color:var(--t2)] before:bg-[color:var(--blue)]',
              )}
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}

      {linkedParagraph ? (
        <p
          className={cn(
            'text-sn-base leading-[1.65]',
            bullets?.length ? 'ml-9 mt-3' : 'ml-9',
            isAuth || isPage ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
          )}
        >
          {linkedParagraph.before}
          <a
            href={linkedParagraph.href}
            className={cn(
              'font-medium underline underline-offset-2',
              isAuth || isPage
                ? 'text-[color:var(--brand)] hover:text-[color:var(--brand-hover)]'
                : 'text-[color:var(--blue)] hover:opacity-90',
            )}
            target="_blank"
            rel="noreferrer"
          >
            {linkedParagraph.linkText}
          </a>
          {linkedParagraph.after}
        </p>
      ) : null}

      {paragraphs?.length ? (
        <div className={cn('space-y-3', bullets?.length || linkedParagraph ? 'ml-9 mt-3' : 'ml-9')}>
          {paragraphs.map((paragraph) => (
            <p
              key={paragraph.slice(0, 64)}
              className={cn(
                'text-sn-base leading-[1.65]',
                isAuth || isPage ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
              )}
            >
              {paragraph}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  )
}

export function LegalDocumentContent({
  document,
  variant = 'default',
  className,
}: LegalDocumentContentProps) {
  const isAuth = variant === 'auth'
  const isPage = variant === 'page'

  return (
    <div className={cn('space-y-6', className)}>
      <header className="space-y-3">
        <p
          className={cn(
            'text-sm leading-relaxed',
            isAuth || isPage ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
          )}
        >
          {document.summary}
        </p>

        <div
          className={cn(
            'rounded-xl border px-4 py-3.5',
            isAuth && 'sn-legal-modal-highlight',
            isPage && 'border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--brand)_6%,var(--s1))]',
            !isAuth && !isPage && 'border-[color:var(--line2)] bg-[color:var(--s1)]',
          )}
        >
          <p
            className={cn(
              'mb-2 text-sn-xs font-semibold uppercase tracking-[0.14em]',
              isAuth || isPage ? 'text-[color:var(--brand-soft)]' : 'text-[color:var(--blue)]',
            )}
          >
            Quick summary
          </p>
          <ul className="space-y-2">
            {document.highlights.map((item) => (
              <li
                key={item}
                className={cn(
                  'flex gap-2 text-sn-sm leading-snug sm:text-sn-base',
                  isAuth || isPage ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
                )}
              >
                <span
                  className={isAuth || isPage ? 'text-[color:var(--brand)]' : 'text-[color:var(--blue)]'}
                  aria-hidden
                >
                  ✓
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className={cn('text-xs', isAuth || isPage ? 'text-[color:var(--text-40)]' : 'text-[color:var(--t3)]')}>
          Last updated {document.lastUpdated}
        </p>
      </header>

      <div className="space-y-4">
        {document.sections.map((section, index) => (
          <SectionBlock
            key={section.title}
            index={index + 1}
            title={section.title}
            lead={section.lead}
            paragraphs={section.paragraphs}
            bullets={section.bullets}
            linkedParagraph={section.linkedParagraph}
            variant={variant}
          />
        ))}
      </div>

      <p
        className={cn(
          'border-t pt-4 text-left text-xs leading-relaxed',
          isAuth || isPage ? 'border-[color:var(--border)] text-[color:var(--text-40)]' : 'border-[color:var(--line2)] text-[color:var(--t3)]',
        )}
      >
        Questions?{' '}
        <a
          href={`mailto:${document.contactEmail}?subject=${encodeURIComponent(document.title)}`}
          className={cn(
            'font-medium underline underline-offset-2',
            isAuth || isPage
              ? 'text-[color:var(--brand)] hover:text-[color:var(--brand-hover)]'
              : 'text-[color:var(--blue)] hover:opacity-90',
          )}
        >
          {document.contactEmail}
        </a>
      </p>
    </div>
  )
}
