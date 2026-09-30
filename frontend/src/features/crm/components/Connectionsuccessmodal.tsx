'use client'

import { CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CrmModalShell } from './CrmModalShell'

interface ConnectionSuccessModalProps {
  isOpen: boolean
  providerName: string
  onClose: () => void
}

export function ConnectionSuccessModal({
  isOpen,
  providerName,
  onClose,
}: ConnectionSuccessModalProps) {
  return (
    <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="max-w-md" zIndex="top">
      <div className="px-8 py-8 text-center">
        <div className="mx-auto mb-6 flex size-16 items-center justify-center rounded-full bg-[color:var(--bt)] ring-1 ring-[color:color-mix(in_oklab,var(--blue)_35%,var(--line2))]">
          <CheckCircle2 className="size-9 text-[color:var(--blue)]" aria-hidden />
        </div>

        <h2 className="mb-2 text-2xl font-bold tracking-tight text-[color:var(--t1)]">
          Successfully connected
        </h2>

        <p className="mb-6 text-sm text-[color:var(--t2)]">
          Your {providerName} account is now connected.
        </p>

        <div className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4 text-left">
          <p className="text-sm leading-relaxed text-[color:var(--t2)]">
            Deal and objection sync will begin shortly. Pipeline data feeds Company Information for coaching.
          </p>
        </div>

        <Button
          type="button"
          onClick={onClose}
          className="h-11 w-full rounded-xl bg-[color:var(--blue)] text-white shadow-none hover:opacity-90"
        >
          Done
        </Button>
      </div>
    </CrmModalShell>
  )
}
