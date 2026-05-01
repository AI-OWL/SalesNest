'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { isPersonalEmailDomain } from '@/lib/marketing/workEmail'

const COMPANY_SIZE_OPTIONS = [
  { value: '1-100', label: '1–100 people' },
  { value: '101-250', label: '101–250 people' },
  { value: '251-500', label: '251–500 people' },
  { value: '501-1000', label: '501–1,000 people' },
  { value: '1001-5000', label: '1,001–5,000 people' },
  { value: '5001-10000', label: '5,001–10,000 people' },
  { value: '10000+', label: '10,000+ people' },
] as const

export default function MarketingPricingPage() {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [companySize, setCompanySize] = useState('')
  const [challenges, setChallenges] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  function validateEmailField(value: string) {
    if (!value.trim()) {
      setEmailError(null)
      return
    }
    if (isPersonalEmailDomain(value)) {
      setEmailError('Use a company email (personal providers like Gmail are not accepted).')
    } else {
      setEmailError(null)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (isPersonalEmailDomain(email)) {
      setEmailError('Use a company email (personal providers like Gmail are not accepted).')
      return
    }
    if (!companySize) {
      setFormError('Please select your company size.')
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/leads/pricing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          email,
          jobTitle,
          companySize,
          challenges,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setFormError(data.error ?? 'Something went wrong. Please try again.')
        return
      }
      setDone(true)
    } catch {
      setFormError('Network error. Check your connection and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="px-5 py-16 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-start lg:gap-20">
          <div className="space-y-10">
            <div className="space-y-4">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
                Pricing
              </p>
              <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Ready to train your team on a single operating system?
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                We price by organization size, deployment model, and integrations. Share a few
                details and we&apos;ll follow up with tailored options — typically within one
                business day.
              </p>
            </div>

            <div className="divide-y divide-border/80 border-t border-border/80">
              <details className="group py-5">
                <summary className="cursor-pointer list-none text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    How does SalesNest pricing work?
                    <span className="text-muted-foreground transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Plans reflect seats, voice simulation volume, and whether you need CRM sync, SSO,
                  or custom DNA content. We&apos;ll align a package to your stage — from pilot to
                  full rollout.
                </p>
              </details>
              <details className="group py-5">
                <summary className="cursor-pointer list-none text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    What happens after I request pricing?
                    <span className="text-muted-foreground transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Our team reviews your context, then proposes scope and next steps. If it&apos;s a
                  fit, we&apos;ll schedule a short walkthrough on your workflow — no obligation.
                </p>
              </details>
              <details className="group py-5">
                <summary className="cursor-pointer list-none text-sm font-medium text-foreground [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-4">
                    What support is included?
                    <span className="text-muted-foreground transition group-open:rotate-180">▼</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Every customer gets onboarding assistance, admin training, and a clear escalation
                  path. Enterprise deployments include named success coverage.
                </p>
              </details>
            </div>

            <p className="text-sm text-muted-foreground">
              Prefer email?{' '}
              <a
                href="mailto:info@salesnest.org"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                info@salesnest.org
              </a>
              {' · '}
              <Link
                href="/lp/product"
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Back to product
              </Link>
            </p>
          </div>

          <Card className="border-border/80 bg-card/80 shadow-sm backdrop-blur-sm">
            <CardHeader className="border-b border-border/60 pb-4">
              <CardTitle className="text-lg">Request pricing</CardTitle>
              <CardDescription>
                Work email required — it helps us route you to the right team.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              {done ? (
                <div className="space-y-3 py-4 text-center">
                  <p className="text-base font-medium text-foreground">Thanks — we received your request.</p>
                  <p className="text-sm text-muted-foreground">
                    We&apos;ll reply within one business day at{' '}
                    <span className="text-foreground">{email}</span>.
                  </p>
                </div>
              ) : (
                <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="pricing-first">First name</Label>
                      <Input
                        id="pricing-first"
                        name="firstName"
                        autoComplete="given-name"
                        required
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="pricing-last">Last name</Label>
                      <Input
                        id="pricing-last"
                        name="familyName"
                        autoComplete="family-name"
                        required
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pricing-email">Work email</Label>
                    <Input
                      id="pricing-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        if (emailError) validateEmailField(e.target.value)
                      }}
                      onBlur={() => validateEmailField(email)}
                      aria-invalid={!!emailError}
                    />
                    {emailError ? (
                      <p className="text-xs text-destructive" role="alert">
                        {emailError}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pricing-title">Job title</Label>
                    <Input
                      id="pricing-title"
                      name="jobTitle"
                      autoComplete="organization-title"
                      required
                      value={jobTitle}
                      onChange={(e) => setJobTitle(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pricing-size">Company size</Label>
                    <Select
                      value={companySize}
                      onValueChange={(v) => {
                        setCompanySize(v)
                        if (formError === 'Please select your company size.') setFormError(null)
                      }}
                    >
                      <SelectTrigger id="pricing-size" className="h-10 w-full min-w-0">
                        <SelectValue placeholder="Select range" />
                      </SelectTrigger>
                      <SelectContent position="popper" className="w-[var(--radix-select-trigger-width)]">
                        {COMPANY_SIZE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pricing-challenges">What challenges are you looking to solve?</Label>
                    <Textarea
                      id="pricing-challenges"
                      name="challenges"
                      rows={4}
                      placeholder="Optional — context helps us prepare."
                      value={challenges}
                      onChange={(e) => setChallenges(e.target.value)}
                      className="min-h-[100px] resize-y"
                    />
                  </div>
                  {formError ? (
                    <p className="text-sm text-destructive" role="alert">
                      {formError}
                    </p>
                  ) : null}
                  <Button
                    type="submit"
                    className="h-11 w-full rounded-xl text-[15px] font-semibold"
                    disabled={submitting || !!emailError}
                  >
                    {submitting ? 'Sending…' : 'Request pricing'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
