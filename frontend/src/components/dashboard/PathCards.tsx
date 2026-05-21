'use client';

import Link from 'next/link';
import { ArrowUpRight, GraduationCap, Plus, Target } from 'lucide-react';
import { WORKSPACE_ICON_WELL_CLASS } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

/**
 * Training paths — SalesNest inner tokens (--s*, --line, --blue) for parity with Library / command center.
 */
const paths = [
  {
    tag: 'From day one',
    icon: GraduationCap,
    title: 'New hire onboarding',
    desc: 'Structured ramp — company context, voice practice, readiness checkpoints.',
    cta: 'Build new-hire track',
    href: '/hatch/admin/course/create?mode=wizard&audience=new-hire',
    highlight: false,
  },
  {
    tag: 'Targeted',
    icon: Target,
    title: 'Experienced reps',
    desc: 'Focused drills on objections, competitive positioning, and closing.',
    cta: 'Assign targeted modules',
    href: '/lab?audience=existing',
    highlight: false,
  },
  {
    tag: 'Hatch-generated',
    icon: Plus,
    title: 'Create custom module',
    desc: 'Start from Company DNA, a playbook upload, or a guided wizard.',
    cta: 'Create module now',
    href: '/hatch/admin/course/create?mode=wizard',
    highlight: true,
  },
] as const;

const CARD_BASE = cn(
  'group relative flex min-h-[200px] flex-col rounded-xl border border-[color:var(--line2)] bg-[color:var(--s3)] p-6 text-left',
  'transition-[border-color,background-color,box-shadow,transform] duration-200 ease-out',
  'hover:-translate-y-px hover:border-[color:var(--bb)] hover:bg-[color:var(--s4)] hover:shadow-[0_12px_40px_-18px_rgba(0,0,0,0.5)]',
  'active:translate-y-0 active:scale-[0.99]',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)] focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--bg)]',
);

export function PathCards({ className }: { className?: string }) {
  return (
    <section className={cn('grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-8', className)} aria-label="Training paths">
      {paths.map((p) => {
        const Icon = p.icon;
        return (
          <Link key={p.href} href={p.href} className={CARD_BASE}>
            {p.highlight ? (
              <span className="absolute right-4 top-4 rounded-md border border-[color:var(--bb)] bg-[color:var(--bt)] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                Hatch suggested
              </span>
            ) : null}

            <p
              className={cn(
                'text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]',
                !p.highlight && 'opacity-[0.92]',
              )}
            >
              {p.tag}
            </p>

            <div className="mt-4 flex flex-1 flex-col gap-4 sm:flex-row sm:items-start">
              <div
                className={cn(
                  WORKSPACE_ICON_WELL_CLASS,
                  'h-10 w-10 transition-colors duration-200',
                  p.highlight ? 'text-[color:var(--blue)] group-hover:border-[color:var(--bb)]' : 'text-[color:var(--t2)] group-hover:border-[color:var(--line2)] group-hover:text-[color:var(--t1)]',
                )}
              >
                <Icon className="size-[18px] stroke-[1.5]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.02em] text-[color:var(--t1)] sm:text-lg">{p.title}</h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--t2)]">{p.desc}</p>
              </div>
            </div>

            <div className="mt-auto border-t border-[color:var(--line)] pt-4">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--blue)] underline-offset-4 transition-[color,transform] duration-200 group-hover:text-[color:var(--blue-h)] group-hover:translate-x-0.5 group-hover:underline">
                {p.cta}
                <ArrowUpRight className="size-4 shrink-0 opacity-80 transition-opacity group-hover:opacity-100" aria-hidden />
              </span>
            </div>
          </Link>
        );
      })}
    </section>
  );
}
