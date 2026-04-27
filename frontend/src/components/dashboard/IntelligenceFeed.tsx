'use client';

import Link from 'next/link';
import { ArrowRight, Dna, Sparkles, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

type AlertTone = 'signal' | 'pivot' | 'info' | 'achieve';

/** Fallback skins when not using id-specific workspace palette */
const toneWrap: Record<AlertTone, string> = {
  signal:
    'border-l-[3px] border-l-emerald-600 bg-emerald-500/[0.06] border-emerald-500/20 dark:border-l-emerald-400',
  pivot: 'border-l-[3px] border-l-amber-500 bg-amber-500/[0.06] border-amber-500/20',
  info: 'border-l-[3px] border-l-indigo-500 bg-indigo-500/[0.06] border-indigo-400/20',
  achieve: 'border-l-[3px] border-l-sky-500 bg-sky-500/[0.06] border-sky-400/25 dark:border-l-sky-400',
};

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

/** Pulse grid: semantic colours per card (green live, amber attention, blue info). */
function alertCardShell(id: string, tone: AlertTone): string {
  switch (id) {
    case 'pulse':
      return 'rounded-r-[10px] border border-l-[3px] border-[rgba(48,209,88,0.18)] border-l-[#30D158] bg-[rgba(48,209,88,0.10)] p-3.5 pl-3';
    case 'invite':
      return 'rounded-r-[10px] border border-l-[3px] border-[rgba(255,159,10,0.18)] border-l-[#FF9F0A] bg-[rgba(255,159,10,0.10)] p-3.5 pl-3';
    case 'coach':
      return 'rounded-r-[10px] border border-l-[3px] border-[rgba(79,142,247,0.18)] border-l-[#4F8EF7] bg-[rgba(79,142,247,0.09)] p-3.5 pl-3';
    default:
      return cn('rounded-r-[10px] border border-l-[3px] p-3.5 pl-3', toneWrap[tone]);
  }
}

function alertTitleClass(id: string, tone: AlertTone): string {
  switch (id) {
    case 'pulse':
      return 'text-sm font-semibold text-[#30D158]';
    case 'invite':
      return 'text-sm font-semibold text-[#FF9F0A]';
    case 'coach':
      return 'text-sm font-semibold text-[#4F8EF7]';
    default:
      return 'text-sm font-semibold text-foreground';
  }
}

function alertBodyClass(id: string): string {
  switch (id) {
    case 'pulse':
      return 'mt-1 text-xs leading-snug text-[rgba(48,209,88,0.65)]';
    case 'invite':
      return 'mt-1 text-xs leading-snug text-[rgba(255,159,10,0.65)]';
    case 'coach':
      return 'mt-1 text-xs leading-snug text-[rgba(79,142,247,0.65)]';
    default:
      return 'mt-1 text-xs leading-snug text-muted-foreground';
  }
}

function alertLinkClass(id: string, tone: AlertTone): string {
  switch (id) {
    case 'pulse':
      return 'mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#30D158] hover:underline';
    case 'invite':
      return 'mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#FF9F0A] hover:underline';
    case 'coach':
      return 'mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#4F8EF7] hover:underline';
    default:
      return cn('mt-2 inline-flex items-center gap-1 text-xs font-semibold', toneLink[tone]);
  }
}

const FALLBACK_ALERTS: AlertItem[] = [
  {
    id: 'modules',
    tone: 'info',
    title: 'Review module pacing',
    body: 'Keep weekly targets visible so reps know what “done” looks like this sprint.',
    href: '/library',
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
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#4F8EF7]">Pulse intelligence</p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">What changed this week</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Auto-detected signals and program health — open items for a quick next step.
          </p>
        </div>
        <Link
          href="/hatch/company-research"
          className="text-xs font-semibold text-[#4F8EF7] hover:underline"
        >
          View all in Intelligence Hub
          <ArrowRight className="ml-0.5 inline h-3 w-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {merged.map((a) => (
          <div key={a.id} className={alertCardShell(a.id, a.tone)}>
            <p className={alertTitleClass(a.id, a.tone)}>{a.title}</p>
            <p className={alertBodyClass(a.id)}>{a.body}</p>
            <Link href={a.href} className={alertLinkClass(a.id, a.tone)}>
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
