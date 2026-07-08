'use client'

import * as React from 'react'
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '@/content/legal'
import type { LegalDocument } from '@/content/legal/types'
import { LegalDocumentModal } from '@/components/legal/LegalDocumentModal'
import { cn } from '@/lib/utils'

type LegalDocId = LegalDocument['id']

type AuthLegalLinksProps = {
  className?: string
  linkClassName?: string
}

const linkStyles =
  'font-medium text-[color:var(--brand)] underline underline-offset-2 hover:text-[color:var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_oklab,var(--brand)_35%,transparent)] focus-visible:ring-offset-0'

export function AuthLegalLinks({ className, linkClassName }: AuthLegalLinksProps) {
  const [openDoc, setOpenDoc] = React.useState<LegalDocId | null>(null)

  const document = openDoc === 'terms' ? TERMS_OF_SERVICE : openDoc === 'privacy' ? PRIVACY_POLICY : null

  return (
    <>
      <p className={cn('text-center text-[10px] leading-snug text-[color:var(--text-40)]', className)}>
        By continuing you agree to our{' '}
        <button type="button" className={cn(linkStyles, linkClassName)} onClick={() => setOpenDoc('terms')}>
          Terms
        </button>{' '}
        and{' '}
        <button type="button" className={cn(linkStyles, linkClassName)} onClick={() => setOpenDoc('privacy')}>
          Privacy Policy
        </button>
        .
      </p>

      <LegalDocumentModal
        document={document}
        open={openDoc !== null}
        onOpenChange={(next) => {
          if (!next) setOpenDoc(null)
        }}
        variant="auth"
      />
    </>
  )
}

type LegalLinkTriggerProps = {
  doc: LegalDocId
  children: React.ReactNode
  className?: string
  variant?: 'default' | 'auth'
}

/** Single legal link + shared modal (footer, marketing, etc.). */
export function LegalLinkTrigger({ doc, children, className, variant = 'default' }: LegalLinkTriggerProps) {
  const [open, setOpen] = React.useState(false)
  const document = doc === 'terms' ? TERMS_OF_SERVICE : PRIVACY_POLICY

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <LegalDocumentModal document={document} open={open} onOpenChange={setOpen} variant={variant} />
    </>
  )
}
