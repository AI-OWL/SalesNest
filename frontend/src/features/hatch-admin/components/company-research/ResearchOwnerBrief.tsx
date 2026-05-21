'use client';

import { type ElementType, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Brain,
  FileUp,
  Flag,
  LineChart,
  Loader2,
  Megaphone,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_NESTED_INSET_TILE_CLASS,
  HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';

type Brief = Record<string, unknown>;

type ResearchSectionAccent =
  | 'brand'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'amber'
  | 'fuchsia'
  | 'cyan'
  | 'rose';

const RESEARCH_SECTION_STYLES: Record<
  ResearchSectionAccent,
  { heading: string; icon: string; iconWell: string; bullet: string; hairline: string }
> = {
  brand: {
    heading: 'text-[var(--sn-red)]',
    icon: 'text-[var(--sn-red)]',
    iconWell: 'border-[var(--sn-red)]/35 bg-[var(--sn-red-soft)] shadow-sm ring-1 ring-[var(--sn-red)]/10',
    bullet: 'bg-[var(--sn-red)]/90',
    hairline: 'bg-gradient-to-r from-transparent via-[var(--sn-red)]/45 to-transparent dark:via-[var(--sn-red)]/50',
  },
  emerald: {
    heading: 'text-emerald-800 dark:text-emerald-300',
    icon: 'text-emerald-600 dark:text-emerald-400',
    iconWell:
      'border-emerald-500/35 bg-emerald-500/10 shadow-sm ring-1 ring-emerald-600/10 dark:bg-emerald-950/35 dark:ring-emerald-400/15',
    bullet: 'bg-emerald-600 dark:bg-emerald-400',
    hairline: 'bg-gradient-to-r from-transparent via-emerald-500/40 to-transparent dark:via-emerald-400/45',
  },
  sky: {
    heading: 'text-sky-800 dark:text-sky-300',
    icon: 'text-sky-600 dark:text-sky-400',
    iconWell:
      'border-sky-500/35 bg-sky-500/10 shadow-sm ring-1 ring-sky-600/10 dark:bg-sky-950/30 dark:ring-sky-400/15',
    bullet: 'bg-sky-600 dark:text-sky-400',
    hairline: 'bg-gradient-to-r from-transparent via-sky-500/40 to-transparent dark:via-sky-400/45',
  },
  violet: {
    heading: 'text-violet-800 dark:text-violet-300',
    icon: 'text-violet-600 dark:text-violet-400',
    iconWell:
      'border-violet-500/35 bg-violet-500/10 shadow-sm ring-1 ring-violet-600/10 dark:bg-violet-950/35 dark:ring-violet-400/15',
    bullet: 'bg-violet-600 dark:bg-[#a78bfa]',
    hairline: 'bg-gradient-to-r from-transparent via-violet-500/40 to-transparent dark:via-violet-400/45',
  },
  amber: {
    heading: 'text-amber-900 dark:text-amber-300',
    icon: 'text-amber-600 dark:text-amber-400',
    iconWell:
      'border-amber-500/35 bg-amber-500/10 shadow-sm ring-1 ring-amber-600/10 dark:bg-amber-950/28 dark:ring-amber-400/15',
    bullet: 'bg-amber-600 dark:text-amber-400',
    hairline: 'bg-gradient-to-r from-transparent via-amber-500/40 to-transparent dark:via-amber-400/45',
  },
  fuchsia: {
    heading: 'text-fuchsia-900 dark:text-fuchsia-300',
    icon: 'text-fuchsia-600 dark:text-fuchsia-400',
    iconWell:
      'border-fuchsia-500/35 bg-fuchsia-500/10 shadow-sm ring-1 ring-fuchsia-600/10 dark:bg-fuchsia-950/28 dark:ring-fuchsia-400/15',
    bullet: 'bg-fuchsia-600 dark:text-fuchsia-400',
    hairline: 'bg-gradient-to-r from-transparent via-fuchsia-500/40 to-transparent dark:via-fuchsia-400/45',
  },
  cyan: {
    heading: 'text-cyan-800 dark:text-cyan-300',
    icon: 'text-cyan-600 dark:text-cyan-400',
    iconWell:
      'border-cyan-500/35 bg-cyan-500/10 shadow-sm ring-1 ring-cyan-600/10 dark:bg-cyan-950/28 dark:ring-cyan-400/15',
    bullet: 'bg-cyan-600 dark:text-cyan-400',
    hairline: 'bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent dark:via-cyan-400/45',
  },
  rose: {
    heading: 'text-rose-800 dark:text-rose-300',
    icon: 'text-rose-600 dark:text-rose-400',
    iconWell:
      'border-rose-500/35 bg-rose-500/10 shadow-sm ring-1 ring-rose-600/10 dark:bg-rose-950/28 dark:ring-rose-400/15',
    bullet: 'bg-rose-600 dark:text-rose-400',
    hairline: 'bg-gradient-to-r from-transparent via-rose-500/40 to-transparent dark:via-rose-400/45',
  },
};

const RESEARCH_NESTED_ROW = cn(
  HATCH_NESTED_INSET_TILE_CLASS,
  'rounded-xl border-border/70 shadow-sm transition-[box-shadow,background-color,border-color]',
  'hover:border-border hover:bg-muted/30 hover:shadow-md dark:border-white/10 dark:hover:border-white/14 dark:hover:bg-white/[0.04]',
);

const FOCUS_ACCENTS: ResearchSectionAccent[] = ['brand', 'violet', 'amber', 'emerald', 'cyan', 'fuchsia'];

function str(v: unknown) {
  return typeof v === 'string' ? v : v != null ? JSON.stringify(v) : '';
}

function arrStr(v: unknown): string[] {
  return Array.isArray(v) ? (v as string[]) : [];
}

function arrObj(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
}

function brainObj(brief: Brief): Record<string, unknown> {
  const b = brief.senior_sales_analyst_brain;
  return b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {};
}

function marketingObj(brief: Brief): Record<string, unknown> {
  const m = brief.marketing_strategy_deep_dive;
  return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
}

type ResearchCardSurface = 'default' | 'courseInner';

function ResearchCard({
  title,
  icon: Icon,
  accent = 'brand',
  surface = 'default',
  children,
}: {
  title: string;
  icon: ElementType;
  accent?: ResearchSectionAccent;
  surface?: ResearchCardSurface;
  children: React.ReactNode;
}) {
  const s = RESEARCH_SECTION_STYLES[accent];
  const surfaceClass =
    surface === 'courseInner'
      ? cn(HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS, 'rounded-2xl')
      : HATCH_DEEP_PANEL_CLASS;

  return (
    <section
      className={cn(
        'relative z-0 overflow-hidden',
        surfaceClass,
        'ring-1 ring-black/[0.03] transition-shadow hover:shadow-md dark:ring-white/[0.05]',
      )}
    >
      <div className={cn('pointer-events-none absolute inset-x-0 top-0 h-px', s.hairline)} aria-hidden />
      <div className="border-b border-border/50 px-5 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <h3
          className={cn(
            'flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.12em]',
            s.heading,
          )}
        >
          <span
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
              s.iconWell,
            )}
          >
            <Icon className={cn('h-4 w-4', s.icon)} aria-hidden />
          </span>
          <span className="min-w-0 leading-snug">{title}</span>
        </h3>
      </div>
      <div className="px-5 py-5 sm:px-6 sm:py-6">{children}</div>
    </section>
  );
}

function FocusChips({ brief }: { brief: Brief }) {
  const chips = useMemo(() => {
    const out: { label: string; accent: ResearchSectionAccent; text: string }[] = [];
    const roadmap = arrObj(brief.improvement_roadmap);
    for (const row of roadmap) {
      const p = Number(row.priority);
      if (p <= 2 && row.initiative) {
        out.push({
          label: `Priority ${row.priority}`,
          accent: FOCUS_ACCENTS[out.length % FOCUS_ACCENTS.length],
          text: str(row.initiative),
        });
      }
      if (out.length >= 6) break;
    }
    for (const g of arrStr(brief.gaps_and_weaknesses)) {
      if (out.length >= 8) break;
      out.push({
        label: 'Gap',
        accent: FOCUS_ACCENTS[out.length % FOCUS_ACCENTS.length],
        text: g,
      });
    }
    return out.slice(0, 8);
  }, [brief]);

  if (!chips.length) return null;

  return (
    <div
      className={cn(
        'rounded-2xl border border-border/70 p-4 sm:p-5',
        'bg-gradient-to-br from-violet-500/[0.07] via-card to-[var(--sn-red)]/[0.06]',
        'dark:border-white/[0.08] dark:from-violet-500/10 dark:via-[hsl(224_30%_12%)] dark:to-[hsl(224_32%_10%)]',
        'shadow-sm ring-1 ring-inset ring-white/10 dark:ring-white/[0.06]',
      )}
    >
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-violet-800 dark:text-violet-200/90">
        Instant focus — what matters first
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {chips.map((c, i) => {
          const s = RESEARCH_SECTION_STYLES[c.accent];
          return (
            <div
              key={`${c.label}-${i}`}
              className={cn(
                'max-w-full rounded-xl border px-3 py-2 text-left text-xs leading-snug shadow-sm',
                s.iconWell,
                'border-opacity-60',
              )}
            >
              <span className={cn('font-bold', s.heading)}>{c.label}</span>
              <span className="mt-0.5 block text-foreground/90">{c.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export type ResearchContextMeta = {
  files: { name?: string; chars?: number; added_at?: string }[];
  updated_at?: string | null;
  total_chars: number;
};

export function ResearchOwnerBrief({
  brief,
  companyId,
  contextMeta,
  uploadBusy,
  onUploadFile,
  onClearContext,
}: {
  brief: Brief;
  companyId: string;
  contextMeta: ResearchContextMeta | null;
  uploadBusy: boolean;
  onUploadFile: (file: File) => void | Promise<void>;
  onClearContext: () => void | Promise<void>;
}) {
  const sb = brainObj(brief);
  const mk = marketingObj(brief);

  return (
    <div className="space-y-6 sm:space-y-7">
      <FocusChips brief={brief} />

      <Tabs defaultValue="overview" className="w-full space-y-6">
        <TabsList className="grid h-auto min-h-[3.25rem] w-full grid-cols-2 gap-2 p-1.5 lg:grid-cols-4">
          <TabsTrigger value="overview" className="rounded-lg py-2.5 text-xs sm:text-sm">
            Overview
          </TabsTrigger>
          <TabsTrigger value="sales-brain" className="rounded-lg py-2.5 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Brain className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Sales analyst
            </span>
          </TabsTrigger>
          <TabsTrigger value="marketing" className="rounded-lg py-2.5 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Megaphone className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Marketing lab
            </span>
          </TabsTrigger>
          <TabsTrigger value="documents" className="rounded-lg py-2.5 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <FileUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Your docs
            </span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-0 space-y-6 outline-none">
          <section
            className={cn(
              'relative z-0 overflow-hidden',
              HATCH_DEEP_PANEL_CLASS,
              'ring-1 ring-black/[0.03] dark:ring-white/[0.05]',
            )}
          >
            <div
              className={cn(
                'pointer-events-none absolute inset-x-0 top-0 h-px',
                RESEARCH_SECTION_STYLES.sky.hairline,
              )}
              aria-hidden
            />
            <div className="border-b border-border/60 px-6 py-6 sm:px-8 sm:py-7">
              <div className="flex items-start gap-4">
                <div
                  className={cn(
                    'mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border p-2.5',
                    RESEARCH_SECTION_STYLES.sky.iconWell,
                  )}
                >
                  <Sparkles className={cn('h-5 w-5', RESEARCH_SECTION_STYLES.sky.icon)} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-sky-800 dark:text-sky-300/90">
                    Executive summary
                  </p>
                  <h2 className="mt-1.5 text-xl font-bold leading-snug tracking-tight text-foreground sm:text-2xl">
                    {str(brief.executive_headline)}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-[15px] sm:leading-relaxed">
                    {str(brief.owner_summary)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {str(brief.document_grounding_note).length > 0 ? (
            <ResearchCard title="How your uploads shaped this analysis" icon={FileUp} accent="violet" surface="courseInner">
              <p className="text-sm leading-relaxed text-foreground/90">{str(brief.document_grounding_note)}</p>
            </ResearchCard>
          ) : null}

          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Products & momentum" icon={LineChart} accent="emerald" surface="courseInner">
              <ul className="space-y-3">
                {arrObj(brief.products_pipeline).map((row, i) => (
                  <li key={i} className={cn(RESEARCH_NESTED_ROW, 'p-3.5')}>
                    <p className="text-sm font-semibold text-foreground">{str(row.name)}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {str(row.role_in_lineup)} · {str(row.demand_signal)}
                    </p>
                    {row.watchouts != null && (
                      <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                        <span>{str(row.watchouts)}</span>
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </ResearchCard>

            <ResearchCard title="Local market & showroom" icon={Target} accent="sky" surface="courseInner">
              <p className="text-sm leading-relaxed text-foreground/90">{str(brief.local_market_and_showroom)}</p>
            </ResearchCard>
          </div>

          <ResearchCard title="Marketing at a glance" icon={ArrowUpRight} accent="fuchsia" surface="courseInner">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.marketing_playbook)}</p>
          </ResearchCard>

          <ResearchCard title="Financial snapshot" icon={TrendingUp} accent="violet" surface="courseInner">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.financial_snapshot)}</p>
          </ResearchCard>

          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Competitive landscape" icon={TrendingUp} accent="cyan">
              <ul className="space-y-2">
                {arrStr(brief.competitive_landscape).map((x) => (
                  <li
                    key={x}
                    className={cn(RESEARCH_NESTED_ROW, 'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground/90')}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                        RESEARCH_SECTION_STYLES.cyan.bullet,
                      )}
                    />
                    <span className="min-w-0 leading-relaxed">{x}</span>
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="Gaps & weaknesses" icon={AlertTriangle} accent="amber">
              <ul className="space-y-2">
                {arrStr(brief.gaps_and_weaknesses).map((x) => (
                  <li
                    key={x}
                    className={cn(RESEARCH_NESTED_ROW, 'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground/90')}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                        RESEARCH_SECTION_STYLES.amber.bullet,
                      )}
                    />
                    <span className="min-w-0 leading-relaxed">{x}</span>
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          <ResearchCard title="Improvement roadmap" icon={Flag} accent="violet">
            <div className="space-y-3">
              {arrObj(brief.improvement_roadmap).map((row, i) => (
                <div
                  key={i}
                  className={cn(RESEARCH_NESTED_ROW, 'flex flex-wrap items-start justify-between gap-3 p-4 sm:p-4')}
                >
                  <div className="min-w-0">
                    <span className="mb-2 inline-flex rounded-md border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-violet-900 shadow-sm dark:border-violet-400/40 dark:bg-violet-950/50 dark:text-violet-100">
                      P{str(row.priority)}
                    </span>
                    <p className="text-sm font-semibold text-foreground">{str(row.initiative)}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{str(row.rationale)}</p>
                  </div>
                  <p className="max-w-xs text-right text-xs leading-relaxed text-muted-foreground">{str(row.expected_impact)}</p>
                </div>
              ))}
            </div>
          </ResearchCard>

          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Risks" icon={AlertTriangle} accent="rose">
              <ul className="space-y-2">
                {arrStr(brief.risks).map((x) => (
                  <li
                    key={x}
                    className={cn(RESEARCH_NESTED_ROW, 'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground/90')}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                        RESEARCH_SECTION_STYLES.rose.bullet,
                      )}
                    />
                    <span className="min-w-0 leading-relaxed">{x}</span>
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="KPI scorecard" icon={TrendingUp} accent="emerald">
              <ul className="space-y-2">
                {arrObj(brief.kpi_scorecard).map((row, i) => (
                  <li key={i} className={cn(RESEARCH_NESTED_ROW, 'px-3 py-2.5')}>
                    <span className="text-sm font-semibold text-foreground">{str(row.metric)}</span>
                    <span className="text-sm text-muted-foreground"> — {str(row.target_range)}</span>
                    <p className="mt-0.5 text-xs text-muted-foreground">{str(row.why_it_matters)}</p>
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          <ResearchCard title="Deals to win — next 90 days" icon={Flag} accent="violet">
            <ul className="space-y-2.5">
              {arrStr(brief.deals_to_win_next_90_days).map((x) => (
                <li
                  key={x}
                  className={cn(RESEARCH_NESTED_ROW, 'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground')}
                >
                  <span
                    className={cn(
                      'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                      RESEARCH_SECTION_STYLES.violet.bullet,
                    )}
                  />
                  <span className="min-w-0 leading-relaxed">{x}</span>
                </li>
              ))}
            </ul>
          </ResearchCard>

          <p className="text-right text-xs text-muted-foreground">Brief generated: {str(brief.generated_at)}</p>
        </TabsContent>

        <TabsContent value="sales-brain" className="mt-0 space-y-6 outline-none">
          <ResearchCard title="Floor playbook — this month" icon={Users} accent="brand" surface="courseInner">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(brief.sales_team_local_playbook)}</p>
          </ResearchCard>

          {arrStr(brief.local_competitor_watchlist).length > 0 ? (
            <ResearchCard title="Local competitor watchlist" icon={AlertTriangle} accent="amber" surface="courseInner">
              <ul className="space-y-2">
                {arrStr(brief.local_competitor_watchlist).map((x) => (
                  <li
                    key={x}
                    className={cn(
                      RESEARCH_NESTED_ROW,
                      'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground/90',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full',
                        RESEARCH_SECTION_STYLES.amber.bullet,
                      )}
                    />
                    <span className="min-w-0 leading-relaxed">{x}</span>
                  </li>
                ))}
              </ul>
            </ResearchCard>
          ) : null}

          <div
            className={cn(
              'relative overflow-hidden rounded-2xl border border-border/70 p-5 sm:p-6',
              'bg-gradient-to-b from-violet-500/[0.08] to-card dark:from-violet-500/12 dark:to-[hsl(224_32%_11%)]',
              'shadow-sm ring-1 ring-inset ring-white/10 dark:ring-white/[0.07]',
            )}
          >
            <div className="mb-4 flex items-center gap-2">
              <Brain className="h-6 w-6 text-violet-500 dark:text-violet-300" aria-hidden />
              <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-violet-900 dark:text-violet-100">
                Senior sales analyst brain
              </h3>
            </div>
            {str(sb.strategic_thesis) ? (
              <p className="text-base font-semibold leading-snug text-foreground">{str(sb.strategic_thesis)}</p>
            ) : null}
            {str(sb.end_to_end_deal_motion) ? (
              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">End-to-end deal motion</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(sb.end_to_end_deal_motion)}</p>
              </div>
            ) : null}
            {arrStr(sb.sales_team_must_master).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300/90">
                  What the team must master
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(sb.sales_team_must_master).map((x) => (
                    <li
                      key={x}
                      className={cn(
                        RESEARCH_NESTED_ROW,
                        'border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 text-sm dark:bg-emerald-950/20',
                      )}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {arrStr(sb.training_and_coaching_plan).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-sky-800 dark:text-sky-300/90">
                  Training & coaching
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(sb.training_and_coaching_plan).map((x) => (
                    <li
                      key={x}
                      className={cn(RESEARCH_NESTED_ROW, 'border-sky-500/20 bg-sky-500/[0.06] px-3 py-2 text-sm dark:bg-sky-950/25')}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {arrStr(sb.manager_enablement).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200/90">
                  Manager enablement
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(sb.manager_enablement).map((x) => (
                    <li
                      key={x}
                      className={cn(RESEARCH_NESTED_ROW, 'border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-sm dark:bg-amber-950/20')}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {str(sb.negotiation_and_deal_desk) ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-fuchsia-800 dark:text-fuchsia-200/90">
                  Negotiation & deal desk
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(sb.negotiation_and_deal_desk)}</p>
              </div>
            ) : null}
            {arrStr(sb.business_acceleration_levers).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-cyan-800 dark:text-cyan-200/90">
                  Business acceleration
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(sb.business_acceleration_levers).map((x) => (
                    <li
                      key={x}
                      className={cn(RESEARCH_NESTED_ROW, 'border-cyan-500/20 bg-cyan-500/[0.06] px-3 py-2 text-sm dark:bg-cyan-950/25')}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {!str(sb.strategic_thesis) && !str(sb.end_to_end_deal_motion) ? (
              <p className="text-sm text-muted-foreground">
                Regenerate the Hatch brief to populate the senior analyst layer (requires latest backend).
              </p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="marketing" className="mt-0 space-y-6 outline-none">
          <ResearchCard title="Marketing playbook (summary)" icon={Megaphone} accent="fuchsia" surface="courseInner">
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(brief.marketing_playbook)}</p>
          </ResearchCard>

          <div
            className={cn(
              'relative overflow-hidden rounded-2xl border border-fuchsia-500/25 p-5 sm:p-6',
              'bg-gradient-to-br from-fuchsia-500/[0.09] via-card to-violet-500/[0.07]',
              'dark:from-fuchsia-500/14 dark:via-[hsl(224_30%_12%)] dark:to-violet-500/10',
              'shadow-sm ring-1 ring-inset ring-white/10',
            )}
          >
            <h3 className="text-sm font-bold uppercase tracking-[0.12em] text-fuchsia-900 dark:text-fuchsia-100">
              Marketing strategy — deep dive
            </h3>
            {str(mk.brand_positioning) ? (
              <div className="mt-4">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Brand & positioning</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(mk.brand_positioning)}</p>
              </div>
            ) : null}
            {arrStr(mk.channel_mix).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-violet-800 dark:text-violet-200/90">
                  Channel mix
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(mk.channel_mix).map((x) => (
                    <li key={x} className={cn(RESEARCH_NESTED_ROW, 'px-3 py-2 text-sm')}>
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {arrStr(mk.campaign_and_creative_themes).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200/90">
                  Campaigns & creative
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(mk.campaign_and_creative_themes).map((x) => (
                    <li
                      key={x}
                      className={cn(RESEARCH_NESTED_ROW, 'border-amber-500/15 bg-amber-500/[0.05] px-3 py-2 text-sm dark:bg-amber-950/15')}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {arrStr(mk.content_and_social_plays).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-200/90">
                  Content & social
                </p>
                <ul className="mt-2 space-y-2">
                  {arrStr(mk.content_and_social_plays).map((x) => (
                    <li
                      key={x}
                      className={cn(RESEARCH_NESTED_ROW, 'border-emerald-500/15 bg-emerald-500/[0.05] px-3 py-2 text-sm dark:bg-emerald-950/20')}
                    >
                      {x}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {str(mk.measurement_and_experimentation) ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-sky-800 dark:text-sky-200/90">
                  Measurement & experiments
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                  {str(mk.measurement_and_experimentation)}
                </p>
              </div>
            ) : null}
            {arrStr(mk.ninety_day_marketing_calendar).length > 0 ? (
              <div className="mt-5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-rose-800 dark:text-rose-200/90">
                  90-day marketing calendar
                </p>
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground/90">
                  {arrStr(mk.ninety_day_marketing_calendar).map((x) => (
                    <li key={x} className={cn(RESEARCH_NESTED_ROW, 'px-3 py-2')}>
                      {x}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            {!str(mk.brand_positioning) && !arrStr(mk.channel_mix).length ? (
              <p className="mt-4 text-sm text-muted-foreground">
                Regenerate the Hatch brief to populate the marketing deep dive (requires latest backend).
              </p>
            ) : null}
          </div>
        </TabsContent>

        <TabsContent value="documents" className="mt-0 space-y-4 outline-none">
          <div
            className={cn(
              HATCH_DEEP_PANEL_CLASS,
              'ring-1 ring-black/[0.03] dark:ring-white/[0.05]',
              'p-5 sm:p-6',
            )}
          >
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <FileUp className="h-5 w-5 text-primary" aria-hidden />
              Ground truth from your files
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Upload PDF or DOCX decks, product sheets, finance excerpts, or positioning notes. We extract full text and
              fold it into the next <strong className="text-foreground">Hatch research brief</strong> so recommendations match
              your real story — not only public market intel.
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              Target: <code className="rounded bg-muted px-1 font-mono text-[11px]">{companyId}</code>
              {contextMeta && contextMeta.total_chars > 0 ? (
                <span className="ml-2 text-foreground/80">
                  · {contextMeta.total_chars.toLocaleString()} characters indexed
                </span>
              ) : null}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-primary/35 bg-primary/[0.04] px-4 py-3 text-sm font-medium text-foreground transition hover:bg-primary/10">
                <input
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  disabled={uploadBusy}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void onUploadFile(f);
                  }}
                />
                {uploadBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                {uploadBusy ? 'Uploading…' : 'Choose PDF or DOCX'}
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-xl"
                disabled={uploadBusy || !contextMeta?.total_chars}
                onClick={() => void onClearContext()}
              >
                <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                Clear context
              </Button>
            </div>

            {contextMeta && contextMeta.files.length > 0 ? (
              <ul className="mt-4 space-y-2 text-sm">
                {contextMeta.files.map((f, i) => (
                  <li
                    key={`${f.name}-${i}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-muted/20 px-3 py-2 dark:bg-white/[0.03]"
                  >
                    <span className="font-medium text-foreground">{f.name ?? 'file'}</span>
                    <span className="text-xs text-muted-foreground">
                      {f.chars != null ? `${f.chars.toLocaleString()} chars` : ''}
                      {f.added_at ? ` · ${f.added_at.slice(0, 10)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">No documents indexed for this research target yet.</p>
            )}

            <div
              className={cn(
                'mt-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-950',
                'dark:border-amber-400/25 dark:bg-amber-950/25 dark:text-amber-50',
              )}
            >
              After uploading or clearing, use <strong>Regenerate Hatch brief</strong> in the page header so the model
              re-synthesizes with your documents.
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
