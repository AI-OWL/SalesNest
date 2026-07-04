'use client'

/**
 * Request Integration Modal — CRM integrations "missing tool" flow.
 */
import { X, Send, Globe, MessageSquare, Building2, Loader2 } from 'lucide-react'
import { useState, useEffect, useId } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

interface RequestIntegrationModalProps {
  isOpen: boolean
  onClose: () => void
  onSubmit: (data: IntegrationRequest) => void | Promise<void>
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
  const titleId = useId()
  const descId = useId()
  const [name, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [useCase, setUseCase] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setMounted(true)
      setSubmitError(null)
    } else {
      const t = setTimeout(() => setMounted(false), 200)
      return () => clearTimeout(t)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, isSubmitting, onClose])

  if (!isOpen && !mounted) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      await onSubmit({
        name: name.trim(),
        website: website.trim() || undefined,
        useCase: useCase.trim() || undefined,
      })

      setName('')
      setWebsite('')
      setUseCase('')
      onClose()
    } catch (error) {
      console.error('Failed to submit integration request:', error)
      setSubmitError(error instanceof Error ? error.message : 'Something went wrong. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleClose = () => {
    if (!isSubmitting) {
      setSubmitError(null)
      onClose()
    }
  }

  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation()
  }

  return (
    <div
      role="presentation"
      className={cn(
        'fixed inset-0 z-[9999] flex items-center justify-center p-4 transition-opacity duration-200',
        'bg-black/60 backdrop-blur-md',
        isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
      )}
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        className={cn(
          'w-full max-w-lg overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] shadow-2xl transition-all duration-200',
          isOpen ? 'scale-100 translate-y-0' : 'scale-95 translate-y-4'
        )}
        onClick={handleContentClick}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--line2)] px-6 pb-4 pt-6">
          <div className="min-w-0 space-y-1">
            <h2 id={titleId} className="text-lg font-semibold tracking-tight text-[color:var(--t1)]">
              Request an integration
            </h2>
            <p id={descId} className="text-sm text-[color:var(--t2)]">
              Tell us which CRM you need and we will prioritize by demand.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            className="shrink-0 rounded-lg p-2 text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)] disabled:opacity-50"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="px-6 py-5 space-y-5">
            <div
              className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-sm leading-relaxed text-[color:var(--t2)]"
            >
              Missing a tool? We read every request. Optional fields help us scope the integration faster.
            </div>

            {submitError && (
              <Alert variant="destructive" className="py-3">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="integration-crm-name" className="flex items-center gap-2 text-sm font-medium">
                  <Building2 className="w-4 h-4 text-primary shrink-0" aria-hidden />
                  Name of the CRM system to integrate
                </Label>
                <Input
                  id="integration-crm-name"
                  type="text"
                  placeholder="e.g. Salesforce, HubSpot, Pipedrive"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  disabled={isSubmitting}
                  autoComplete="organization"
                  className="h-11 rounded-xl border-[color:var(--line2)] bg-[color:var(--s3)] shadow-none focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0"
                />
                <p className="text-xs text-muted-foreground">
                  Official product name is enough; we will research the rest.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="integration-website" className="flex items-center gap-2 text-sm font-medium">
                  <Globe className="w-4 h-4 text-primary shrink-0" aria-hidden />
                  Vendor or product website{' '}
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  id="integration-website"
                  type="text"
                  inputMode="url"
                  placeholder="https://example.com"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  disabled={isSubmitting}
                  className="h-11 rounded-xl border-[color:var(--line2)] bg-[color:var(--s3)] shadow-none focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="integration-use-case" className="flex items-center gap-2 text-sm font-medium">
                  <MessageSquare className="w-4 h-4 text-primary shrink-0" aria-hidden />
                  How would you use it?{' '}
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Textarea
                  id="integration-use-case"
                  placeholder="Describe your workflow or specific needs…"
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value)}
                  disabled={isSubmitting}
                  rows={4}
                  className="rounded-xl resize-y min-h-[100px] border-[color:var(--line2)] bg-[color:var(--s3)] shadow-none focus-visible:border-[color:var(--bb)] focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] focus-visible:ring-offset-0"
                />
              </div>
            </div>
          </div>

          <div className="px-6 pb-6 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
              disabled={isSubmitting}
              className="rounded-xl border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t1)] shadow-none hover:bg-[color:var(--s3)] sm:min-w-[100px]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="gap-2 rounded-xl bg-[color:var(--blue)] text-white shadow-none hover:opacity-90 sm:min-w-[160px]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                  Sending…
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden />
                  Submit request
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
