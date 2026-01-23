'use client'

/**
 * Request Integration Modal
 *
 * Matches the visual style of the AddCRMModal.
 */
import { X, Send, Globe, MessageSquare, LayoutGrid } from 'lucide-react'
import { useState, useEffect } from 'react'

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
  const [mounted, setMounted] = useState(false)

  // Handle mounting for animation
  useEffect(() => {
    if (isOpen) setMounted(true)
    else setTimeout(() => setMounted(false), 200)
  }, [isOpen])

  if (!isOpen && !mounted) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!name.trim()) return

    setIsSubmitting(true)
    
    try {
      await onSubmit({
        name: name.trim(),
        website: website.trim() || undefined,
        useCase: useCase.trim() || undefined,
      })
      
      // Reset and close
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
      onClose()
    }
  }

  // Prevent closing when clicking inside the modal
  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation()
  }

  return (
    <div 
      className={`fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999] flex items-center justify-center p-4 transition-opacity duration-200 ${
        isOpen ? 'opacity-100' : 'opacity-0'
      }`}
      onClick={handleClose}
    >
      <div 
        className={`bg-white rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden transition-all duration-200 transform ${
          isOpen ? 'scale-100 translate-y-0' : 'scale-95 translate-y-4'
        }`}
        onClick={handleContentClick}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <h2 className="text-xl font-bold text-gray-900 tracking-tight">REQUEST INTEGRATION</h2>
          <button 
            onClick={handleClose}
            disabled={isSubmitting}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit}>
          <div className="p-6 space-y-6">
            
            {/* Info Banner */}
            <div className="bg-purple-50 border border-purple-200 border-dashed rounded-xl p-4">
              <p className="text-xs text-purple-900 leading-relaxed font-medium">
                Missing a tool? Tell us what to connect next. We review all requests and prioritize based on demand.
              </p>
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              {/* Name Field */}
              <div className="space-y-2">
                <label htmlFor="name" className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-purple-600" />
                  Name, Platform, Integration
                </label>
                <input
                  id="name"
                  type="text"
                  placeholder="e.g., Salesforce, HubSpot, Pipedrive"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={isSubmitting}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400 disabled:bg-gray-50"
                />
              </div>

              {/* Website Field */}
              <div className="space-y-2">
                <label htmlFor="website" className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-purple-600" />
                  Website <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  id="website"
                  type="url"
                  placeholder="https://example.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400 disabled:bg-gray-50"
                />
              </div>

              {/* Use Case Field */}
              <div className="space-y-2">
                <label htmlFor="useCase" className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-purple-600" />
                  How would you use it? <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <textarea
                  id="useCase"
                  placeholder="Describe your workflow or specific needs..."
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value)}
                  disabled={isSubmitting}
                  rows={3}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-500/10 outline-none transition-all text-sm placeholder:text-gray-400 resize-none disabled:bg-gray-50"
                />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-6 pt-0 flex gap-3">
            <button
              type="button"
              onClick={handleClose}
              disabled={isSubmitting}
              className="flex-1 px-4 py-3 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="flex-1 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold shadow-lg shadow-purple-600/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                'Sending...'
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Submit Request
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}