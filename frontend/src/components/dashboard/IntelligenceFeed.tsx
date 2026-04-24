'use client';

import Link from 'next/link';
import { ArrowRight, Dna, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

type AlertTone = 'signal' | 'pivot' | 'info' | 'achieve';

/** Left bar + wash — no single purple accent */
const toneWrap: Record<AlertTone, string> = {
  signal:
    'border-l-[3px] border-l-emerald-600 bg-emerald-500/[0.06] border-emerald-500/20 dark:border-l-emerald-400',
  pivot: 'border-l-[3px] border-l-amber-500 bg-amber-500/[0.06] border-amber-500/20',
  info: 'border-l-[3px] border-l-indigo-500 bg-indigo-500/[0.06] border-indigo-400/20',
  achieve: 'border-l-[3px] border-l-sky-500 bg-sky-500/[0.06] border-sky-400/25 dark:border-l-sky-400',
};

/** CTA matches card tone — avoids one purple for every link */
const toneLink: Record<AlertTone, string> = {
  signal: 'text-emerald-700 hover:underline dark:text-emerald-300',
  pivot: 'text-amber-800 hover:underline dark:text-amber-100',
  info: 'text-indigo-700 hover:underline dark:text-indigo-300',
  achieve: 'text-sky-800 hover:underline dark:text-sky-200',
};

type AlertItem = {
  id: string;
  tone: AlertTone;
  title: string;
  body: string;
  href: string;
  cta: string;
};

const FALLBACK_ALERTS: AlertItem[] = [
  {
    id: 'modules',
    tone: 'info',
    title: 'Review module pacing',
    body: 'Keep weekly targets visible so reps know what “done” looks like this sprint.',
    href: '/lab',
    cta: 'Open training modules',
  },
  {
    id: 'sim',
    tone: 'signal',
    title: 'Schedule voice practice',
    body: 'Pair short simulations with each milestone so scores stay fresh in the matrix.',
    href: '/training',
    cta: 'Open voice practice',
  },
  {
    id: 'intel',
    tone: 'achieve',
    title: 'Scan external signals',
    body: 'Company research surfaces objections and competitor moves you can fold into drills.',
    href: '/hatch/company-research',
    cta: 'Open company research',
  },
];

export function IntelligenceFeed({
  hasCompanyDna,
  enrolledCount,
  setupComplete,
}: {
  hasCompanyDna: boolean;
  enrolledCount: number;
  setupComplete: boolean;
}) {
  const alerts: AlertItem[] = [];

  if (!hasCompanyDna) {
    alerts.push({
      id: 'dna',
      tone: 'info',
      title: 'Company DNA missing',
      body: 'Define buyer context so AI briefs and scenarios stay on-brand.',
      href: '/hatch/admin/company-dna',
      cta: 'Define Company DNA',
    });
  } else if (!setupComplete) {
    alerts.push({
      id: 'setup',
      tone: 'pivot',
      title: 'Finish program setup',
      body: 'Complete remaining checklist items so learners see a clean path.',
      href: '/hatch/setup',
      cta: 'Open setup wizard',
    });
  } else {
    alerts.push({
      id: 'pulse',
      tone: 'signal',
      title: 'Program is live',
      body: 'Monitoring enrollments, sessions, and skill signals for this workspace.',
      href: '/hatch/team-progress',
      cta: 'View team progress',
    });
  }

  if (enrolledCount === 0 && setupComplete) {
    alerts.push({
      id: 'invite',
      tone: 'pivot',
      title: 'No enrolled learners yet',
      body: 'Invite reps so session volume and skill data populate automatically.',
      href: '/hatch/admin/invite',
      cta: 'Invite your team',
    });
  }

  alerts.push({
    id: 'coach',
    tone: 'signal',
    title: 'Coaching focus',
    body: 'Pair voice simulations with the next module milestone to keep pacing predictable.',
    href: '/training',
    cta: 'Open training hub',
  });

  const merged: AlertItem[] = [];
  const seen = new Set<string>();
  for (const a of alerts) {
    if (merged.length >= 3) break;
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    merged.push(a);
  }
  for (const f of FALLBACK_ALERTS) {
    if (merged.length >= 3) break;
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    merged.push(f);
  }

  const shortcuts = [
    { icon: Dna, title: 'Define Company DNA', desc: 'Products, ICP, and talk tracks.', href: '/hatch/admin/company-dna' },
    { icon: Users, title: 'Invite your team', desc: 'Send seats and track acceptance.', href: '/hatch/admin/invite' },
    { icon: Sparkles, title: 'Create first module', desc: 'Wizard or DNA-backed generation.', href: '/hatch/admin/course/create?mode=wizard' },
  ];

  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-700 dark:text-emerald-400">
            Pulse intelligence
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">What changed this week</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Auto-detected signals and program health — open items for a quick next step.
          </p>
        </div>
        <Link href="/hatch/company-research" className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-300">
          View all in Intelligence Hub
          <ArrowRight className="ml-0.5 inline h-3 w-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {merged.map((a) => (
          <div key={a.id} className={cn('rounded-r-[10px] border border-l-[3px] p-3.5 pl-3', toneWrap[a.tone])}>
            <p className="text-sm font-semibold text-foreground">{a.title}</p>
            <p className="mt-1 text-xs leading-snug text-muted-foreground">{a.body}</p>
            <Link href={a.href} className={cn('mt-2 inline-flex items-center gap-1 text-xs font-semibold', toneLink[a.tone])}>
              {a.cta}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        ))}
      </div>

      {!hasCompanyDna ? (
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {shortcuts.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.href}
                href={s.href}
                className="flex min-h-[44px] items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-left transition-colors hover:border-primary/25 hover:bg-muted/50"
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div>
                  <p className="text-xs font-semibold text-foreground">{s.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{s.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
