'use client';

import Link from 'next/link';
import { GraduationCap, Plus, Target } from 'lucide-react';
import { cn } from '@/lib/utils';

const paths = [
  {
    tag: 'FROM DAY ONE',
    icon: GraduationCap,
    title: 'New hire onboarding',
    desc: 'Structured ramp — company context, voice practice, readiness checkpoints.',
    cta: 'Build new-hire track',
    href: '/hatch/admin/course/create?mode=wizard&audience=new-hire',
    highlight: false,
  },
  {
    tag: 'TARGETED',
    icon: Target,
    title: 'Experienced reps',
    desc: 'Focused drills on objections, competitive positioning, and closing.',
    cta: 'Assign targeted modules',
    href: '/lab?audience=existing',
    highlight: false,
  },
  {
    tag: 'AI-GENERATED',
    icon: Plus,
    title: 'Create custom module',
    desc: 'Start from Company DNA, a playbook upload, or a guided wizard.',
    cta: 'Create module now',
    href: '/hatch/admin/course/create?mode=wizard',
    highlight: true,
  },
] as const;

export function PathCards({ className }: { className?: string }) {
  return (
    <section className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3', className)} aria-label="Training paths">
      {paths.map((p) => {
        const Icon = p.icon;
        return (
          <Link
            key={p.href}
            href={p.href}
            className={cn(
              'group flex flex-col rounded-[13px] border border-white/[0.06] bg-zinc-900/25 p-5 transition-all duration-200',
              'hover:-translate-y-0.5 hover:border-nestAccent/35 hover:bg-zinc-900/40',
              p.highlight && 'border-nestAccent/30 bg-nestAccent/[0.06] ring-1 ring-nestAccent/15',
            )}
          >
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-nestAccent">{p.tag}</span>
            <div className="mt-3 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-nestAccent/10 text-nestAccent ring-1 ring-nestAccent/20">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-semibold tracking-tight text-zinc-50">{p.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500">{p.desc}</p>
              </div>
            </div>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-nestAccent">
              {p.cta}
              <span aria-hidden>→</span>
            </span>
          </Link>
        );
      })}
    </section>
  );
}
