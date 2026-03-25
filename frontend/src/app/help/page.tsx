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
import { LandingNav } from '@/app/components/LandingNav';
import { LandingFooter } from '@/app/components/LandingFooter';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
      'Start a practice session, read your debrief, and understand how AI scoring maps to your talk tracks.',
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

export default function HelpCenterPage() {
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

  return (
    <div className="min-h-screen bg-background flex flex-col scroll-smooth">
      <LandingNav />
      <main className="flex-1">
        <section className="pt-20 pb-16 px-6 border-b border-border">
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
              <Button size="lg" className="rounded-lg" asChild>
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
                        <Icon className="h-8 w-8 text-primary" />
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

        <section id="contact" className="scroll-mt-28 py-20 px-6 border-t border-border bg-surface/30">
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

            <motion.form
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.06 }}
              onSubmit={onSubmit}
              className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-soft space-y-4"
            >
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
                Messages go to{' '}
                <a href={`mailto:${CONTACT_INBOX}`} className="text-primary hover:underline">
                  {CONTACT_INBOX}
                </a>
                . Set <code className="text-[11px] bg-muted px-1 rounded">NEXT_PUBLIC_CONTACT_INBOX</code> in{' '}
                <code className="text-[11px] bg-muted px-1 rounded">.env.local</code> for Help, Teams, and demo
                requests.
              </p>
            </motion.form>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
