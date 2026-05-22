'use client'

import { ShieldCheck, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { CRMProvider } from '@/types'
import { CrmModalShell } from './CrmModalShell'

interface GrantPermissionsModalProps {
  isOpen: boolean
  provider: CRMProvider
  providerName: string
  onClose: () => void
  onAuthorize: () => void
}

const PROVIDER_PERMISSIONS: Record<CRMProvider, string[]> = {
  hubspot: [
    'Read your contacts and leads',
    'Access your deal pipeline',
    'Send notifications on your behalf',
    'View your activity history',
  ],
  salesforce: [
    'Read your contacts and leads',
    'Access your opportunities',
    'View your account data',
    'Read your activity history',
  ],
  followupboss: [
    'Read your contacts',
    'Access your lead data',
    'View your activity feed',
    'Read pipeline information',
  ],
}

export function GrantPermissionsModal({
  isOpen,
  provider,
  providerName,
  onClose,
  onAuthorize,
}: GrantPermissionsModalProps) {
  const permissions = PROVIDER_PERMISSIONS[provider] || []

  return (
    <CrmModalShell isOpen={isOpen} onClose={onClose} panelClassName="relative max-w-md" zIndex="top">
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-lg p-1.5 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
        aria-label="Close"
      >
        <X className="size-5" />
      </button>

      <div className="px-8 pb-8 pt-8">
        <h2 className="mb-2 text-xl font-bold tracking-tight text-[color:var(--t1)]">Grant permissions</h2>
        <p className="mb-6 text-sm text-[color:var(--t2)]">
          Review what {providerName} will share with SalesNest before you continue.
        </p>

        <div className="mb-6 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
            <p className="text-sm font-semibold text-[color:var(--t1)]">Requested permissions</p>
          </div>

          <ul className="space-y-2">
            {permissions.map((permission) => (
              <li
                key={permission}
                className="flex items-start gap-2 text-sm text-[color:var(--t2)]"
              >
                <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--blue)]" aria-hidden />
                <span>{permission}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="mb-6 text-xs leading-relaxed text-[color:var(--t3)]">
          By authorizing, you agree to share the above data with SalesNest. You can revoke access at any time from
          integration settings.
        </p>

        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-11 flex-1 rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)]"
          >
            Back
          </Button>
          <Button
            type="button"
            onClick={onAuthorize}
            className="h-11 flex-1 rounded-xl bg-[color:var(--blue)] text-white shadow-none hover:opacity-90"
          >
            Authorize
          </Button>
        </div>
      </div>
    </CrmModalShell>
  )
}
