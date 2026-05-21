'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  BookOpen,
  CircleHelp,
  CreditCard,
  Plug,
  Send,
  Shield,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { getContactInboxEmail } from '@/config/contact-inbox';
import { cn } from '@/lib/utils';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const CONTACT_INBOX = getContactInboxEmail();

const topicCards = [
  {
    title: 'Training & scoring',
    description:
      'Start a practice session, read your debrief, and understand how Hatch scoring maps to your talk tracks.',
    icon: BookOpen,
  },
  {
    title: 'Billing & plans',
    description:
      'Upgrades, invoices, and seat changes. Mention your workspace email so we can look you up quickly.',
    icon: CreditCard,
  },
  {
    title: 'Integrations',
    description:
      'CRM connections, OAuth callbacks, and sync issues. Include your provider (HubSpot, Salesforce, etc.).',
    icon: Plug,
  },
  {
    title: 'Privacy & data',
    description:
      'Retention, export requests, and security reviews — we can point you to the right documentation or owner.',
    icon: Shield,
  },
];

const TOPIC_OPTIONS = [
  { value: 'general', label: 'General question' },
  { value: 'training', label: 'Training & scoring' },
  { value: 'billing', label: 'Billing & plans' },
  { value: 'integrations', label: 'Integrations' },
  { value: 'bug', label: 'Something looks broken' },
  { value: 'other', label: 'Other' },
] as const;

export type HelpCenterContentProps = {
  /** Inside Settings: same structure as other settings tabs (Privacy, etc.). */
  embedded?: boolean;
};

function ContactSupportForm({
  topic,
  setTopic,
  name,
  setName,
  email,
  setEmail,
  message,
  setMessage,
  onSubmit,
  variant,
}: {
  topic: string;
  setTopic: (v: string) => void;
  name: string;
  setName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  message: string;
  setMessage: (v: string) => void;
  onSubmit: (e: FormEvent) => void;
  variant: 'embedded' | 'marketing';
}) {
  const formClass =
    variant === 'embedded'
      ? 'space-y-4'
      : 'rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-soft space-y-4';

  return (
    <form onSubmit={onSubmit} className={formClass}>
      <div>
        <label htmlFor="help-topic" className="text-sm font-medium text-foreground">
          Topic
        </label>
        <select
          id="help-topic"
          name="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className={cn(
            'mt-1.5 flex h-11 w-full rounded-lg border-2 border-border bg-background px-4 py-2 text-base',
            'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
          )}
        >
          {TOPIC_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="help-name" className="text-sm font-medium text-foreground">
          Your name
        </label>
        <Input
          id="help-name"
          name="name"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1.5"
        />
      </div>
      <div>
        <label htmlFor="help-email" className="text-sm font-medium text-foreground">
          Email
        </label>
        <Input
          id="help-email"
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
        <label htmlFor="help-message" className="text-sm font-medium text-foreground">
          Message
        </label>
        <textarea
          id="help-message"
          name="message"
          rows={5}
          placeholder="What happened, what you tried, and any error messages…"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={cn(
            'mt-1.5 flex w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-base transition-all',
            'placeholder:text-muted-foreground hover:border-border-strong',
            'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
          )}
        />
      </div>
      <Button type="submit" size="lg" className="w-full rounded-lg gap-2 mt-2">
        <Send className="h-4 w-4" />
        Send message
      </Button>
      <p className="text-xs text-muted-foreground text-center">
        Messages are addressed to{' '}
        <a href={`mailto:${CONTACT_INBOX}`} className="text-primary hover:underline">
          {CONTACT_INBOX}
        </a>
        . We aim to reply within one business day.
      </p>
    </form>
  );
}

export function HelpCenterContent({ embedded = false }: HelpCenterContentProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<string>(TOPIC_OPTIONS[0].value);
  const [message, setMessage] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const topicLabel = TOPIC_OPTIONS.find((t) => t.value === topic)?.label ?? topic;
    const body = [
      'SalesNest — Help Center message',
      `Topic: ${topicLabel}`,
      `Name: ${name || '(not provided)'}`,
      `Email: ${email || '(not provided)'}`,
      '',
      message || '(No message)',
    ].join('\n');
    const subject = encodeURIComponent(`[Help] ${topicLabel} — ${email || name || 'SalesNest'}`);
    window.location.href = `mailto:${CONTACT_INBOX}?subject=${subject}&body=${encodeURIComponent(body)}`;
  };

  const formProps = {
    topic,
    setTopic,
    name,
    setName,
    email,
    setEmail,
    message,
    setMessage,
    onSubmit,
  };

  if (embedded) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Get help</h1>
          <p className="text-muted-foreground mt-1">
            Guides for training, billing, integrations, and troubleshooting. If you don&apos;t see what you need,
            send us a message — we typically reply within one business day.
          </p>
        </div>
        <div className="h-px bg-border" />

        <div>
          <Button
            variant="outline"
            size="default"
            className="rounded-lg border-[color:var(--bb)] bg-[color:var(--blue)] font-semibold text-white shadow-sm hover:bg-[color:var(--blue)] hover:opacity-[0.92]"
            asChild
          >
            <a href="#contact">Contact support</a>
          </Button>
        </div>

        <div>
          <h2 className="text-base font-semibold text-foreground tracking-tight">Popular topics</h2>
          <p className="text-muted-foreground mt-1">
            Quick orientation for the most common questions. Still stuck? Use the form below.
          </p>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {topicCards.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} className="h-full border-border shadow-soft">
                  <CardContent className="p-6">
                    <Icon className="h-8 w-8 text-[color:var(--blue)]" aria-hidden />
                    <h3 className="text-base font-semibold text-foreground tracking-tight mt-4">{item.title}</h3>
                    <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{item.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        <Card id="contact" className="border-border shadow-soft scroll-mt-6">
          <CardHeader>
            <CardTitle className="text-base font-semibold text-foreground tracking-tight">Contact support</CardTitle>
            <CardDescription>
              Your email app will open with a pre-filled message to our team. You can edit before sending.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ContactSupportForm {...formProps} variant="embedded" />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <main className="flex-1">
      <section className="border-b border-border pt-20 pb-16 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 text-primary text-sm font-semibold uppercase tracking-wide"
          >
            <CircleHelp className="h-4 w-4" />
            Help Center
          </motion.div>
          <motion.h1
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.5, delay: 0.06 }}
            className="mt-4 text-4xl sm:text-5xl font-bold text-foreground tracking-tight"
          >
            How can we help?
          </motion.h1>
          <motion.p
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.5, delay: 0.12 }}
            className="mt-5 text-lg text-muted-foreground"
          >
            Guides for training, billing, integrations, and troubleshooting. If you don&apos;t see what you need,
            send us a message — we typically reply within one business day.
          </motion.p>
          <motion.div
            variants={fadeIn}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.5, delay: 0.18 }}
            className="mt-8 flex flex-wrap justify-center gap-3"
          >
            <Button
              variant="outline"
              size="lg"
              className="rounded-lg border-[color:var(--bb)] bg-[color:var(--blue)] font-semibold text-white shadow-sm hover:bg-[color:var(--blue)] hover:opacity-[0.92]"
              asChild
            >
              <a href="#contact">Contact support</a>
            </Button>
            <Button size="lg" variant="outline" className="rounded-lg" asChild>
              <Link href="/#resources">Back to resources</Link>
            </Button>
          </motion.div>
        </div>
      </section>

      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-14"
          >
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Popular topics</h2>
            <p className="text-muted-foreground mt-3 text-lg max-w-2xl mx-auto">
              Quick orientation for the most common questions. Still stuck? Use the form below.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {topicCards.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  variants={fadeIn}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true }}
                  transition={{ duration: 0.5, delay: index * 0.06 }}
                >
                  <Card className="h-full border-border shadow-soft">
                    <CardContent className="p-6">
                      <Icon className="h-8 w-8 text-[color:var(--blue)]" />
                      <h3 className="text-lg font-semibold text-foreground mt-4">{item.title}</h3>
                      <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{item.description}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="contact" className="scroll-mt-28 py-20 border-t border-border bg-surface/30 px-6">
        <div className="max-w-xl mx-auto">
          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="text-center mb-10"
          >
            <h2 className="text-3xl font-bold text-foreground tracking-tight">Contact support</h2>
            <p className="text-muted-foreground mt-3">
              Your email app will open with a pre-filled message to our team. You can edit before sending.
            </p>
          </motion.div>

          <motion.div
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.06 }}
          >
            <ContactSupportForm {...formProps} variant="marketing" />
          </motion.div>
        </div>
      </section>
    </main>
  );
}
