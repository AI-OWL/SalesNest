'use client'

import { useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, Check, Mail, ShieldCheck, Sparkles, Users } from 'lucide-react'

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

function isCompanyEmail(email: string) {
  const value = email.trim().toLowerCase()
  const domain = value.split('@')[1]
  return Boolean(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && domain && !FREE_EMAIL_DOMAINS.includes(domain))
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
          <Link href="/" className="font-[family-name:var(--font-display)] text-xl font-extrabold tracking-[-0.04em] text-[#F2F2F7]">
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

          <aside className="bg-[#F7F9FC] p-6 text-[#222631] shadow-[0_28px_90px_rgba(0,0,0,0.30)] sm:p-10 lg:p-14">
            <div className="mb-10">
              <h2 className="font-[family-name:var(--font-display)] text-[clamp(2.4rem,4.8vw,4.25rem)] font-extrabold leading-none tracking-[-0.06em] text-[#222631]">
                Get Pricing
              </h2>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-[#647084]">
                Share a few details so we can scope the right package for your team after the demo.
              </p>
            </div>

            <form onSubmit={submit} className="space-y-6">
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="First name" required>
                  <input
                    value={form.firstName}
                    onChange={(event) => updateField('firstName', event.target.value)}
                    required
                    autoComplete="given-name"
                    placeholder="First name"
                  />
                </Field>
                <Field label="Last name" required>
                  <input
                    value={form.lastName}
                    onChange={(event) => updateField('lastName', event.target.value)}
                    required
                    autoComplete="family-name"
                    placeholder="Last name"
                  />
                </Field>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="Company email" required error={showEmailError ? 'Use a company email, not a personal inbox.' : undefined}>
                  <span className="relative block">
                    <Mail className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-[#7B8798]" aria-hidden />
                    <input
                      value={form.email}
                      onChange={(event) => updateField('email', event.target.value)}
                      onBlur={() => setTouchedEmail(true)}
                      required
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      className="pl-11"
                      aria-invalid={showEmailError}
                    />
                  </span>
                </Field>
                <Field label="Job title" required>
                  <input
                    value={form.jobTitle}
                    onChange={(event) => updateField('jobTitle', event.target.value)}
                    required
                    autoComplete="organization-title"
                    placeholder="VP Sales"
                  />
                </Field>
              </div>

              <Field label="Company size" required>
                <select
                  value={form.companySize}
                  onChange={(event) => updateField('companySize', event.target.value)}
                  required
                >
                  <option value="">Select range</option>
                  {COMPANY_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Company headquarters location" required>
                <input
                  value={form.location}
                  onChange={(event) => updateField('location', event.target.value)}
                  required
                  autoComplete="country-name"
                  placeholder="Country or region"
                />
              </Field>

              <Field label="Best phone number for scheduling">
                <input
                  value={form.phone}
                  onChange={(event) => updateField('phone', event.target.value)}
                  type="tel"
                  autoComplete="tel"
                  placeholder="+1 555 000 0000"
                />
              </Field>

              <Field label="What challenges are you looking to solve?">
                <textarea
                  value={form.challenges}
                  onChange={(event) => updateField('challenges', event.target.value)}
                  rows={4}
                  placeholder="New-hire ramp, objection handling, roleplay practice, manager reporting..."
                />
              </Field>

              <p className="text-sm leading-relaxed text-[#6F7B8D]">
                Personal email domains are not accepted for pricing requests. This helps us route real company rollouts
                to the right conversation.
              </p>

              <button
                type="submit"
                className="inline-flex h-16 min-w-[260px] items-center justify-center gap-2 rounded-lg bg-[#4F8EF7] px-8 text-2xl font-extrabold tracking-[-0.035em] text-white transition-colors hover:bg-[#3D7DE0] disabled:cursor-not-allowed disabled:opacity-55"
                disabled={form.email.length > 0 && !validEmail}
              >
                Request Pricing
                <ArrowRight className="size-5" aria-hidden />
              </button>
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

function Field({
  label,
  children,
  required,
  error,
}: {
  label: string
  children: ReactNode
  required?: boolean
  error?: string
}) {
  return (
    <label className="block">
      <span className="mb-3 block text-lg font-bold tracking-[-0.02em] text-[#252A36]">
        {label}
        {required ? <span className="text-[#4F8EF7]">*</span> : null}
      </span>
      <span className="[&_input]:h-16 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-[#C7D4E5] [&_input]:bg-[#F3F6FA] [&_input]:px-5 [&_input]:text-2xl [&_input]:font-medium [&_input]:tracking-[-0.035em] [&_input]:text-[#33445A] [&_input]:outline-none [&_input]:transition-colors [&_input]:placeholder:text-[#A8AFBA] focus-within:[&_input]:border-[#4F8EF7] [&_select]:h-16 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-[#C7D4E5] [&_select]:bg-[#F3F6FA] [&_select]:px-5 [&_select]:text-2xl [&_select]:font-medium [&_select]:tracking-[-0.035em] [&_select]:text-[#33445A] [&_select]:outline-none focus-within:[&_select]:border-[#4F8EF7] [&_textarea]:min-h-[132px] [&_textarea]:w-full [&_textarea]:resize-y [&_textarea]:rounded-md [&_textarea]:border [&_textarea]:border-[#C7D4E5] [&_textarea]:bg-[#F3F6FA] [&_textarea]:px-5 [&_textarea]:py-4 [&_textarea]:text-xl [&_textarea]:font-medium [&_textarea]:tracking-[-0.025em] [&_textarea]:text-[#33445A] [&_textarea]:outline-none [&_textarea]:placeholder:text-[#A8AFBA] focus-within:[&_textarea]:border-[#4F8EF7]">
        {children}
      </span>
      {error ? <span className="mt-1.5 block text-sm text-[#FF8A8A]">{error}</span> : null}
    </label>
  )
}
