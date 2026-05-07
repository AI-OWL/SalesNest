'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Send, CalendarDays, ArrowLeft } from 'lucide-react';

function RequestDemoContent() {
  const searchParams = useSearchParams();
  const fromOnboarding = searchParams.get('source') === 'onboarding';

  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');

  const mailto = `mailto:sales@salesnest.com?subject=${encodeURIComponent(
    fromOnboarding ? 'SalesNest enterprise / org rollout' : 'SalesNest demo request'
  )}&body=${encodeURIComponent(
    `Source: ${fromOnboarding ? 'Onboarding — Organization' : 'Website'}\nCompany: ${company}\nEmail: ${email}\n\nWhat to cover:\n${notes}`
  )}`;

  return (
    <div className="px-6 pb-16 pt-24 sm:pb-24 sm:pt-28">
      {fromOnboarding ? (
        <p className="mx-auto mb-8 max-w-xl rounded-xl border border-[color:var(--ab)] bg-[color:var(--at)] px-4 py-3 text-center text-sm leading-relaxed text-[color:var(--t2)]">
          You chose <span className="font-medium text-[color:var(--t1)]">Organization</span>. Share a few details and our
          team will follow up with security, procurement, and rollout options.
        </p>
      ) : null}

      <div className="mx-auto max-w-xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-[color:var(--t1)] sm:text-4xl not-italic">
          Request a demo
        </h1>
        <p className="mx-auto mt-4 text-base not-italic text-[color:var(--t2)]">
          Walk through team rollout, admin reporting, and security with our team. We&apos;ll reply within one
          business day.
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-6 shadow-[0_10px_34px_rgba(0,0,0,0.35)] sm:p-8 not-italic">
        <div className="space-y-5">
          <div>
            <label htmlFor="company" className="mb-1.5 block text-xs font-medium text-[color:var(--t2)]">
              Company
            </label>
            <input
              id="company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme Inc."
              className="h-11 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--blue)] focus:ring-1 focus:ring-[color:var(--blue)]"
            />
          </div>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-[color:var(--t2)]">
              Work email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="h-11 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--blue)] focus:ring-1 focus:ring-[color:var(--blue)]"
            />
          </div>
          <div>
            <label htmlFor="notes" className="mb-1.5 block text-xs font-medium text-[color:var(--t2)]">
              What should we cover?
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Team size, CRM, compliance needs, ideal meeting times..."
              rows={4}
              className="w-full resize-y rounded-xl border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)] outline-none transition-colors focus:border-[color:var(--blue)] focus:ring-1 focus:ring-[color:var(--blue)]"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button className="flex-1 gap-2 rounded-xl bg-[color:var(--blue)] text-white hover:opacity-90" asChild>
            <a href={mailto}>
              <Send className="h-4 w-4" />
              Email us to schedule
            </a>
          </Button>
          <Button variant="outline" className="flex-1 gap-2 rounded-xl border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]" asChild>
            <a href="mailto:sales@salesnest.com?subject=Enterprise%20inquiry">
              <CalendarDays className="h-4 w-4" />
              Enterprise contact
            </a>
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-[color:var(--t3)] not-italic">
          Prefer to copy an address?{' '}
          <a href="mailto:sales@salesnest.com" className="font-medium text-[color:var(--blue)] hover:underline">
            sales@salesnest.com
          </a>
        </p>

        {fromOnboarding ? (
          <div className="mt-8 flex justify-center border-t border-[color:var(--line2)] pt-6">
            <Button variant="ghost" size="sm" className="gap-2 text-[color:var(--t2)] hover:text-[color:var(--t1)]" asChild>
              <Link href="/onboarding">
                <ArrowLeft className="h-4 w-4" />
                Back to setup
              </Link>
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function RequestDemoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-[color:var(--t2)]">Loading…</div>
      }
    >
      <RequestDemoContent />
    </Suspense>
  );
}
