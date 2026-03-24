'use client';

import { motion } from 'framer-motion';
import {
  BarChart3,
  Building2,
  Check,
  Headphones,
  Link2,
  Mic,
  Search,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const fadeIn = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const capabilityPillars = [
  {
    icon: Mic,
    title: 'Real-time voice training',
    description:
      'Practice live with AI buyer personas powered by the OpenAI Realtime API—natural back-and-forth, not canned scripts.',
  },
  {
    icon: Sparkles,
    title: 'Dynamic buyer personas',
    description:
      'Personas reflect industry, DISC personality styles, demographics, and objection patterns so every session feels like a real prospect.',
  },
  {
    icon: Search,
    title: 'Lead intelligence',
    description:
      'Import leads from your CRM, run AI research and enrichment, and open scouting reports with talking points before you dial.',
  },
  {
    icon: Link2,
    title: 'CRM integrations',
    description:
      'Connect HubSpot, Salesforce, or Follow Up Boss so reps train on the same accounts they’re working in production.',
  },
  {
    icon: BarChart3,
    title: 'Performance analytics',
    description:
      'Post-session scoring covers tonality, pacing, objection handling, and talk/listen ratio—so coaching is specific, not vague.',
  },
  {
    icon: Shield,
    title: 'Enterprise-ready auth',
    description:
      'Built on Supabase Auth with JWT-protected APIs—every request is verified so your org data stays scoped and secure.',
  },
];

const crmIntegrations = [
  { name: 'HubSpot', detail: 'OAuth 2.0' },
  { name: 'Salesforce', detail: 'OAuth 2.0' },
  { name: 'Follow Up Boss', detail: 'API key' },
];

const teamRoles = [
  {
    icon: Building2,
    role: 'Sales leaders',
    description:
      'Multi-tenant organizations, team visibility, and trends across sessions—coach the whole floor without shadowing every call.',
  },
  {
    icon: Users,
    role: 'Revenue teams',
    description:
      'One practice system for SDRs and AEs: personas, voice drills, and leaderboards that keep improvement visible.',
  },
  {
    icon: Headphones,
    role: 'Enablement',
    description:
      'Spin up scenarios that mirror your playbook, DISC mix, and vertical—onboarding that matches how you actually sell.',
  },
];

const pricingPlans = [
  {
    name: 'Starter',
    price: '$0',
    period: '',
    detail: 'Solo reps exploring AI voice practice and baseline scoring.',
    points: [
      'Voice roleplay sessions',
      'Core score breakdown',
      'Personal workspace',
    ],
    highlighted: false,
  },
  {
    name: 'Team',
    price: '$49',
    period: '/user/mo',
    detail: 'Growing teams that need shared scenarios and manager visibility.',
    points: [
      'Shared personas & scenarios',
      'Team dashboards & trends',
      'CRM sync for lead-based practice',
    ],
    highlighted: true,
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    period: '',
    detail: 'Security reviews, SSO, and tailored integrations at scale.',
    points: [
      'Advanced access & procurement',
      'Custom CRM & workflow support',
      'Dedicated rollout support',
    ],
    highlighted: false,
  },
];

const resourceItems = [
  {
    title: 'Voice training playbook',
    description:
      'How to run effective persona sessions: discovery, objections, and closing—with DISC-aware coaching tips.',
  },
  {
    title: 'CRM connection guides',
    description:
      'Step-by-step for HubSpot, Salesforce, and Follow Up Boss so leads flow into practice without friction.',
  },
  {
    title: 'Lead intelligence overview',
    description:
      'What goes into enrichment, scouting reports, and how reps turn research into talk tracks on live calls.',
  },
];

function SectionHeader({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  className?: string;
}) {
  return (
    <div className={cn('text-center max-w-3xl mx-auto', className)}>
      <p className="text-sm font-semibold text-primary tracking-wide uppercase">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-foreground tracking-tight">
        {title}
      </h2>
      <p className="mt-3 text-muted-foreground text-base sm:text-lg leading-relaxed">
        {subtitle}
      </p>
    </div>
  );
}

export function LandingInfoSections() {
  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-border-strong to-transparent"
        aria-hidden
      />

      <div className="px-6 pb-24 pt-8">
        <div className="max-w-6xl mx-auto space-y-28 sm:space-y-32">
          {/* About */}
          <section id="about" className="scroll-mt-28">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="relative overflow-hidden rounded-3xl border border-border bg-card shadow-elevated"
            >
              <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-secondary/10 blur-3xl" />
              <div className="relative grid gap-10 p-8 sm:p-12 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:items-center">
                <div>
                  <p className="text-sm font-semibold text-primary">
                    About SalesNest
                  </p>
                  <h2 className="mt-2 text-3xl sm:text-4xl lg:text-[2.5rem] font-bold text-foreground tracking-tight leading-tight">
                    AI-powered sales training that feels like the real deal.
                  </h2>
                  <p className="mt-5 text-muted-foreground leading-relaxed text-base sm:text-lg">
                    SalesNest simulates prospect conversations using dynamic AI
                    personas—grounded in industry context, DISC styles, and
                    common objection patterns. Reps train with their voice,
                    review structured scores after each session, and connect
                    their CRM so practice matches the leads they actually work.
                  </p>
                  <ul className="mt-6 flex flex-col gap-3 text-sm text-foreground">
                    {[
                      'Voice-first practice with OpenAI Realtime',
                      'Lead research, enrichment, and scouting reports',
                      'Analytics across tonality, pacing, objections, and talk/listen balance',
                    ].map((line) => (
                      <li key={line} className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  {[
                    { label: 'Persona dimensions', value: 'DISC + industry + objections' },
                    { label: 'Scoring dimensions', value: '4 post-session signals' },
                    { label: 'CRM platforms', value: 'HubSpot · Salesforce · FUB' },
                    { label: 'Stack', value: 'Next.js · FastAPI · Supabase' },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-2xl border border-border bg-surface/80 p-4 shadow-soft"
                    >
                      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {stat.label}
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-foreground leading-snug">
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>

            {/* Capability grid */}
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: 0.08 }}
              className="mt-14"
            >
              <SectionHeader
                eyebrow="Platform"
                title="One product, end-to-end practice"
                subtitle="From persona design to CRM-backed drills and scored debriefs—everything described in how SalesNest is built today."
              />
              <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {capabilityPillars.map((item, i) => (
                  <motion.article
                    key={item.title}
                    variants={fadeIn}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: i * 0.05 }}
                    className="group rounded-2xl border border-border bg-card p-6 shadow-soft transition-shadow duration-300 hover:shadow-elevated"
                  >
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                      <item.icon className="h-5 w-5" aria-hidden />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </motion.article>
                ))}
              </div>
            </motion.div>

            {/* CRM strip */}
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.45 }}
              className="mt-10 rounded-2xl border border-border bg-muted/30 px-6 py-8 sm:px-10"
            >
              <p className="text-center text-sm font-semibold text-foreground">
                Connect the CRMs your team already uses
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                {crmIntegrations.map((crm) => (
                  <div
                    key={crm.name}
                    className="rounded-xl border border-border bg-card px-4 py-3 text-center shadow-soft min-w-[140px]"
                  >
                    <p className="text-sm font-bold text-foreground">{crm.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{crm.detail}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          </section>

          {/* Team */}
          <section id="team" className="scroll-mt-28">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              <SectionHeader
                eyebrow="For organizations"
                title="Built for how modern revenue teams run"
                subtitle="Multi-tenant workspaces, shared scenarios, and analytics that scale from pods to global orgs."
              />
              <div className="mt-12 grid gap-4 md:grid-cols-3">
                {teamRoles.map((item, i) => (
                  <motion.article
                    key={item.role}
                    variants={fadeIn}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: i * 0.06 }}
                    className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-b from-card to-surface/50 p-6 shadow-soft"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/15 text-accent">
                      <item.icon className="h-5 w-5" aria-hidden />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-foreground">
                      {item.role}
                    </h3>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </motion.article>
                ))}
              </div>
            </motion.div>
          </section>

          {/* Pricing */}
          <section id="pricing" className="scroll-mt-28">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              <SectionHeader
                eyebrow="Pricing"
                title="Start free, scale with your team"
                subtitle="Flexible tiers as you roll out voice training, CRM sync, and manager analytics across the org."
              />
              <div className="mt-12 grid gap-4 lg:grid-cols-3 lg:items-stretch">
                {pricingPlans.map((plan) => (
                  <article
                    key={plan.name}
                    className={cn(
                      'relative flex flex-col rounded-2xl border p-6 sm:p-8 transition-shadow duration-300',
                      plan.highlighted
                        ? 'border-primary/40 bg-card shadow-glow lg:scale-[1.02] z-[1]'
                        : 'border-border bg-card shadow-soft hover:shadow-elevated',
                    )}
                  >
                    {plan.highlighted && (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-soft">
                        Popular
                      </span>
                    )}
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-lg font-bold text-foreground">{plan.name}</h3>
                      <div className="text-right">
                        <span className="text-2xl font-bold text-foreground">{plan.price}</span>
                        {plan.period ? (
                          <span className="text-sm font-medium text-muted-foreground">{plan.period}</span>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground leading-relaxed flex-1">
                      {plan.detail}
                    </p>
                    <ul className="mt-6 space-y-2.5">
                      {plan.points.map((point) => (
                        <li key={point} className="flex items-start gap-2 text-sm text-foreground">
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={2.5} />
                          {point}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
              <p className="mt-6 text-center text-xs text-muted-foreground">
                Pricing shown is illustrative. Contact us for current plans and enterprise quotes.
              </p>
            </motion.div>
          </section>

          {/* Resources */}
          <section id="resources" className="scroll-mt-28">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
            >
              <SectionHeader
                eyebrow="Resources"
                title="Deep dives that match the product"
                subtitle="Documentation-style topics aligned with voice training, CRM setup, and lead intelligence in SalesNest."
              />
              <div className="mt-12 grid gap-4 md:grid-cols-3">
                {resourceItems.map((resource, i) => (
                  <motion.article
                    key={resource.title}
                    variants={fadeIn}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true }}
                    transition={{ duration: 0.4, delay: i * 0.06 }}
                    className="rounded-2xl border border-border border-l-4 border-l-primary bg-card p-6 shadow-soft"
                  >
                    <h3 className="text-lg font-semibold text-foreground">{resource.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
                      {resource.description}
                    </p>
                  </motion.article>
                ))}
              </div>
            </motion.div>
          </section>

          {/* Demo CTA */}
          <section id="demo" className="scroll-mt-28">
            <motion.div
              variants={fadeIn}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-primary/15 via-card to-secondary/10 p-8 sm:p-12 text-center shadow-elevated"
            >
              <div className="pointer-events-none absolute inset-0 bg-gradient-surface opacity-40" />
              <div className="relative">
                <p className="text-sm font-semibold text-primary">Request a demo</p>
                <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                  See personas, voice sessions, and CRM workflows live
                </h2>
                <p className="mt-4 text-muted-foreground max-w-2xl mx-auto leading-relaxed">
                  We&apos;ll walk through DISC-based buyers, scoring signals, and how lead intelligence
                  connects to the same stack your reps use in production.
                </p>
                <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <Button asChild size="lg" className="shadow-glow">
                    <a href="mailto:hello@salesnest.ai?subject=SalesNest%20Demo%20Request">
                      Book a demo
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <a href="#about">Learn more</a>
                  </Button>
                </div>
              </div>
            </motion.div>
          </section>
        </div>
      </div>
    </div>
  );
}
