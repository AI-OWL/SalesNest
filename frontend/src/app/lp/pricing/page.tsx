'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Check, Mail, ShieldCheck, Sparkles, Users } from 'lucide-react'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '@/components/ui/interfaces-field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { cn } from '@/lib/utils'

const COMPANY_SIZES = [
  '1-25 reps',
  '26-100 reps',
  '101-500 reps',
  '500+ reps',
] as const

const FREE_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'hotmail.com',
  'outlook.com',
  'icloud.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'mail.com',
  'live.com',
  'msn.com',
]

const pricingNotes = [
  {
    title: 'How does SalesNest pricing work?',
    body: 'Pricing is based on rep seats, voice roleplay volume, Company DNA sources, CRM integrations, and launch support.',
  },
  {
    title: 'Why request pricing after a demo?',
    body: 'Teams use SalesNest differently. A short walkthrough helps us scope onboarding, modules, integrations, and success support before quoting.',
  },
  {
    title: 'What do we need from you?',
    body: 'A company email, team size, and the training problem you want to solve. We use that context to recommend the right rollout path.',
  },
]

const pricingControlClass =
  'h-11 w-full rounded-md border-[#C7D4E5] bg-[#F3F6FA] px-3.5 text-base font-medium text-[#33445A] shadow-none placeholder:text-[#A8AFBA] focus-visible:border-[#4F8EF7] focus-visible:ring-[#4F8EF7]/20 dark:bg-[#F3F6FA] dark:aria-invalid:border-destructive'

const pricingLabelClass = 'text-sm font-semibold text-[#252A36]'

function isCompanyEmail(email: string) {
  const value = email.trim().toLowerCase()
  const domain = value.split('@')[1]
  return Boolean(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && domain && !FREE_EMAIL_DOMAINS.includes(domain))
}

function RequiredMark() {
  return (
    <span className="text-[#4F8EF7]" aria-hidden>
      {' '}
      *
    </span>
  )
}

export default function MarketingPricingPage() {
  const router = useRouter()
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    jobTitle: '',
    companySize: '',
    location: '',
    phone: '',
    challenges: '',
  })
  const [touchedEmail, setTouchedEmail] = useState(false)
  const validEmail = useMemo(() => isCompanyEmail(form.email), [form.email])
  const showEmailError = touchedEmail && form.email.length > 0 && !validEmail

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setTouchedEmail(true)
    if (!validEmail) return

    const params = new URLSearchParams({
      email: form.email.trim(),
      companySize: form.companySize,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
    })
    router.push(`/lp/request-demo?${params.toString()}`)
  }

  return (
    <main className="min-h-screen overflow-hidden bg-[radial-gradient(1050px_520px_at_22%_12%,rgba(79,142,247,0.20),transparent_68%),radial-gradient(900px_520px_at_85%_18%,rgba(36,57,103,0.28),transparent_72%),linear-gradient(180deg,#101012_0%,#141416_48%,#171720_100%)] px-5 pb-20 pt-28 text-[#F2F2F7] sm:px-8 lg:px-12">
      <section className="mx-auto max-w-[1180px]">
        <div className="mb-10">
          <Link
            href="/"
            className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-[-0.04em] text-[#F2F2F7]"
          >
            SalesNest
          </Link>
        </div>

        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.78fr)_minmax(560px,0.92fr)] lg:items-start">
          <div className="pt-2">
            <p className="section-eyebrow">Pricing</p>
            <h1 className="max-w-3xl font-[family-name:var(--font-display)] text-[clamp(2.7rem,5.6vw,5.9rem)] font-extrabold leading-[0.96] tracking-[-0.065em]">
              Ready to train reps before real pipeline is at risk?
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-[#B8B8C3]">
              Request pricing built around your team size, integrations, onboarding motion, and coaching needs. We do
              not publish generic packages because every rollout depends on your Company DNA and revenue workflow.
            </p>

            <div className="mt-10 divide-y divide-white/[0.09] border-y border-white/[0.09]">
              {pricingNotes.map((note) => (
                <div key={note.title} className="py-6">
                  <h2 className="text-xl font-extrabold tracking-[-0.035em] text-[#F2F2F7]">{note.title}</h2>
                  <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#8E8E9A]">{note.body}</p>
                </div>
              ))}
            </div>

            <div className="mt-9 grid gap-4 sm:grid-cols-3">
              {[
                { icon: Sparkles, title: 'Ramp faster' },
                { icon: Users, title: 'Train with clarity' },
                { icon: ShieldCheck, title: 'Close more' },
              ].map(({ icon: Icon, title }) => (
                <div key={title} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4">
                  <Icon className="size-5 text-[#6FA3FF]" aria-hidden />
                  <p className="mt-3 text-sm font-bold text-[#F2F2F7]">{title}</p>
                </div>
              ))}
            </div>
          </div>

          <aside className="rounded-2xl bg-[#F7F9FC] p-6 text-[#222631] shadow-[0_28px_90px_rgba(0,0,0,0.30)] sm:p-8 lg:p-10">
            <div className="mb-6">
              <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold leading-tight tracking-[-0.03em] text-[#222631] sm:text-3xl">
                Get Pricing
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#647084] sm:text-base">
                Share a few details so we can scope the right package for your team after the demo.
              </p>
            </div>

            <form onSubmit={submit}>
              <FieldGroup className="gap-6">
                <FieldSet className="gap-6 border-0 p-0">
                  <div className="grid gap-6 sm:grid-cols-2">
                    <Field data-invalid={false}>
                      <FieldLabel htmlFor="pricing-first-name" className={pricingLabelClass}>
                        First name
                        <RequiredMark />
                      </FieldLabel>
                      <FieldContent>
                        <Input
                          id="pricing-first-name"
                          className={pricingControlClass}
                          value={form.firstName}
                          onChange={(event) => updateField('firstName', event.target.value)}
                          required
                          autoComplete="given-name"
                          placeholder="First name"
                        />
                      </FieldContent>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="pricing-last-name" className={pricingLabelClass}>
                        Last name
                        <RequiredMark />
                      </FieldLabel>
                      <FieldContent>
                        <Input
                          id="pricing-last-name"
                          className={pricingControlClass}
                          value={form.lastName}
                          onChange={(event) => updateField('lastName', event.target.value)}
                          required
                          autoComplete="family-name"
                          placeholder="Last name"
                        />
                      </FieldContent>
                    </Field>
                  </div>

                  <div className="grid gap-6 sm:grid-cols-2">
                    <Field data-invalid={showEmailError}>
                      <FieldLabel htmlFor="pricing-email" className={pricingLabelClass}>
                        Company email
                        <RequiredMark />
                      </FieldLabel>
                      <FieldContent>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[#7B8798]"
                            aria-hidden
                          />
                          <Input
                            id="pricing-email"
                            className={cn(pricingControlClass, 'pl-12')}
                            value={form.email}
                            onChange={(event) => updateField('email', event.target.value)}
                            onBlur={() => setTouchedEmail(true)}
                            required
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            placeholder="you@company.com"
                            aria-invalid={showEmailError}
                          />
                        </div>
                        <FieldError className="text-[#E25555]">
                          {showEmailError ? 'Use a company email, not a personal inbox.' : null}
                        </FieldError>
                      </FieldContent>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="pricing-job-title" className={pricingLabelClass}>
                        Job title
                        <RequiredMark />
                      </FieldLabel>
                      <FieldContent>
                        <Input
                          id="pricing-job-title"
                          className={pricingControlClass}
                          value={form.jobTitle}
                          onChange={(event) => updateField('jobTitle', event.target.value)}
                          required
                          autoComplete="organization-title"
                          placeholder="VP Sales"
                        />
                      </FieldContent>
                    </Field>
                  </div>

                  <Field>
                    <FieldLabel htmlFor="pricing-company-size" className={pricingLabelClass}>
                      Company size
                      <RequiredMark />
                    </FieldLabel>
                    <FieldContent>
                      <Select
                        value={form.companySize || undefined}
                        onValueChange={(value) => updateField('companySize', value)}
                      >
                        <SelectTrigger
                          id="pricing-company-size"
                          className={cn(pricingControlClass, 'w-full data-[size=default]:h-11')}
                        >
                          <SelectValue placeholder="Select range" />
                        </SelectTrigger>
                        <SelectContent>
                          {COMPANY_SIZES.map((size) => (
                            <SelectItem key={size} value={size}>
                              {size}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <input
                        tabIndex={-1}
                        aria-hidden
                        className="sr-only"
                        value={form.companySize}
                        onChange={() => undefined}
                        required
                      />
                    </FieldContent>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="pricing-location" className={pricingLabelClass}>
                      Company headquarters location
                      <RequiredMark />
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id="pricing-location"
                        className={pricingControlClass}
                        value={form.location}
                        onChange={(event) => updateField('location', event.target.value)}
                        required
                        autoComplete="country-name"
                        placeholder="Country or region"
                      />
                    </FieldContent>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="pricing-phone" className={pricingLabelClass}>
                      Best phone number for scheduling
                    </FieldLabel>
                    <FieldContent>
                      <Input
                        id="pricing-phone"
                        className={pricingControlClass}
                        value={form.phone}
                        onChange={(event) => updateField('phone', event.target.value)}
                        type="tel"
                        autoComplete="tel"
                        placeholder="+1 555 000 0000"
                      />
                    </FieldContent>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="pricing-challenges" className={pricingLabelClass}>
                      What challenges are you looking to solve?
                    </FieldLabel>
                    <FieldContent>
                      <Textarea
                        id="pricing-challenges"
                        className={cn(pricingControlClass, 'min-h-[112px] resize-y py-3')}
                        value={form.challenges}
                        onChange={(event) => updateField('challenges', event.target.value)}
                        rows={4}
                        placeholder="New-hire ramp, objection handling, roleplay practice, manager reporting..."
                      />
                    </FieldContent>
                  </Field>

                  <FieldDescription className="text-sm leading-relaxed text-[#6F7B8D]">
                    Personal email domains are not accepted for pricing requests. This helps us route real company
                    rollouts to the right conversation.
                  </FieldDescription>

                  <button
                    type="submit"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#4F8EF7] px-6 text-base font-semibold text-white transition-colors hover:bg-[#3D7DE0] disabled:cursor-not-allowed disabled:opacity-55 sm:min-w-[220px]"
                    disabled={form.email.length > 0 && !validEmail}
                  >
                    Request Pricing
                    <ArrowRight className="size-5" aria-hidden />
                  </button>
                </FieldSet>
              </FieldGroup>
            </form>

            <div className="mt-8 grid gap-3 border-t border-[#D7E0EC] pt-6">
              {['No public price sheet', 'Demo-guided quote', 'Company email required'].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm font-bold text-[#506076]">
                  <Check className="size-4 text-[#4F8EF7]" aria-hidden />
                  {item}
                </div>
              ))}
            </div>
          </aside>
        </div>

        <p className="mt-10 text-sm text-[#70707B]">
          Already using SalesNest?{' '}
          <Link href="/auth/login" className="font-semibold text-[#D8D8E0] hover:text-[#4F8EF7]">
            Log in to manage billing.
          </Link>
        </p>
      </section>
    </main>
  )
}
