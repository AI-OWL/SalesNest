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
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_NESTED_INSET_TILE_CLASS,
} from '@/components/hatch/hatchUiTokens';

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
        'mb-6 flex items-start gap-2.5 rounded-xl border border-border/60 px-3.5 py-2.5 text-left text-xs shadow-sm sm:gap-3 sm:px-4 sm:py-3',
        HATCH_NESTED_INSET_TILE_CLASS,
      )}
      role="status"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sn-red)]" aria-hidden />
      <div className="min-w-0 flex-1">
        {headline ? (
          <>
            <p className="font-semibold text-foreground">{headline}</p>
            <p className="mt-0.5 leading-relaxed text-muted-foreground">{detail}</p>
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
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.22] dark:opacity-[0.28]"
          style={HATCH_HUB_AMBIENT_STYLE}
          aria-hidden
        />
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
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-[15px] sm:leading-[1.65]">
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
            'hatch-admin-flow-ribbon mb-6 grid gap-2 rounded-xl p-3 shadow-sm sm:grid-cols-3 sm:gap-2.5 sm:p-3.5',
          )}
          aria-label="How Hatch training works"
        >
          {FLOW.map((f, i) => {
            const stepShell =
              f.step === 1
                ? 'bg-[var(--sn-red)]/12 text-[var(--sn-red)] dark:bg-[var(--sn-red)]/18 dark:text-[var(--sn-red)]'
                : f.step === 2
                  ? 'bg-[var(--sn-red)]/14 text-[var(--sn-red)] dark:bg-[var(--sn-red)]/20 dark:text-[var(--sn-red)]'
                  : 'bg-[var(--sn-red)]/10 text-[var(--sn-red)] dark:bg-[var(--sn-red)]/14 dark:text-red-200';
            return (
            <div
              key={f.step}
              className="flex min-w-0 items-center gap-2 rounded-lg border border-border/50 bg-background/55 px-2.5 py-2 shadow-sm backdrop-blur-sm sm:gap-2.5 sm:px-3 sm:py-2 dark:bg-background/20"
            >
              <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md sm:h-9 sm:w-9', stepShell)}>
                <f.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-bold uppercase tracking-[0.08em] text-muted-foreground sm:text-[10px] sm:tracking-[0.1em]">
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
            icon={UserPlus}
            title="New hire onboarding"
            badge="From day one"
            description="Full curriculum: foundational modules in order so new reps ramp with consistent theory before voice drills."
            cta="Build new-hire track"
            onClick={() => router.push('/hatch/admin/course/create?audience=new-hire')}
          />
          <PathCard
            icon={Target}
            title="Experienced reps"
            badge="Targeted"
            description="Skip the full beginner arc. Assign only the modules they need — product deltas, objections, or skills gaps you choose."
            cta="Assign targeted modules"
            onClick={() => router.push('/hatch/admin/course?audience=existing')}
          />
          <PathCard
            icon={FileStack}
            title="Custom theory module"
            badge="One-off / admin-led"
            description="Create a focused module from your material (or generate from Company DNA). Ideal for a campaign, launch, or coaching moment."
            cta="Create or generate module"
            variant="bars"
            onClick={() => router.push('/hatch/admin/course?audience=custom')}
          />
        </div>

        <p className="mt-5 flex flex-wrap items-start gap-2.5 rounded-xl border border-border/50 bg-muted/10 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground dark:bg-muted/5 sm:gap-3 sm:px-4 sm:py-3.5 sm:text-sm sm:leading-relaxed">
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

/**
 * Same inner tile chrome as Sessions → “Your session intelligence”
 * (`SessionsPageClient.tsx`: rounded-xl border … bg-muted/35 dark:bg-black/25 p-4).
 */
const PATH_SESSION_TILE_CLASS =
  'rounded-xl border border-border bg-muted/35 p-4 text-left transition sm:p-4 dark:border-white/10 dark:bg-black/25';

/** Decorative bar heights (0–100) — mirrors “Recent scores” strip, brand red gradient. */
const PATH_BAR_HEIGHTS = [38, 62, 44, 78, 52, 70, 48, 85, 56, 72, 40, 68] as const;

function PathCard({
  icon: Icon,
  title,
  badge,
  description,
  cta,
  variant = 'default',
  onClick,
}: {
  icon: ElementType;
  title: string;
  badge: string;
  description: string;
  cta: string;
  /** Third Sessions-style card: mini trend bars in red. */
  variant?: 'default' | 'bars';
  onClick: () => void;
}) {
  const redIcon = 'text-[var(--sn-red)]';
  const redCta =
    'text-[var(--sn-red)] group-hover:text-red-200 dark:group-hover:text-red-300/95';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        PATH_SESSION_TILE_CLASS,
        'group relative flex min-h-[168px] w-full flex-col sm:min-h-[176px] sm:col-span-2 lg:col-span-1',
        'hover:border-border hover:shadow-md dark:hover:border-white/20',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sn-red)]/45',
      )}
    >
      {variant === 'bars' ? (
        <>
          <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground sm:text-[11px] sm:tracking-[0.12em]">
            <Icon className={cn('h-4 w-4 shrink-0', redIcon)} aria-hidden />
            {badge}
          </p>
          <div className="flex min-h-0 flex-1 flex-col">
            <p className="text-sm font-medium leading-snug text-foreground">{title}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
            <div className="mt-3 flex min-h-[2.75rem] flex-1 flex-col justify-end sm:min-h-[3rem]">
              <div className="flex h-11 items-end gap-0.5 sm:h-12">
                {PATH_BAR_HEIGHTS.map((pct, i) => (
                  <div
                    key={i}
                    className="min-w-[6px] flex-1 rounded-t-sm bg-gradient-to-t from-[var(--sn-red)]/90 to-red-400/85 opacity-95"
                    style={{ height: `${Math.max(16, pct)}%` }}
                    aria-hidden
                  />
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground sm:text-[11px] sm:tracking-[0.12em]">
            {badge}
          </p>
          <div className="mt-3 flex flex-1 min-h-0 items-start gap-3">
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0 sm:h-5 sm:w-5', redIcon)} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug text-foreground">{title}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
            </div>
          </div>
        </>
      )}

      <span
        className={cn(
          'mt-auto inline-flex items-center gap-1.5 border-t border-border/40 pt-3 text-xs font-medium dark:border-white/10',
          redCta,
        )}
      >
        {cta}
        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </span>
    </button>
  );
}
