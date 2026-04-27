'use client';

import Link from 'next/link';
import { ArrowUpRight, GraduationCap, Plus, Target } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Training paths — restrained enterprise treatment: neutral chrome, typographic
 * hierarchy, single quiet action row (no decorative color anchors).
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
    tag: 'AI-generated',
    icon: Plus,
    title: 'Create custom module',
    desc: 'Start from Company DNA, a playbook upload, or a guided wizard.',
    cta: 'Create module now',
    href: '/hatch/admin/course/create?mode=wizard',
    highlight: true,
  },
] as const;

const CARD_BASE = cn(
  'group relative flex min-h-[200px] flex-col rounded-lg border border-border bg-card p-6',
  'shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow,background-color] duration-200',
  'hover:border-[color:rgba(79,142,247,0.18)] hover:shadow-[0_2px_8px_rgba(15,23,42,0.06)]',
  'dark:shadow-[0_1px_2px_rgba(0,0,0,0.2)] dark:hover:shadow-[0_2px_12px_rgba(0,0,0,0.28)]',
);

export function PathCards({ className }: { className?: string }) {
  return (
    <section className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3', className)} aria-label="Training paths">
      {paths.map((p) => {
        const Icon = p.icon;
        return (
          <Link
            key={p.href}
            href={p.href}
            className={cn(CARD_BASE)}
          >
            {p.highlight ? (
              <span className="absolute right-4 top-4 rounded border border-[color:rgba(79,142,247,0.18)] bg-[color:rgba(79,142,247,0.10)] px-2 py-0.5 text-[10px] font-medium text-[var(--sn-accent)] backdrop-blur-sm">
                AI suggested
              </span>
            ) : null}

            <p className={cn('text-[11px] font-medium leading-none tracking-wide', p.highlight ? 'text-[var(--sn-accent)]' : 'text-[var(--sn-text-3)]')}>{p.tag}</p>

            <div className="mt-5 flex flex-1 flex-col gap-4 sm:flex-row sm:items-start">
              <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--sn-border)] bg-[var(--sn-bg-raised)] transition-colors', p.highlight ? 'text-[var(--sn-accent)]' : 'text-[var(--sn-text-2)]')}>
                <Icon className="h-4 w-4 stroke-[1.5]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-[15px] font-medium leading-snug tracking-tight text-foreground">{p.title}</h3>
                <p className="mt-2 text-[13px] leading-[1.55] text-[var(--sn-text-2)]">{p.desc}</p>
              </div>
            </div>

            <div className="mt-auto border-t border-border/70 pt-4">
              <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sn-accent)] underline-offset-4 transition-colors group-hover:text-[var(--sn-accent-dim)] group-hover:underline group-hover:decoration-[color:rgba(79,142,247,0.4)]">
                {p.cta}
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 opacity-60 transition-opacity group-hover:opacity-100" aria-hidden />
              </span>
            </div>
          </Link>
        );
      })}
    </section>
  );
}
