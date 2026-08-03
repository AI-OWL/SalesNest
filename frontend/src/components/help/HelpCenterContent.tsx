'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  BookOpen,
  CheckCircle2,
  CircleHelp,
  CreditCard,
  ExternalLink,
  Mail,
  Map,
  Plug,
  RotateCcw,
  Send,
  Shield,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { restartAppTourForCurrentUser } from '@/features/app-tour';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { defaultAppHomeForRole } from '@/lib/defaultAppHome';
import { useRouter } from 'next/navigation';
import { getContactInboxEmail } from '@/config/contact-inbox';
import { cn } from '@/lib/utils';

const CONTACT_INBOX = getContactInboxEmail();

const topicCards = [
  {
    title: 'Training & scoring',
    description:
      'Start a practice session, read your debrief, and understand how Hatch scoring maps to your talk tracks.',
    icon: BookOpen,
    accent: 'text-sky-400',
    shell: 'bg-sky-500/10 ring-sky-500/20',
  },
  {
    title: 'Billing & plans',
    description:
      'Upgrades, invoices, and seat changes. Mention your workspace email so we can look you up quickly.',
    icon: CreditCard,
    accent: 'text-violet-400',
    shell: 'bg-violet-500/10 ring-violet-500/20',
  },
  {
    title: 'Integrations',
    description:
      'CRM connections, OAuth callbacks, and sync issues. Include your provider (HubSpot, Salesforce, etc.).',
    icon: Plug,
    accent: 'text-orange-400',
    shell: 'bg-orange-500/10 ring-orange-400/20',
  },
  {
    title: 'Privacy & data',
    description:
      'Retention, export requests, and security reviews , we can point you to the right documentation or owner.',
    icon: Shield,
    accent: 'text-yellow-400',
    shell: 'bg-yellow-500/10 ring-yellow-400/20',
  },
] as const;

const TOPIC_OPTIONS = [
  { value: 'general', label: 'General question' },
  { value: 'training', label: 'Training & scoring' },
  { value: 'billing', label: 'Billing & plans' },
  { value: 'integrations', label: 'Integrations' },
  { value: 'bug', label: 'Something looks broken' },
  { value: 'other', label: 'Other' },
] as const;

const cardShell =
  'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] text-[color:var(--t1)] antialiased transition-[border-color] duration-150 ease-out [font-family:var(--font-inter),system-ui,sans-serif] hover:border-[color:var(--line2)]';

export type HelpCenterContentProps = {
  embedded?: boolean;
};

const inputClass = cn(
  'mt-1.5 flex h-9 w-full rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s3)]',
  'px-3 py-2 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
  'transition-[border-color] duration-150 outline-none',
  'focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--blue)]/15',
  'hover:border-[color:var(--line2)]',
);

const labelClass = 'text-[11px] font-medium uppercase tracking-[0.05em] text-[color:var(--t3)]';

function SubmittedBanner({
  mailtoHref,
  gmailHref,
  outlookHref,
  onReset,
}: {
  mailtoHref: string;
  gmailHref: string;
  outlookHref: string;
  onReset: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-4"
    >
      {/* Success header */}
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
        </span>
        <div>
          <p className="text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
            Your message is ready to send
          </p>
          <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
            Choose how you want to open the pre-filled draft below. The message will go to{' '}
            <a href={`mailto:${CONTACT_INBOX}`} className="text-[color:var(--blue)] hover:underline">
              {CONTACT_INBOX}
            </a>
            .
          </p>
        </div>
      </div>

      {/* Provider options */}
      <div className="rounded-[10px] border border-[color:var(--line)] bg-[color:var(--s3)] divide-y divide-[color:var(--line)] overflow-hidden">
        <a
          href={gmailHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-[color:var(--s2)]"
        >
          {/* Gmail colour icon */}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-white shadow-sm ring-1 ring-black/5">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
              <path fill="#EA4335" d="M3 8l9 6 9-6V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2z"/>
              <path fill="#FBBC05" d="M3 8v10a2 2 0 0 0 2 2h2V10L3 8z"/>
              <path fill="#34A853" d="M19 10v10h2a2 2 0 0 0 2-2V8l-4 2z"/>
              <path fill="#4285F4" d="M7 20h10V10L12 14 7 10v10z"/>
            </svg>
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Open in Gmail</p>
            <p className="text-[11px] text-[color:var(--t3)]">Opens a compose window at mail.google.com</p>
          </div>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
        </a>

        <a
          href={outlookHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-[color:var(--s2)]"
        >
          {/* Outlook colour icon */}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-[#0078D4] shadow-sm">
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden fill="white">
              <path d="M13 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0zm-5 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
              <path d="M13 5h8v14h-8V5zm2 2v10h4V7h-4z"/>
            </svg>
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Open in Outlook</p>
            <p className="text-[11px] text-[color:var(--t3)]">Opens a compose window at outlook.live.com</p>
          </div>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
        </a>

        <a
          href={mailtoHref}
          className="flex items-center gap-3 px-4 py-3 transition-[background-color] duration-150 hover:bg-[color:var(--s2)]"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[color:var(--line)] bg-[color:var(--s2)]">
            <Mail className="h-3.5 w-3.5 text-[color:var(--t2)]" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-[13px] font-semibold text-[color:var(--t1)]">Use default email app</p>
            <p className="text-[11px] text-[color:var(--t3)]">Opens Apple Mail, Thunderbird, or your system default</p>
          </div>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[color:var(--t3)]" />
        </a>
      </div>

      {/* Reset */}
      <button
        type="button"
        onClick={onReset}
        className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t2)]"
      >
        <RotateCcw className="h-3 w-3" />
        Send another message
      </button>
    </motion.div>
  );
}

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
  return (
    <form
      onSubmit={onSubmit}
      className={cn(
        'space-y-4',
        variant === 'marketing' &&
          'rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] p-6 shadow-sm',
      )}
    >
      <div>
        <label htmlFor="help-topic" className={labelClass}>
          Topic
        </label>
        <select
          id="help-topic"
          name="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className={inputClass}
        >
          {TOPIC_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="help-name" className={labelClass}>
            Your name
          </label>
          <input
            id="help-name"
            name="name"
            autoComplete="name"
            placeholder="Jane Smith"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="help-email" className={labelClass}>
            Email
          </label>
          <input
            id="help-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
          />
        </div>
      </div>

      <div>
        <label htmlFor="help-message" className={labelClass}>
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
            'mt-1.5 flex w-full rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s3)]',
            'px-3 py-2.5 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)]',
            'transition-[border-color] duration-150 outline-none resize-none',
            'focus:border-[color:var(--blue)] focus:ring-2 focus:ring-[color:var(--blue)]/15',
            'hover:border-[color:var(--line2)]',
          )}
        />
      </div>

      {/* Intent hint + submit */}
      <div className="rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s3)] px-3 py-2.5 flex items-center justify-between gap-4">
        <p className="text-[11px] leading-snug text-[color:var(--t3)]">
          <Mail className="inline h-3 w-3 mr-1 -mt-px text-[color:var(--t2)]" />
          Clicking <strong className="text-[color:var(--t2)]">Next</strong> will prepare your message , you&apos;ll then choose Gmail, Outlook, or your email app to send it.
        </p>
        <Button
          type="submit"
          size="sm"
          className="shrink-0 rounded-[8px] gap-1.5 bg-[color:var(--blue)] hover:bg-[color:var(--blue)] hover:opacity-90 text-white font-semibold text-[12px] px-4"
        >
          <Send className="h-3.5 w-3.5" />
          Next
        </Button>
      </div>
    </form>
  );
}

export function HelpCenterContent({ embedded = false }: HelpCenterContentProps) {
  const router = useRouter();
  const role = useAuthRole();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState<string>(TOPIC_OPTIONS[0].value);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [mailtoHref, setMailtoHref] = useState('');
  const [gmailHref, setGmailHref] = useState('');
  const [outlookHref, setOutlookHref] = useState('');

  const buildLinks = () => {
    const topicLabel = TOPIC_OPTIONS.find((t) => t.value === topic)?.label ?? topic;
    const bodyLines = [
      'Hatch , Help Center message',
      `Topic: ${topicLabel}`,
      `Name: ${name || '(not provided)'}`,
      `Email: ${email || '(not provided)'}`,
      '',
      message || '(No message)',
    ].join('\n');
    const subjectRaw = `[Help] ${topicLabel} , ${email || name || 'Hatch'}`;
    const subjectEncoded = encodeURIComponent(subjectRaw);
    const bodyEncoded = encodeURIComponent(bodyLines);
    const toEncoded = encodeURIComponent(CONTACT_INBOX);

    const mailto = `mailto:${CONTACT_INBOX}?subject=${subjectEncoded}&body=${bodyEncoded}`;
    const gmail = `https://mail.google.com/mail/?view=cm&fs=1&to=${toEncoded}&su=${subjectEncoded}&body=${bodyEncoded}`;
    const outlook = `https://outlook.live.com/mail/0/deeplink/compose?to=${toEncoded}&subject=${subjectEncoded}&body=${bodyEncoded}`;

    return { mailto, gmail, outlook };
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const { mailto, gmail, outlook } = buildLinks();
    setMailtoHref(mailto);
    setGmailHref(gmail);
    setOutlookHref(outlook);
    setSubmitted(true);
  };

  const onReset = () => {
    setSubmitted(false);
    setMailtoHref('');
    setGmailHref('');
    setOutlookHref('');
    setName('');
    setEmail('');
    setMessage('');
    setTopic(TOPIC_OPTIONS[0].value);
  };

  const formProps = { topic, setTopic, name, setName, email, setEmail, message, setMessage, onSubmit };

  const handleRestartTour = () => {
    const started = restartAppTourForCurrentUser();
    if (!started) return;
    const home = role ? defaultAppHomeForRole(role) : '/home';
    router.push(home);
  };

  if (embedded) {
    return (
      <div className="space-y-6 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
        {/* Page header */}
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
            Help Center
          </p>
          <h1 className="mt-1 text-[22px] font-bold leading-[1.1] tracking-[-0.03em] text-[color:var(--t1)]">
            Get help
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">
            Guides for training, billing, integrations, and troubleshooting. Can&apos;t find what you
            need? Send us a message , we typically reply within one business day.
          </p>
        </div>

        <div className="h-px bg-[color:var(--line)]" />

        {/* Product tour */}
        <div className={cn(cardShell, 'p-4')}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[color:var(--blue)]/10 ring-1 ring-inset ring-[color:var(--blue)]/20">
                <Map className="h-4 w-4 text-[color:var(--blue)]" aria-hidden />
              </span>
              <div>
                <p className="text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                  Product tour
                </p>
                <p className="mt-0.5 max-w-md text-[12px] leading-relaxed text-[color:var(--t2)]">
                  Walk through navigation, courses, analytics, and settings step by step. Pick up where
                  you left off or replay anytime.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="shrink-0 gap-1.5 rounded-[8px] border-[color:var(--line)] bg-[color:var(--s3)] text-[12px] font-semibold"
              onClick={handleRestartTour}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart tour
            </Button>
          </div>
        </div>

        {/* Quick jump */}
        <div className="flex items-center gap-2">
          <a
            href="#contact"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition-[background-color,border-color] duration-150 hover:bg-[color:var(--s3)] hover:border-[color:var(--line2)]"
          >
            <Send className="h-3.5 w-3.5 text-[color:var(--blue)]" />
            Contact support
          </a>
        </div>

        {/* Popular topics */}
        <div>
          <div className="mb-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Popular topics
            </p>
            <h2 className="mt-0.5 text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Quick answers for common questions
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {topicCards.map((item, i) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: i * 0.06 }}
                  className={cardShell}
                >
                  <div className="p-4">
                    <span
                      className={cn(
                        'inline-flex h-8 w-8 items-center justify-center rounded-[8px] ring-1 ring-inset',
                        item.shell,
                      )}
                    >
                      <Icon className={cn('h-4 w-4', item.accent)} aria-hidden />
                    </span>
                    <p className="mt-3 text-[13px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Contact form */}
        <div
          id="contact"
          className={cn(cardShell, 'scroll-mt-6 overflow-hidden')}
        >
          <div className="border-b border-[color:var(--line)] px-5 pb-3 pt-4">
            <p className="text-[10px] font-medium uppercase tracking-[0.04em] text-[color:var(--t3)]">
              Support
            </p>
            <h2 className="mt-0.5 text-[14px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
              Contact support
            </h2>
            {!submitted && (
              <p className="mt-0.5 text-[12px] text-[color:var(--t2)]">
                Fill in the form and we&apos;ll pre-fill a draft in your email app , you review and hit send.
              </p>
            )}
          </div>
          <div className="p-5">
            <AnimatePresence mode="wait">
              {submitted ? (
                <SubmittedBanner key="success" mailtoHref={mailtoHref} gmailHref={gmailHref} outlookHref={outlookHref} onReset={onReset} />
              ) : (
                <motion.div key="form" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                  <ContactSupportForm {...formProps} variant="embedded" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    );
  }

  /* ── Marketing / standalone page ─────────────────────────────────── */
  return (
    <main className="flex-1 antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      <section className="border-b border-[color:var(--line)] pt-20 pb-16 px-6 bg-[color:var(--bg)]">
        <div className="max-w-3xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]"
          >
            <CircleHelp className="h-4 w-4" />
            Help Center
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06 }}
            className="mt-4 text-[40px] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)] sm:text-5xl"
          >
            How can we help?
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12 }}
            className="mt-4 text-[15px] leading-relaxed text-[color:var(--t2)]"
          >
            Guides for training, billing, integrations, and troubleshooting. If you don&apos;t see
            what you need, send us a message , we typically reply within one business day.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.18 }}
            className="mt-8 flex flex-wrap justify-center gap-3"
          >
            <a
              href="#contact"
              className="inline-flex items-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-opacity duration-150 hover:opacity-90"
            >
              <Send className="h-3.5 w-3.5" />
              Contact support
            </a>
            <Link
              href="/#resources"
              className="inline-flex items-center gap-2 rounded-[8px] border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-semibold text-[color:var(--t1)] transition-[background-color,border-color] duration-150 hover:bg-[color:var(--s3)] hover:border-[color:var(--line2)]"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[color:var(--t3)]" />
              Back to resources
            </Link>
          </motion.div>
        </div>
      </section>

      <section className="py-20 px-6 bg-[color:var(--bg)]">
        <div className="max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4 }}
            className="mb-10"
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t3)]">
              Popular topics
            </p>
            <h2 className="mt-1 text-[22px] font-bold tracking-[-0.03em] text-[color:var(--t1)]">
              Quick answers for common questions
            </h2>
            <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
              Still stuck? Use the contact form below.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {topicCards.map((item, index) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: index * 0.06 }}
                  className={cn(cardShell, 'p-5')}
                >
                  <span
                    className={cn(
                      'inline-flex h-9 w-9 items-center justify-center rounded-[8px] ring-1 ring-inset',
                      item.shell,
                    )}
                  >
                    <Icon className={cn('h-4.5 w-4.5', item.accent)} />
                  </span>
                  <h3 className="mt-3.5 text-[14px] font-semibold tracking-[-0.01em] text-[color:var(--t1)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
                    {item.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="contact" className="scroll-mt-20 py-20 border-t border-[color:var(--line)] bg-[color:var(--s2)] px-6">
        <div className="max-w-xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4 }}
            className="mb-8"
          >
            <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--t3)]">
              Support
            </p>
            <h2 className="mt-1 text-[22px] font-bold tracking-[-0.03em] text-[color:var(--t1)]">
              Contact support
            </h2>
            {!submitted && (
              <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
                Fill in the form and we&apos;ll pre-fill a draft in your email app , you review and hit send.
              </p>
            )}
          </motion.div>

          <AnimatePresence mode="wait">
            {submitted ? (
              <SubmittedBanner key="success" mailtoHref={mailtoHref} gmailHref={gmailHref} outlookHref={outlookHref} onReset={onReset} />
            ) : (
              <motion.div
                key="form"
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: 0.06 }}
                exit={{ opacity: 0 }}
              >
                <ContactSupportForm {...formProps} variant="marketing" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </main>
  );
}
