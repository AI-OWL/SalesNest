'use client'

import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { RefreshCw, X } from 'lucide-react'
import type { Lead } from '@/types'

interface EditLeadModalProps {
  lead: Lead
  isOpen: boolean
  onClose: () => void
  onSave: (id: string, data: any) => Promise<void>
}

export function EditLeadModal({ lead, isOpen, onClose, onSave }: EditLeadModalProps) {
  const [formData, setFormData] = useState({
    fullName: lead.full_name || '',
    companyName: lead.company_name || '',
    jobTitle: lead.job_title || '',
    email: lead.email || '',
    phone: (lead as any).phone || '',
    linkedinUrl: lead.linkedin_url || '',
  })
  const [isSaving, setIsSaving] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: Record<string, string> = {}

    // Required field validation (native HTML validation is disabled via `noValidate`)
    const fullName = formData.fullName.trim()
    if (!fullName) {
      nextErrors.fullName = 'Please enter your full name.'
    }

    const companyName = formData.companyName.trim()
    if (!companyName) {
      nextErrors.companyName = 'Please enter the company name.'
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

    setIsSaving(true)

    const nameParts = fullName.split(' ')
    const firstName = nameParts[0]
    const lastName = nameParts.slice(1).join(' ') || ''

    try {
      await onSave(lead.id, {
        first_name: firstName,
        last_name: lastName,
        company_name: companyName,
        job_title: formData.jobTitle,
        email: formData.email,
        phone: formData.phone,
        linkedin_url: formData.linkedinUrl,
      })
      onClose()
    } catch (error) {
      console.error(error)
      alert('Failed to save changes')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-card rounded-2xl w-full max-w-2xl shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="px-8 py-6 border-b border-border flex justify-between items-center">
          <h2 className="text-xl font-bold text-foreground">EDIT LEAD DETAILS</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-6 h-6" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-8" noValidate>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Full Name</label>
              <Input
                value={formData.fullName}
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, fullName: value })
                  setErrors(prev => {
                    if (!prev.fullName) return prev
                    const { fullName: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
              {errors.fullName && (
                <p className="text-xs text-destructive mt-1">{errors.fullName}</p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Company</label>
              <Input
                value={formData.companyName}
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, companyName: value })
                  setErrors(prev => {
                    if (!prev.companyName) return prev
                    const { companyName: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
              {errors.companyName && (
                <p className="text-xs text-destructive mt-1">{errors.companyName}</p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Role</label>
              <Input
                value={formData.jobTitle}
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, jobTitle: value })
                  setErrors(prev => {
                    if (!prev.jobTitle) return prev
                    const { jobTitle: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Email</label>
              <Input
                value={formData.email}
                type="text"
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, email: value })
                  setErrors(prev => {
                    if (!prev.email) return prev
                    const { email: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
              {errors.email && (
                <p className="text-xs text-destructive mt-1">{errors.email}</p>
              )}
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Phone</label>
              <Input
                value={formData.phone}
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, phone: value })
                  setErrors(prev => {
                    if (!prev.phone) return prev
                    const { phone: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">LinkedIn URL</label>
              <Input
                value={formData.linkedinUrl}
                onChange={e => {
                  const value = e.target.value
                  setFormData({ ...formData, linkedinUrl: value })
                  setErrors(prev => {
                    if (!prev.linkedinUrl) return prev
                    const { linkedinUrl: _, ...rest } = prev
                    return rest
                  })
                }}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
              {errors.linkedinUrl && (
                <p className="text-xs text-destructive mt-1">{errors.linkedinUrl}</p>
              )}
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-full font-bold text-muted-foreground hover:bg-muted transition-colors"
              disabled={isSaving}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-8 py-2.5 rounded-full font-bold text-white bg-primary hover:bg-primary-hover transition-colors shadow-lg shadow-soft flex items-center gap-2"
            >
              {isSaving ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Saving...</>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
