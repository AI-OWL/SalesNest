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

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSaving(true)

    const nameParts = formData.fullName.trim().split(' ')
    const firstName = nameParts[0]
    const lastName = nameParts.slice(1).join(' ') || ''

    try {
      await onSave(lead.id, {
        first_name: firstName,
        last_name: lastName,
        company_name: formData.companyName,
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
        <form onSubmit={handleSubmit} className="p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Full Name</label>
              <Input
                value={formData.fullName}
                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Company</label>
              <Input
                value={formData.companyName}
                onChange={e => setFormData({ ...formData, companyName: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
                required
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Role</label>
              <Input
                value={formData.jobTitle}
                onChange={e => setFormData({ ...formData, jobTitle: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Email</label>
              <Input
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">Phone</label>
              <Input
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-bold text-muted-foreground uppercase tracking-wide">LinkedIn URL</label>
              <Input
                value={formData.linkedinUrl}
                onChange={e => setFormData({ ...formData, linkedinUrl: e.target.value })}
                className="h-11 border-border focus:border-primary focus:ring-primary"
              />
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
