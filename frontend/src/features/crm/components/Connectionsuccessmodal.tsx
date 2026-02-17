'use client'

/**
 * Connection Success Modal
 *
 * Shows success message after CRM is connected
 */
import { CheckCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'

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
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-card rounded-xl max-w-md w-full p-8 text-center animate-in fade-in zoom-in duration-200">
        {/* Success Icon */}
        <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle className="w-12 h-12 text-white" />
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold mb-2">Successfully Connected!</h2>

        {/* Message */}
        <p className="text-muted-foreground mb-6">
          Your {providerName} account is now connected.
        </p>

        {/* Info Box */}
        <div className="bg-pink-50 border border-pink-200 rounded-lg p-4 mb-6 text-left">
          <p className="text-sm text-foreground">
            Data sync will begin shortly. You can configure your integration settings at any time.
          </p>
        </div>

        {/* Done Button */}
        <Button
          onClick={onClose}
          className="w-full bg-rose-600 hover:bg-rose-700"
        >
          Done
        </Button>
      </div>
    </div>
  )
}