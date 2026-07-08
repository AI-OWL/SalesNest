'use client'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { LegalDocument } from '@/content/legal/types'
import { cn } from '@/lib/utils'

type LegalDocumentModalProps = {
  document: LegalDocument | null
  open: boolean
  onOpenChange: (open: boolean) => void
  variant?: 'default' | 'auth'
}

/** Solid popup shell — matches TeamMemberCrudDialogs / ScenarioPreviewDialog (no transparent panels). */
const MODAL_SHELL = {
  default:
    'flex max-h-[min(90dvh,780px)] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-0 text-[color:var(--t1)] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.75)] ring-0 sm:max-w-2xl',
  auth:
    'flex max-h-[min(90dvh,780px)] flex-col gap-0 overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[#222226] p-0 text-[color:var(--text)] shadow-[0_24px_64px_rgba(0,0,0,0.88)] ring-0 sm:max-w-2xl',
} as const

function SectionBlock({
  index,
  title,
  lead,
  paragraphs,
  bullets,
  variant,
}: {
  index: number
  title: string
  lead?: string
  paragraphs?: string[]
  bullets?: string[]
  variant: 'default' | 'auth'
}) {
  const isAuth = variant === 'auth'

  return (
    <section
      className={cn(
        'rounded-xl border px-4 py-4 sm:px-5 sm:py-5',
        isAuth ? 'border-[color:var(--border)] bg-[#1c1c1f]' : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
      )}
    >
      <div className="mb-3 flex items-start gap-3">
        <span
          className={cn(
            'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums',
            isAuth
              ? 'bg-[#2a2a2f] text-[color:var(--brand-soft)]'
              : 'bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]',
          )}
          aria-hidden
        >
          {index}
        </span>
        <div className="min-w-0 space-y-1">
          <h3
            className={cn(
              'text-[15px] font-semibold leading-snug tracking-tight',
              isAuth ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
            )}
          >
            {title}
          </h3>
          {lead ? (
            <p
              className={cn(
                'text-[14px] leading-relaxed',
                isAuth ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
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
                'relative pl-4 text-[14px] leading-[1.65] before:absolute before:left-0 before:top-[0.55em] before:size-1.5 before:rounded-full',
                isAuth
                  ? 'text-[color:var(--text-subhead)] before:bg-[color:var(--brand)]'
                  : 'text-[color:var(--t2)] before:bg-[color:var(--blue)]',
              )}
            >
              {item}
            </li>
          ))}
        </ul>
      ) : null}

      {paragraphs?.length ? (
        <div className={cn('space-y-3', bullets?.length ? 'ml-9 mt-3' : 'ml-9')}>
          {paragraphs.map((paragraph) => (
            <p
              key={paragraph.slice(0, 64)}
              className={cn(
                'text-[14px] leading-[1.65]',
                isAuth ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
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

export function LegalDocumentModal({
  document,
  open,
  onOpenChange,
  variant = 'default',
}: LegalDocumentModalProps) {
  const isAuth = variant === 'auth'

  return (
    <Dialog open={open && Boolean(document)} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton
        overlayClassName="bg-black/55 backdrop-blur-sm"
        className={MODAL_SHELL[variant]}
      >
        {document ? (
          <>
            <DialogHeader
              className={cn(
                'shrink-0 space-y-3 border-b px-6 py-5 text-left',
                isAuth ? 'border-[color:var(--border)] bg-[#222226]' : 'border-[color:var(--line2)] bg-[color:var(--s2)]',
              )}
            >
              <div className="space-y-2 pr-8">
                <DialogTitle
                  className={cn(
                    'text-xl font-semibold tracking-tight sm:text-[1.35rem]',
                    isAuth ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
                  )}
                >
                  {document.title}
                </DialogTitle>
                <DialogDescription
                  className={cn(
                    'text-sm leading-relaxed',
                    isAuth ? 'text-[color:var(--text-subhead)]' : 'text-[color:var(--t2)]',
                  )}
                >
                  {document.summary}
                </DialogDescription>
              </div>

              <div
                className={cn(
                  'rounded-xl border px-4 py-3.5',
                  isAuth
                    ? 'border-[color:var(--border)] bg-[#2a2a2f]'
                    : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
                )}
              >
                <p
                  className={cn(
                    'mb-2 text-[11px] font-semibold uppercase tracking-[0.14em]',
                    isAuth ? 'text-[color:var(--brand-soft)]' : 'text-[color:var(--blue)]',
                  )}
                >
                  Quick summary
                </p>
                <ul className="space-y-2">
                  {document.highlights.map((item) => (
                    <li
                      key={item}
                      className={cn(
                        'flex gap-2 text-[13px] leading-snug sm:text-[14px]',
                        isAuth ? 'text-[color:var(--text)]' : 'text-[color:var(--t1)]',
                      )}
                    >
                      <span className={isAuth ? 'text-[color:var(--brand)]' : 'text-[color:var(--blue)]'} aria-hidden>
                        ✓
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <p className={cn('text-xs', isAuth ? 'text-[color:var(--text-40)]' : 'text-[color:var(--t3)]')}>
                Last updated {document.lastUpdated}
              </p>
            </DialogHeader>

            <div
              className={cn(
                'min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-5',
                isAuth ? 'bg-[#222226] sn-legal-scroll' : 'bg-[color:var(--s2)] sn-v3-scrollbar',
              )}
            >
              <div className="space-y-4">
                {document.sections.map((section, index) => (
                  <SectionBlock
                    key={section.title}
                    index={index + 1}
                    title={section.title}
                    lead={section.lead}
                    paragraphs={section.paragraphs}
                    bullets={section.bullets}
                    variant={variant}
                  />
                ))}
              </div>
            </div>

            <DialogFooter
              className={cn(
                'mt-0 shrink-0 flex-row items-center justify-between gap-3 rounded-none border-t px-6 py-4 sm:justify-between',
                isAuth
                  ? 'border-[color:var(--border)] bg-[#1c1c1f]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s1)]',
              )}
            >
              <p
                className={cn(
                  'text-left text-xs leading-relaxed',
                  isAuth ? 'text-[color:var(--text-40)]' : 'text-[color:var(--t3)]',
                )}
              >
                Questions?{' '}
                <a
                  href={`mailto:${document.contactEmail}?subject=${encodeURIComponent(document.title)}`}
                  className={cn(
                    'font-medium underline underline-offset-2',
                    isAuth
                      ? 'text-[color:var(--brand)] hover:text-[color:var(--brand-hover)]'
                      : 'text-[color:var(--blue)] hover:opacity-90',
                  )}
                >
                  {document.contactEmail}
                </a>
              </p>
              <Button
                type="button"
                size="default"
                className={cn(
                  'shrink-0 px-5',
                  isAuth &&
                    'border-0 bg-[color:var(--brand)] text-white hover:bg-[color:var(--brand-hover)]',
                )}
                onClick={() => onOpenChange(false)}
              >
                Got it
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
