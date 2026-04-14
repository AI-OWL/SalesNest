'use client';

import type { ElementType } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  FileStack,
  Headphones,
  LineChart,
  Sparkles,
  Target,
  UserPlus,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const FLOW = [
  { step: 1, label: 'Theory', detail: 'Modules & checkpoints', icon: BookOpen },
  { step: 2, label: 'Voice practice', detail: 'AI uses full module context', icon: Headphones },
  { step: 3, label: 'Report', detail: 'Same quality as Training Hub', icon: LineChart },
] as const;

export type HatchAdminTrainingPathsProps = {
  /** Short contextual line (e.g. from dashboard stats) */
  insight?: string | null;
};

export function HatchAdminTrainingPaths(props: HatchAdminTrainingPathsProps = {}) {
  const { insight } = props;
  const router = useRouter();

  return (
    <div className="space-y-5">
      <div className="hatch-admin-hero-panel overflow-hidden rounded-2xl p-5 md:p-6">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-6">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--app-text-muted))] dark:text-[hsl(var(--app-text-muted-dark))]">
              Training programs
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground md:text-xl">
              Pick a path — new hires, experienced reps, or a one-off module
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              Every path ends the same way: reps finish the theory for that track, then speak with the voice
              agent that already knows the module. After the call they get a dedicated end-to-end report for
              that session — aligned with Training Hub and lead follow-ups.
            </p>
          </div>
        </div>

        {insight ? (
          <div
            className="mb-5 flex gap-3 rounded-xl border border-sky-500/25 bg-sky-500/[0.06] px-4 py-3 dark:border-sky-500/20 dark:bg-sky-950/30"
            role="status"
          >
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
            <p className="text-sm leading-relaxed text-foreground/90">{insight}</p>
          </div>
        ) : null}

        {/* Flow — compact stepper */}
        <div
          className="hatch-admin-flow-ribbon mb-5 grid gap-3 rounded-xl p-3 sm:grid-cols-3 sm:gap-2 sm:p-3"
          aria-label="How Hatch training works"
        >
          {FLOW.map((f, i) => (
            <div
              key={f.step}
              className="flex min-w-0 items-center gap-2.5 rounded-lg border border-border/60 bg-background/60 px-2 py-2 dark:bg-background/25 sm:gap-3 sm:px-3"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[hsl(var(--app-border))] bg-[hsl(var(--app-surface))] text-foreground shadow-sm dark:border-[hsl(var(--app-border-dark))] dark:bg-[hsl(var(--app-surface-muted-dark))]">
                <f.icon className="h-[1.15rem] w-[1.15rem]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[11px]">
                  {f.step}. {f.label}
                </p>
                <p className="truncate text-xs font-medium leading-snug text-foreground sm:text-sm">{f.detail}</p>
              </div>
              {i < FLOW.length - 1 && (
                <ArrowRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/70 sm:mx-0.5 md:block"
                  aria-hidden
                />
              )}
            </div>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <PathCard
            tone="rose"
            icon={UserPlus}
            title="New hire onboarding"
            badge="From day one"
            description="Full curriculum: foundational modules in order so new reps ramp with consistent theory before voice drills."
            cta="Build new-hire track"
            onClick={() => router.push('/hatch/admin/course/create?audience=new-hire')}
          />
          <PathCard
            tone="sky"
            icon={Target}
            title="Experienced reps"
            badge="Targeted"
            description="Skip the full beginner arc. Assign only the modules they need — product deltas, objections, or skills gaps you choose."
            cta="Assign targeted modules"
            onClick={() => router.push('/hatch/admin/course?audience=existing')}
          />
          <PathCard
            tone="violet"
            icon={FileStack}
            title="Custom theory module"
            badge="One-off / admin-led"
            description="Create a focused module from your material (or generate from Company DNA). Ideal for a campaign, launch, or coaching moment."
            cta="Create or generate module"
            onClick={() => router.push('/hatch/admin/course?audience=custom')}
          />
        </div>

        <p className="mt-4 flex flex-wrap items-start gap-2 border-t border-border/60 pt-4 text-xs leading-relaxed text-muted-foreground">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden />
          <span>
            Voice sessions and post-call reports use the same module context your reps just studied — for
            measurable, realistic communication quality.
          </span>
        </p>
      </div>
    </div>
  );
}

type Tone = 'rose' | 'sky' | 'violet';

const TONE_RING: Record<Tone, string> = {
  rose: 'ring-rose-400/20 hover:ring-rose-400/35 dark:ring-rose-500/25',
  sky: 'ring-sky-400/20 hover:ring-sky-400/35 dark:ring-sky-500/25',
  violet: 'ring-violet-400/20 hover:ring-violet-400/35 dark:ring-violet-500/25',
};

const TONE_ACCENT: Record<Tone, string> = {
  rose: 'bg-rose-500/[0.08] text-rose-800 dark:text-rose-200',
  sky: 'bg-sky-500/[0.08] text-sky-900 dark:text-sky-200',
  violet: 'bg-violet-500/[0.08] text-violet-900 dark:text-violet-200',
};

function PathCard({
  tone,
  icon: Icon,
  title,
  badge,
  description,
  cta,
  onClick,
}: {
  tone: Tone;
  icon: ElementType;
  title: string;
  badge: string;
  description: string;
  cta: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group app-surface-card flex w-full flex-col rounded-2xl p-5 text-left transition',
        'hover:-translate-y-0.5 hover:shadow-md',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500/60',
        'ring-1 ring-transparent',
        TONE_RING[tone],
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <span
          className={cn(
            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide',
            TONE_ACCENT[tone],
          )}
        >
          {badge}
        </span>
        <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      </div>
      <h3 className="text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 dark:text-sky-400">
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </button>
  );
}
