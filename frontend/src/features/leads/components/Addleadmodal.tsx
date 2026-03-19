'use client'

import { useState } from 'react'
import { X, Sparkles, RefreshCw } from 'lucide-react'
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
  role: string
  company: string
  linkedinUrl: string
}

export function AddLeadModal({ isOpen, onClose, onSuccess }: AddLeadModalProps) {
  const [showSuccess, setShowSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formData, setFormData] = useState<LeadFormData>({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: '',
    company: '',
    linkedinUrl: '',
  })

  if (!isOpen) return null

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    setErrors(prev => {
      if (!prev[name]) return prev
      const { [name]: _, ...rest } = prev
      return rest
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: Record<string, string> = {}

    const firstName = formData.firstName.trim()
    if (!firstName) {
      nextErrors.firstName = 'Please enter a first name.'
    }

    // Email validation (optional)
    const email = formData.email.trim()
    if (email) {
      const atIndex = email.indexOf('@')
      const local = atIndex >= 0 ? email.slice(0, atIndex).trim() : ''
      const domain = atIndex >= 0 ? email.slice(atIndex + 1).trim().toLowerCase() : ''

      const typoMap: Record<string, string> = {
        'gmil.com': 'gmail.com',
        'gmal.com': 'gmail.com',
        'gm.com': 'gmail.com',
        'yaho.com': 'yahoo.com',
        'hotmal.com': 'hotmail.com',
        'outloo.com': 'outlook.com',
        'outlok.com': 'outlook.com',
      }

      const typoTarget = domain ? typoMap[domain] : undefined
      const domainParts = domain ? domain.split('.').filter(Boolean) : []
      const domainIsValidParts = domainParts.length >= 2

      const hasValidAtWithTextAround = atIndex > 0 && atIndex < email.length - 1 && !!local && !!domain
      const hasDotInDomain = domain.includes('.')
      const isValidEmailFormat = hasValidAtWithTextAround && hasDotInDomain && domainIsValidParts

      if (typoTarget) {
        nextErrors.email = `Did you mean ${typoTarget}?`
      } else if (!isValidEmailFormat) {
        nextErrors.email = 'Please enter a valid email address'
      }
    }

    // LinkedIn validation (optional)
    const linkedinUrl = formData.linkedinUrl.trim()
    if (linkedinUrl) {
      if (!linkedinUrl.includes('linkedin.com/in/')) {
        nextErrors.linkedinUrl =
          'Please enter a valid LinkedIn profile URL (e.g., https://linkedin.com/in/username)'
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setIsSubmitting(true)

    try {
      const leadData: any = {
        first_name: formData.firstName.trim(),
        last_name: formData.lastName,
        email: formData.email.trim() || undefined,
        source: 'manual',
      }

      if (formData.phone) leadData.phone = formData.phone
      if (formData.company) leadData.company_name = formData.company
      if (formData.role) leadData.job_title = formData.role
      if (formData.linkedinUrl) leadData.linkedin_url = formData.linkedinUrl

      await onSuccess(leadData as LeadCreate)

      setShowSuccess(true)

      setTimeout(() => {
        setShowSuccess(false)
        setIsSubmitting(false)
        setErrors({})
        setFormData({
          firstName: '',
          lastName: '',
          email: '',
          phone: '',
          role: '',
          company: '',
          linkedinUrl: '',
        })
        onClose()
      }, 1500)
    } catch (error) {
      setIsSubmitting(false)
      alert(`Error: ${error instanceof Error ? error.message : 'Failed to add lead'}`)
    }
  }

  const handleGenerateWithAI = () => {
    alert('AI generation coming soon!')
  }

  // Success Modal
  if (showSuccess) {
    return (
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-200">
        <div className="bg-card rounded-2xl p-8 w-full max-w-md shadow-2xl animate-in zoom-in-95 duration-200">
          <div className="flex flex-col items-center text-center">
            <div className="w-20 h-20 bg-success rounded-full flex items-center justify-center mb-4">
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
            <h3 className="text-xl font-bold text-foreground mb-4">
              New Lead Added!
            </h3>
            <button
              onClick={() => {
                setShowSuccess(false)
                onClose()
              }}
              className="px-8 py-2.5 rounded-full font-bold text-primary-foreground bg-primary hover:bg-primary-hover transition-colors shadow-soft"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Main Form Modal
  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-200">
      <div className="bg-card rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="sticky top-0 bg-card border-b border-border px-8 py-6 flex items-center justify-between z-10">
          <div>
            <h2 className="text-xl font-bold text-foreground">
              Add New Lead
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Enter details about who your appointment is with
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-8" noValidate>
          {/* Generate with AI Button */}
          <button
            type="button"
            onClick={handleGenerateWithAI}
            className="w-full mb-6 py-3 border-2 border-dashed border-primary rounded-lg text-muted-foreground hover:text-primary hover:bg-surface-alt transition-all flex items-center justify-center gap-2"
          >
            <Sparkles size={20} className="text-primary" />
            <span className="font-medium">Generate with AI</span>
          </button>

          <div className="text-center text-sm text-muted-foreground mb-6">
            Or enter fields manually
          </div>

          {/* Form Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* First Name */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                First Name
              </label>
              <Input
                type="text"
                name="firstName"
                value={formData.firstName}
                onChange={handleChange}
                placeholder="Enter name"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
              {errors.firstName && (
                <p className="text-xs text-destructive mt-1">{errors.firstName}</p>
              )}
            </div>

            {/* Last Name */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                Last Name
              </label>
              <Input
                type="text"
                name="lastName"
                value={formData.lastName}
                onChange={handleChange}
                placeholder="Enter name"
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
            </div>

            {/* Email */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                Email
              </label>
              <Input
                type="text"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="Enter email"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
              {errors.email && (
                <p className="text-xs text-destructive mt-1">{errors.email}</p>
              )}
            </div>

            {/* Phone */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                Phone
              </label>
              <Input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="Enter phone number"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>

            {/* Role */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                Role
              </label>
              <Input
                type="text"
                name="role"
                value={formData.role}
                onChange={handleChange}
                placeholder="Enter role"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>

            {/* Company */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                Company
              </label>
              <Input
                type="text"
                name="company"
                value={formData.company}
                onChange={handleChange}
                placeholder="Enter company"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>

            {/* LinkedIn URL */}
            <div className="md:col-span-2 space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
                LinkedIn URL
              </label>
              <Input
                type="url"
                name="linkedinUrl"
                value={formData.linkedinUrl}
                onChange={handleChange}
                placeholder="Enter url"
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
              {errors.linkedinUrl && (
                <p className="text-xs text-destructive mt-1">{errors.linkedinUrl}</p>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-full font-bold text-muted-foreground hover:bg-muted transition-colors"
              disabled={isSubmitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-8 py-2.5 rounded-full font-bold text-primary-foreground bg-primary hover:bg-primary-hover transition-colors shadow-soft flex items-center gap-2"
            >
              {isSubmitting ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Adding...</>
              ) : (
                'Add Lead'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
