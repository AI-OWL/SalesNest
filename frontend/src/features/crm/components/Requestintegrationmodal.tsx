'use client'

/**
 * Request Integration Modal
 *
 * Allows users to request new CRM integrations
 */
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useState } from 'react'

interface RequestIntegrationModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: IntegrationRequest) => void
}

export interface IntegrationRequest {
  name: string
  website?: string
  useCase?: string
}

export function RequestIntegrationModal({
  isOpen,
  onClose,
  onSubmit,
}: RequestIntegrationModalProps) {
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [useCase, setUseCase] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!name.trim()) {
      return
    }

    setIsSubmitting(true)
    
    try {
      await onSubmit({
        name: name.trim(),
        website: website.trim() || undefined,
        useCase: useCase.trim() || undefined,
      })
      
      // Reset form
      setName('')
      setWebsite('')
      setUseCase('')
      onClose()
    } catch (error) {
      console.error('Failed to submit integration request:', error)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    if (!isSubmitting) {
      setName('')
      setWebsite('')
      setUseCase('')
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 relative">
        {/* Close Button */}
        <button
          onClick={handleClose}
          disabled={isSubmitting}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition disabled:opacity-50"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <h2 className="text-xl font-bold mb-2">Request an Integration</h2>
        <p className="text-sm text-gray-600 mb-6">
          Tell us which tool you'd like to connect. We review all requests and prioritize based on demand.
        </p>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Name/Platform Field */}
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1.5">
              Name, Platform, Integration
            </label>
            <Input
              id="name"
              type="text"
              placeholder="e.g., Salesforce, HubSpot, Pipedrive"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={isSubmitting}
              className="w-full"
            />
          </div>

          {/* Website Field (Optional) */}
          <div>
            <label htmlFor="website" className="block text-sm font-medium text-gray-700 mb-1.5">
              Website (optional)
            </label>
            <Input
              id="website"
              type="url"
              placeholder="https://example.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              disabled={isSubmitting}
              className="w-full"
            />
          </div>

          {/* Use Case Field (Optional) */}
          <div>
            <label htmlFor="useCase" className="block text-sm font-medium text-gray-700 mb-1.5">
              How would you use it? (optional)
            </label>
            <textarea
              id="useCase"
              placeholder="Describe your use case..."
              value={useCase}
              onChange={(e) => setUseCase(e.target.value)}
              disabled={isSubmitting}
              rows={4}
              className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="flex-1 bg-[#a07b83] hover:bg-[#a07b83] text-white disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}