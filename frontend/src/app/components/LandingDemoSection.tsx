'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Calendar, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getContactInboxEmail } from '@/config/contact-inbox';
import { cn } from '@/lib/utils';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const CONTACT_INBOX = getContactInboxEmail();

export function LandingDemoSection() {
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const body = [
      'Request: SalesNest product demo',
      `Company: ${company || '(not provided)'}`,
      `Work email: ${email || '(not provided)'}`,
      '',
      note || '(No additional notes)',
    ].join('\n');
    const subject = encodeURIComponent(`Demo request — ${company || email || 'SalesNest'}`);
    window.location.href = `mailto:${CONTACT_INBOX}?subject=${subject}&body=${encodeURIComponent(body)}`;
  };

  return (
    <section id="demo" className="scroll-mt-28 py-28 px-6 border-t border-border">
      <div className="max-w-3xl mx-auto">
        <motion.div
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-10"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground tracking-tight">Request a demo</h2>
          <p className="text-muted-foreground mt-3 text-lg">
            Walk through team rollout, admin reporting, and security with our team. We&apos;ll reply within one
            business day.
          </p>
        </motion.div>

        <motion.form
          variants={fadeIn}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.08 }}
          onSubmit={onSubmit}
          className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-soft space-y-5"
        >
          <div>
            <label htmlFor="demo-company" className="text-sm font-medium text-foreground">
              Company
            </label>
            <Input
              id="demo-company"
              name="company"
              autoComplete="organization"
              placeholder="Acme Inc."
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              className="mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="demo-email" className="text-sm font-medium text-foreground">
              Work email
            </label>
            <Input
              id="demo-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5"
              required
            />
          </div>
          <div>
            <label htmlFor="demo-note" className="text-sm font-medium text-foreground">
              What should we cover?
            </label>
            <textarea
              id="demo-note"
              name="note"
              rows={4}
              placeholder="Team size, CRM, compliance needs, ideal meeting times…"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className={cn(
                'mt-1.5 flex w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-base transition-all',
                'placeholder:text-muted-foreground hover:border-border-strong',
                'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
                'disabled:cursor-not-allowed disabled:opacity-50'
              )}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Button type="submit" size="lg" className="rounded-lg gap-2">
              <Send className="h-4 w-4" />
              Email us to schedule
            </Button>
            <Button type="button" variant="outline" size="lg" className="rounded-lg gap-2" asChild>
              <Link href="/teams#contact">
                <Calendar className="h-4 w-4" />
                Enterprise contact form
              </Link>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground text-center">
            Prefer to copy an address?{' '}
            <a href={`mailto:${CONTACT_INBOX}`} className="text-primary hover:underline">
              {CONTACT_INBOX}
            </a>
          </p>
        </motion.form>
      </div>
    </section>
  );
}
