'use client'

/**
 * Grant Permissions Modal
 *
 * Shows OAuth permissions before redirecting to CRM authorization
 */
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { CRMProvider } from '@/types'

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
  console.log('GrantPermissionsModal render - isOpen:', isOpen, 'provider:', provider)
  
  if (!isOpen) return null

  const permissions = PROVIDER_PERMISSIONS[provider] || []

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-card rounded-xl max-w-md w-full p-8 relative">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-muted-foreground hover:text-muted-foreground transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <h2 className="text-2xl font-bold mb-2">Grant Permissions</h2>
        <p className="text-sm text-muted-foreground mb-6">
          Review the permissions required for this integration
        </p>

        {/* Permissions Section */}
        <div className="mb-6 bg-pink-50 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-6 h-6 rounded-full border-2 border-pink-300 flex items-center justify-center flex-shrink-0">
              <div className="w-2 h-2 rounded-full bg-pink-400"></div>
            </div>
            <p className="font-semibold text-base">Requested Permissions</p>
          </div>

          <ul className="space-y-2">
            {permissions.map((permission, index) => (
              <li key={index} className="text-sm text-foreground flex items-start gap-2 pl-8">
                <span className="text-muted-foreground font-bold">•</span>
                <span>{permission}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Disclaimer */}
        <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
          By authorizing, you agree to share the above data with SalesNest. You can revoke access at any time.
        </p>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            className="flex-1 h-12"
          >
            Back
          </Button>
          <Button
            onClick={onAuthorize}
            className="flex-1 h-12 bg-rose-600 hover:bg-rose-700 text-white"
          >
            Authorize
          </Button>
        </div>
      </div>
    </div>
  )
}