'use client';

import { User, Users, Building2, ChevronRight, Check } from 'lucide-react';
import type { OnboardingPath } from '@/types/onboarding';
import { cn } from '@/lib/utils';

interface PathSelectorProps {
  onSelect: (path: OnboardingPath) => void;
}

const paths = [
  {
    id: 'individual' as const,
    icon: User,
    title: 'Individual',
    subtitle: 'Solo quota-carrier',
    description: 'Sharpen discovery, objection handling, and close skills with AI practice tailored to your vertical.',
    highlights: ['Training Hub & Hatch for one seat', 'Lead coaching aligned to your ICP', 'Progress without manager overhead'],
    accent: 'from-primary/15 to-transparent',
    iconWrap: 'bg-primary/12 text-primary ring-primary/20',
    featured: false,
  },
  {
    id: 'team' as const,
    icon: Users,
    title: 'Team',
    subtitle: 'Sales orgs & pods',
    description: 'Roll out coaching, leaderboards, and Hatch programs with shared DNA across reps and managers.',
    highlights: ['Shared company & vertical context', 'Team benchmarks & Hatch curricula', 'CRM-ready workflows'],
    accent: 'from-emerald-500/10 to-transparent',
    iconWrap: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20',
    featured: true,
    badge: 'Most common',
  },
  {
    id: 'organization' as const,
    icon: Building2,
    title: 'Organization',
    subtitle: 'Enterprise rollout',
    description: 'Security reviews, procurement-friendly rollout, SSO, and dedicated success for large field orgs.',
    highlights: ['Volume pricing & security packet', 'Dedicated onboarding & success', 'Org-wide governance'],
    accent: 'from-violet-500/12 to-transparent',
    iconWrap: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 ring-violet-500/25',
    featured: false,
    badge: 'Talk to sales',
  },
];

export function PathSelector({ onSelect }: PathSelectorProps) {
  return (
    <div className="w-full">
      <div className="mb-10 text-center md:mb-12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
          SalesNest
        </p>
        <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl md:text-[2.35rem] md:leading-[1.15]">
          Choose how you&apos;ll run revenue enablement
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
          One workspace for practice, coaching, and pipeline motion — pick the footprint that matches how your
          company sells today.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3 md:gap-5">
        {paths.map((path, index) => {
          const Icon = path.icon;
          return (
            <button
              key={path.id}
              type="button"
              onClick={() => onSelect(path.id)}
              className={cn(
                'group relative flex w-full flex-col rounded-2xl border text-left transition-all duration-300',
                'border-border/80 bg-gradient-to-b from-card/90 to-card/40 shadow-sm',
                'hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-lg',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                path.featured && 'md:ring-1 md:ring-primary/15'
              )}
              style={{ animationDelay: `${index * 80}ms` }}
            >
              <div
                className={cn(
                  'pointer-events-none absolute inset-x-0 top-0 h-24 rounded-t-2xl bg-gradient-to-b opacity-90',
                  path.accent
                )}
                aria-hidden
              />
              <div className="relative flex flex-1 flex-col p-6 sm:p-7">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div
                    className={cn(
                      'flex h-12 w-12 items-center justify-center rounded-xl ring-1',
                      path.iconWrap
                    )}
                  >
                    <Icon className="h-6 w-6" aria-hidden />
                  </div>
                  {path.badge ? (
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                        path.id === 'organization'
                          ? 'border-violet-500/30 bg-violet-500/10 text-violet-800 dark:text-violet-200'
                          : 'border-primary/25 bg-primary/10 text-primary'
                      )}
                    >
                      {path.badge}
                    </span>
                  ) : null}
                </div>

                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{path.subtitle}</p>
                <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">{path.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{path.description}</p>

                <ul className="mt-5 flex flex-1 flex-col gap-2.5">
                  {path.highlights.map((line) => (
                    <li key={line} className="flex gap-2.5 text-sm text-foreground/90">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 flex items-center justify-between border-t border-border/60 pt-5 text-sm font-semibold text-primary">
                  <span>Continue</span>
                  <ChevronRight className="h-5 w-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
