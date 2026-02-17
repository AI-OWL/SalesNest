'use client'

import { useState } from 'react'
import { X, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LeadCreate } from '@/types'

interface AddLeadModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (lead: LeadCreate) => Promise<void>
}

interface LeadFormData {
  firstName: string
  lastName: string
  email: string
  phone: string
  industry: string
  role: string
  company: string
  linkedinUrl: string
  notes: string
}

export function AddLeadModal({ isOpen, onClose, onSuccess }: AddLeadModalProps) {
  console.log('[AddLeadModal] Rendered with isOpen:', isOpen)
  
  const [showSuccess, setShowSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [formData, setFormData] = useState<LeadFormData>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    industry: '',
    role: '',
    company: '',
    linkedinUrl: '',
    notes: '',
  })

  if (!isOpen) {
    console.log('[AddLeadModal] Not rendering because isOpen is false')
    return null
  }

  console.log('[AddLeadModal] Rendering modal!')

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    console.log('[AddLeadModal] Form submitted with data:', formData)
    setIsSubmitting(true)

    try {
      // Convert form data to LeadCreate format
      const leadData: any = {
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        source: 'manual',
      }

      // Add optional fields only if they have values
      if (formData.phone) leadData.phone = formData.phone
      if (formData.company) leadData.company = formData.company
      if (formData.role) leadData.job_title = formData.role
      if (formData.industry) leadData.industry = formData.industry
      if (formData.linkedinUrl) leadData.linkedin_url = formData.linkedinUrl
      if (formData.notes) leadData.notes = formData.notes

      console.log('[AddLeadModal] Calling onSuccess with:', leadData)
      await onSuccess(leadData as LeadCreate)
      console.log('[AddLeadModal] onSuccess completed')

      // Show success modal
      setShowSuccess(true)

      // Reset form and close after delay
      setTimeout(() => {
        console.log('[AddLeadModal] Closing modal after success')
        setShowSuccess(false)
        setIsSubmitting(false)
        setFormData({
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          industry: '',
          role: '',
          company: '',
          linkedinUrl: '',
          notes: '',
        })
        onClose()
      }, 1500)
    } catch (error) {
      console.error('[AddLeadModal] Error adding lead:', error)
      setIsSubmitting(false)
      alert(`Error: ${error instanceof Error ? error.message : 'Failed to add lead'}`)
    }
  }

  const handleGenerateWithAI = () => {
    console.log('[AddLeadModal] Generate with AI clicked')
    alert('AI generation coming soon!')
  }

  // Success Modal
  if (showSuccess) {
    console.log('[AddLeadModal] Showing success modal')
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
        <div className="bg-card rounded-lg p-8 w-full max-w-md">
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center mb-4">
              <svg
                className="w-12 h-12 text-white"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={3}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-4">
              New Lead Added!
            </h3>
            <Button
              onClick={() => {
                console.log('[AddLeadModal] Done button clicked')
                setShowSuccess(false)
                onClose()
              }}
              className="px-8 bg-rose-600 hover:bg-rose-700"
            >
              Done
            </Button>
          </div>
        </div>
      </div>
    )
  }

  // Main Form Modal
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-card rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border px-6 py-4 flex items-center justify-between z-10">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              Add New Leads
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Create a new AI persona to practice your sales conversations with.
            </p>
          </div>
          <button
            onClick={() => {
              console.log('[AddLeadModal] Close button clicked')
              onClose()
            }}
            className="text-muted-foreground hover:text-muted-foreground transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          {/* Generate with AI Button */}
          <button
            type="button"
            onClick={handleGenerateWithAI}
            className="w-full mb-6 py-3 border-2 border-dashed border-border-strong rounded-lg text-muted-foreground hover:border-rose-300 hover:text-rose-600 hover:bg-rose-50 transition-all flex items-center justify-center gap-2"
          >
            <Sparkles size={20} className="text-rose-500" />
            <span className="font-medium">Generate with AI</span>
          </button>

          <div className="text-center text-sm text-muted-foreground mb-6">
            Or enter fields manually
          </div>

          {/* Form Fields */}
          <div className="grid grid-cols-2 gap-4">
            {/* First Name */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                First Name
              </label>
              <Input
                type="text"
                name="firstName"
                value={formData.firstName}
                onChange={handleChange}
                placeholder="Enter name"
                required
              />
            </div>

            {/* Last Name */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Last Name
              </label>
              <Input
                type="text"
                name="lastName"
                value={formData.lastName}
                onChange={handleChange}
                placeholder="Enter name"
                required
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Email
              </label>
              <Input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter email"
                required
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Phone
              </label>
              <Input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
              />
            </div>

            {/* Industry */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Industry
              </label>
              <Input
                type="text"
                name="industry"
                value={formData.industry}
                onChange={handleChange}
                placeholder="Enter industry"
              />
            </div>

            {/* Role */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Role
              </label>
              <Input
                type="text"
                name="role"
                value={formData.role}
                onChange={handleChange}
                placeholder="Enter role"
              />
            </div>

            {/* Company */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                Company
              </label>
              <Input
                type="text"
                name="company"
                value={formData.company}
                onChange={handleChange}
                placeholder="Enter company"
              />
            </div>

            {/* LinkedIn URL */}
            <div>
              <label className="block text-sm font-medium text-foreground mb-2">
                LinkedIn URL
              </label>
              <Input
                type="url"
                name="linkedinUrl"
                value={formData.linkedinUrl}
                onChange={handleChange}
                placeholder="Enter url"
              />
            </div>
          </div>

          {/* Notes */}
          <div className="mt-4">
            <label className="block text-sm font-medium text-foreground mb-2">
              Notes
            </label>
            <textarea
              name="notes"
              value={formData.notes}
              onChange={handleChange}
              placeholder="Add any context about this lead's personality, objections, or negotiation style...."
              rows={4}
              className="w-full px-4 py-2 border border-border-strong rounded-lg focus:ring-2 focus:ring-rose-500 focus:border-transparent outline-none transition-all resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 mt-6">
            <Button
              type="button"
              onClick={() => {
                console.log('[AddLeadModal] Cancel button clicked')
                onClose()
              }}
              variant="outline"
              className="flex-1"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-rose-600 hover:bg-rose-700"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Adding...' : 'Add Lead'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}