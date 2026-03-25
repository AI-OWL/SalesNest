'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  BarChart3,
  Building2,
  Lock,
  Send,
  ShieldCheck,
  Users,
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

const reportingPoints = [
  {
    title: 'Team readiness',
    description:
      'See which reps are practicing, streaks, and skill progression so managers can coach with data, not guesswork.',
    icon: Users,
  },
  {
    title: 'Skill & scenario analytics',
    description:
      'Break down performance by module, difficulty, and talk track — ideal for QBRs and enablement planning.',
    icon: BarChart3,
  },
  {
    title: 'Governance you can stand behind',
    description:
      'Enterprise-friendly controls and export-friendly summaries for RevOps and security reviews.',
    icon: ShieldCheck,
  },
];

export default function TeamsPage() {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [email, setEmail] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [message, setMessage] = useState('');

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const body = [
      'B2B / Teams inquiry — SalesNest',
      `Name: ${name || '(not provided)'}`,
      `Company: ${company || '(not provided)'}`,
      `Work email: ${email || '(not provided)'}`,
      `Team size: ${teamSize || '(not provided)'}`,
      '',
      message || '(No message)',
    ].join('\n');
    const subject = encodeURIComponent(`Teams inquiry — ${company || email || 'SalesNest'}`);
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
              <Building2 className="h-4 w-4" />
              For B2B revenue teams
            </motion.div>
            <motion.h1
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              transition={{ duration: 0.5, delay: 0.06 }}
              className="mt-4 text-4xl sm:text-5xl font-bold text-foreground tracking-tight"
            >
              Roll out practice that scales — with reporting your leadership trusts
            </motion.h1>
            <motion.p
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              transition={{ duration: 0.5, delay: 0.12 }}
              className="mt-5 text-lg text-muted-foreground"
            >
              SalesNest helps enablement and sales leaders deploy AI roleplay, measure adoption, and prove impact.
              Tell us about your team and we&apos;ll follow up with next steps.
            </motion.p>
            <motion.div
              variants={fadeIn}
              initial="hidden"
              animate="visible"
              transition={{ duration: 0.5, delay: 0.18 }}
              className="mt-8 flex flex-wrap justify-center gap-3"
            >
              <Button size="lg" className="rounded-lg" asChild>
                <a href="#contact">Contact us</a>
              </Button>
              <Button size="lg" variant="outline" className="rounded-lg" asChild>
                <Link href="/#demo">Request a demo</Link>
              </Button>
            </motion.div>
          </div>
        </section>

        <section id="reporting" className="py-20 px-6">
          <div className="max-w-5xl mx-auto">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-center mb-14"
            >
              <div className="flex items-center justify-center gap-2 text-muted-foreground text-sm font-medium">
                <Lock className="h-4 w-4" />
                Built for managers, enablement, and ops
              </div>
              <h2 className="text-3xl sm:text-4xl font-bold text-foreground mt-3 tracking-tight">
                Reporting your stakeholders actually use
              </h2>
              <p className="text-muted-foreground mt-3 text-lg max-w-2xl mx-auto">
                Give VPs and enablement a clear picture of practice volume, skill gaps, and momentum across the org.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {reportingPoints.map((item, index) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.title}
                    variants={fadeIn}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    transition={{ duration: 0.5, delay: index * 0.08 }}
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

        <section id="contact" className="py-20 px-6 border-t border-border bg-surface/30">
          <div className="max-w-xl mx-auto">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-center mb-10"
            >
              <h2 className="text-3xl font-bold text-foreground tracking-tight">Contact sales</h2>
              <p className="text-muted-foreground mt-3">
                Share a few details — we&apos;ll reach out to discuss pilots, security questionnaires, and team
                pricing.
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
                <label htmlFor="teams-name" className="text-sm font-medium text-foreground">
                  Your name
                </label>
                <Input
                  id="teams-name"
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5"
                />
              </div>
              <div>
                <label htmlFor="teams-company" className="text-sm font-medium text-foreground">
                  Company
                </label>
                <Input
                  id="teams-company"
                  name="company"
                  autoComplete="organization"
                  placeholder="Acme Inc."
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  className="mt-1.5"
                  required
                />
              </div>
              <div>
                <label htmlFor="teams-email" className="text-sm font-medium text-foreground">
                  Work email
                </label>
                <Input
                  id="teams-email"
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
                <label htmlFor="teams-size" className="text-sm font-medium text-foreground">
                  Approx. team size
                </label>
                <Input
                  id="teams-size"
                  name="teamSize"
                  placeholder="e.g. 25 AEs"
                  value={teamSize}
                  onChange={(e) => setTeamSize(e.target.value)}
                  className="mt-1.5"
                />
              </div>
              <div>
                <label htmlFor="teams-message" className="text-sm font-medium text-foreground">
                  How can we help?
                </label>
                <textarea
                  id="teams-message"
                  name="message"
                  rows={4}
                  placeholder="Timeline, regions, CRM, compliance, or procurement process…"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={cn(
                    'mt-1.5 flex w-full rounded-lg border-2 border-border bg-background px-4 py-3 text-base transition-all',
                    'placeholder:text-muted-foreground hover:border-border-strong',
                    'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'
                  )}
                />
              </div>
              <Button type="submit" size="lg" className="w-full rounded-lg gap-2 mt-2">
                <Send className="h-4 w-4" />
                Send message
              </Button>
              <p className="text-xs text-muted-foreground text-center">
                Or email{' '}
                <a href={`mailto:${CONTACT_INBOX}`} className="text-primary hover:underline">
                  {CONTACT_INBOX}
                </a>
              </p>
            </motion.form>
          </div>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}
