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
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
} from '@/components/hatch/hatchUiTokens';
import {
  hatchMetricAccentClasses,
  type HatchMetricAccent,
} from '@/lib/hatchMetricAccents';

const FLOW = [
  { step: 1, label: 'Theory', detail: 'Modules & checkpoints', icon: BookOpen },
  { step: 2, label: 'Voice practice', detail: 'AI uses full module context', icon: Headphones },
  { step: 3, label: 'Report', detail: 'Same quality as Training Hub', icon: LineChart },
] as const;

/** Split dashboard insight on em/en dash for a compact title + detail line in the status banner. */
function splitInsightLine(insight: string): { headline: string | null; detail: string } {
  const parts = insight.split(/\s[—–]\s/);
  if (parts.length >= 2) {
    const [first, ...rest] = parts;
    const headline = first?.trim() ?? null;
    const detail = rest.join(' \u2014 ').trim();
    return { headline: headline || null, detail: detail || insight };
  }
  return { headline: null, detail: insight };
}

function InsightBanner({ insight }: { insight: string }) {
  const { headline, detail } = splitInsightLine(insight);
  return (
    <div
      className={cn(
        'mb-6 flex items-start gap-2.5 rounded-xl border border-border border-l-[3px] border-l-[var(--sn-red)] bg-muted/35 py-2.5 pl-3.5 pr-3.5 text-left text-xs shadow-sm sm:gap-3 sm:py-3 sm:pl-4 sm:pr-4',
        'dark:border-white/10 dark:border-l-[var(--sn-red)] dark:bg-muted/25',
      )}
      role="status"
    >
      <Sparkles
        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sn-red)] opacity-90 dark:opacity-100"
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        {headline ? (
          <>
            <p className="font-semibold text-foreground">{headline}</p>
            <p className="mt-0.5 leading-relaxed text-foreground/72 dark:text-muted-foreground">{detail}</p>
          </>
        ) : (
          <p className="leading-relaxed text-foreground/90">{detail}</p>
        )}
      </div>
    </div>
  );
}

export type HatchAdminTrainingPathsProps = {
  /** Short contextual line (e.g. from dashboard stats) */
  insight?: string | null;
};

export function HatchAdminTrainingPaths(props: HatchAdminTrainingPathsProps = {}) {
  const { insight } = props;
  const router = useRouter();

  return (
    <div className="space-y-5">
      <div className={cn('relative z-0 overflow-hidden p-4 sm:p-5 md:p-6', HATCH_DEEP_PANEL_CLASS)}>
        <div className="relative mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
          <div
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--sn-red-soft)] text-[var(--sn-red)] sm:h-11 sm:w-11"
            aria-hidden
          >
            <BookOpen className="h-5 w-5 sm:h-[1.35rem] sm:w-[1.35rem]" />
          </div>
          <div className="min-w-0 flex-1 space-y-3 sm:space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--sn-red)] sm:text-[11px]">
                Training programs
              </span>
            </div>
            <h2 className="text-[1.35rem] font-bold leading-snug tracking-tight text-foreground sm:text-2xl md:text-[1.65rem] md:leading-tight">
              Pick a path — new hires, experienced reps, or a one-off module
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-foreground/75 sm:text-[15px] sm:leading-[1.65] dark:text-muted-foreground">
              Every path ends the same way: reps finish the theory for that track, then speak with the voice
              agent that already knows the module. After the call they get a dedicated end-to-end report for
              that session — aligned with Training Hub and lead follow-ups.
            </p>
          </div>
        </div>

        {insight ? <InsightBanner insight={insight} /> : null}

        {/* Flow — theory → voice → report */}
        <div
          className={cn(
            'hatch-admin-flow-ribbon mb-6 grid gap-2 rounded-xl border border-border/60 bg-muted/35 p-3 shadow-sm dark:border-white/10 dark:bg-muted/20 sm:grid-cols-3 sm:gap-2.5 sm:p-3.5',
          )}
          aria-label="How Hatch training works"
        >
          {FLOW.map((f, i) => {
            const stepShell =
              f.step === 1
                ? 'border border-emerald-500/30 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-950/40 dark:text-emerald-200'
                : f.step === 2
                  ? 'border border-sky-500/30 bg-sky-500/12 text-sky-900 dark:border-sky-400/20 dark:bg-sky-950/40 dark:text-sky-200'
                  : 'border border-amber-500/30 bg-amber-500/12 text-amber-950 dark:border-amber-400/20 dark:bg-amber-950/35 dark:text-amber-200';
            return (
            <div
              key={f.step}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-border/60 bg-card px-2.5 py-2 shadow-sm sm:gap-2.5 sm:px-3 sm:py-2 dark:border-white/10 dark:bg-card/60"
            >
              <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md sm:h-9 sm:w-9', stepShell)}>
                <f.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-foreground/62 sm:text-[10px] sm:tracking-[0.1em] dark:text-muted-foreground">
                  {f.step}. {f.label}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-medium leading-snug text-foreground sm:text-xs sm:leading-snug">
                  {f.detail}
                </p>
              </div>
              {i < FLOW.length - 1 && (
                <ArrowRight
                  className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground/70 sm:mx-0.5 md:block"
                  aria-hidden
                />
              )}
            </div>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 lg:gap-4">
          <PathCard
            accent="emerald"
            icon={UserPlus}
            title="New hire onboarding"
            badge="From day one"
            description="Full curriculum: foundational modules in order so new reps ramp with consistent theory before voice drills."
            cta="Build new-hire track"
            onClick={() => router.push('/hatch/admin/course/create?audience=new-hire')}
          />
          <PathCard
            accent="sky"
            icon={Target}
            title="Experienced reps"
            badge="Targeted"
            description="Skip the full beginner arc. Assign only the modules they need — product deltas, objections, or skills gaps you choose."
            cta="Assign targeted modules"
            onClick={() => router.push('/hatch/admin/course?audience=existing')}
          />
          <PathCard
            accent="amber"
            icon={FileStack}
            title="Custom theory module"
            badge="One-off / admin-led"
            description="Create a focused module from your material (or generate from Company DNA). Ideal for a campaign, launch, or coaching moment."
            cta="Create or generate module"
            onClick={() => router.push('/hatch/admin/course?audience=custom')}
          />
        </div>

        <p
          className={cn(
            'mt-5 flex flex-wrap items-start gap-2.5 rounded-xl border border-[var(--sn-red-border)]/50 border-l-[3px] border-l-[var(--sn-red)] bg-[var(--sn-red-soft)] px-3.5 py-3 text-xs leading-relaxed text-foreground sm:gap-3 sm:px-4 sm:py-3.5 sm:text-sm sm:leading-relaxed',
            'dark:border-[var(--sn-red)]/35 dark:border-l-[var(--sn-red)] dark:bg-[var(--sn-red)]/[0.12] dark:text-foreground/88',
          )}
        >
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sn-red)] sm:mt-1" aria-hidden />
          <span className="min-w-0 flex-1">
            Voice sessions and post-call reports use the same module context your reps just studied — for
            measurable, realistic communication quality.
          </span>
        </p>
      </div>
    </div>
  );
}

type PathCardAccent = 'emerald' | 'sky' | 'amber';

const PATH_CARD_CTA: Record<PathCardAccent, string> = {
  emerald:
    'text-emerald-700 group-hover:text-emerald-600 dark:text-emerald-300 dark:group-hover:text-emerald-200',
  sky: 'text-sky-700 group-hover:text-sky-600 dark:text-sky-300 dark:group-hover:text-sky-200',
  amber:
    'text-amber-800 group-hover:text-amber-700 dark:text-amber-300 dark:group-hover:text-amber-200',
};

function PathCard({
  accent,
  icon: Icon,
  title,
  badge,
  description,
  cta,
  onClick,
}: {
  accent: PathCardAccent;
  icon: ElementType;
  title: string;
  badge: string;
  description: string;
  cta: string;
  onClick: () => void;
}) {
  const metric = hatchMetricAccentClasses(accent as HatchMetricAccent);
  const ctaTone = PATH_CARD_CTA[accent];

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
        'group relative flex min-h-[168px] w-full flex-col overflow-hidden rounded-xl p-4 text-left transition sm:min-h-[176px] sm:col-span-2 sm:p-4 lg:col-span-1',
        'hover:shadow-md dark:hover:border-white/16',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/50',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 z-[1] h-px', metric.hairline)} aria-hidden />
      <p
        className={cn(
          'text-[10px] font-bold uppercase tracking-[0.1em] sm:text-[11px] sm:tracking-[0.12em]',
          metric.label,
        )}
      >
        {badge}
      </p>
      <div className="mt-3 flex flex-1 min-h-0 items-start gap-3">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0 sm:h-5 sm:w-5', metric.icon)} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium leading-snug text-foreground">{title}</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-foreground/72 sm:text-sm dark:text-muted-foreground">
            {description}
          </p>
        </div>
      </div>

      <span
        className={cn(
          'mt-auto inline-flex items-center gap-1.5 border-t border-border/40 pt-3 text-xs font-semibold dark:border-white/10',
          ctaTone,
        )}
      >
        {cta}
        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </button>
  );
}
