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
    <div className="px-6 py-16 sm:py-24">
      {fromOnboarding ? (
        <p className="mx-auto mb-8 max-w-xl rounded-xl border border-violet-500/20 bg-violet-500/5 px-4 py-3 text-center text-sm leading-relaxed text-muted-foreground">
          You chose <span className="font-medium text-foreground">Organization</span>. Share a few details and our
          team will follow up with security, procurement, and rollout options.
        </p>
      ) : null}

      <div className="mx-auto max-w-xl text-center">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl not-italic">
          Request a demo
        </h1>
        <p className="mx-auto mt-4 text-base not-italic text-muted-foreground">
          Walk through team rollout, admin reporting, and security with our team. We&apos;ll reply within one
          business day.
        </p>
      </div>

      <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8 not-italic">
        <div className="space-y-5">
          <div>
            <label htmlFor="company" className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Company
            </label>
            <input
              id="company"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="Acme Inc."
              className="h-11 w-full rounded-xl border border-border bg-muted/40 px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="email" className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Work email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="h-11 w-full rounded-xl border border-border bg-muted/40 px-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="notes" className="mb-1.5 block text-xs font-medium text-muted-foreground">
              What should we cover?
            </label>
            <textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Team size, CRM, compliance needs, ideal meeting times..."
              rows={4}
              className="w-full resize-y rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button className="flex-1 gap-2 rounded-xl" asChild>
            <a href={mailto}>
              <Send className="h-4 w-4" />
              Email us to schedule
            </a>
          </Button>
          <Button variant="outline" className="flex-1 gap-2 rounded-xl border-border bg-transparent" asChild>
            <a href="mailto:sales@salesnest.com?subject=Enterprise%20inquiry">
              <CalendarDays className="h-4 w-4" />
              Enterprise contact
            </a>
          </Button>
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground not-italic">
          Prefer to copy an address?{' '}
          <a href="mailto:sales@salesnest.com" className="font-medium text-primary hover:underline">
            sales@salesnest.com
          </a>
        </p>

        {fromOnboarding ? (
          <div className="mt-8 flex justify-center border-t border-border/80 pt-6">
            <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground" asChild>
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
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">Loading…</div>
      }
    >
      <RequestDemoContent />
    </Suspense>
  );
}
