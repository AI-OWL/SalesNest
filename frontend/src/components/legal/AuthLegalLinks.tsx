'use client'

import * as React from 'react'
import Link from 'next/link'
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
  return (
    <p className={cn('text-center text-sn-xs leading-snug text-[color:var(--text-40)]', className)}>
      By continuing you agree to our{' '}
      <Link href="/terms" className={cn(linkStyles, linkClassName)}>
        Terms
      </Link>{' '}
      and{' '}
      <Link href="/privacy" className={cn(linkStyles, linkClassName)}>
        Privacy Policy
      </Link>
      .
    </p>
  )
}

type LegalLinkTriggerProps = {
  doc: LegalDocId
  children: React.ReactNode
  className?: string
  variant?: 'default' | 'auth'
}

/** Single legal link + shared modal (cookie banner, etc.). Marketing footer uses /privacy and /terms directly. */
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
