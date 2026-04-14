'use client';

import { useCallback, useEffect, useState, type ElementType } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, Target, TrendingUp, AlertTriangle, LineChart, ArrowUpRight, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_NESTED_INSET_TILE_CLASS,
  HATCH_TRAINING_PROGRAM_INNER_CARD_CLASS,
  TRAINING_HUB_SCENARIO_CTA_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';

const COMPANY_ID = 'kia';

type Brief = Record<string, unknown>;

/** Match SalesNest home dashboard — distinct hue per section. */
type ResearchSectionAccent = 'brand' | 'emerald' | 'sky' | 'violet' | 'amber' | 'fuchsia' | 'cyan' | 'rose';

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
    bullet: 'bg-sky-600 dark:bg-sky-400',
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
    bullet: 'bg-amber-600 dark:bg-amber-400',
    hairline: 'bg-gradient-to-r from-transparent via-amber-500/40 to-transparent dark:via-amber-400/45',
  },
  fuchsia: {
    heading: 'text-fuchsia-900 dark:text-fuchsia-300',
    icon: 'text-fuchsia-600 dark:text-fuchsia-400',
    iconWell:
      'border-fuchsia-500/35 bg-fuchsia-500/10 shadow-sm ring-1 ring-fuchsia-600/10 dark:bg-fuchsia-950/28 dark:ring-fuchsia-400/15',
    bullet: 'bg-fuchsia-600 dark:bg-fuchsia-400',
    hairline: 'bg-gradient-to-r from-transparent via-fuchsia-500/40 to-transparent dark:via-fuchsia-400/45',
  },
  cyan: {
    heading: 'text-cyan-800 dark:text-cyan-300',
    icon: 'text-cyan-600 dark:text-cyan-400',
    iconWell:
      'border-cyan-500/35 bg-cyan-500/10 shadow-sm ring-1 ring-cyan-600/10 dark:bg-cyan-950/28 dark:ring-cyan-400/15',
    bullet: 'bg-cyan-600 dark:bg-cyan-400',
    hairline: 'bg-gradient-to-r from-transparent via-cyan-500/40 to-transparent dark:via-cyan-400/45',
  },
  rose: {
    heading: 'text-rose-800 dark:text-rose-300',
    icon: 'text-rose-600 dark:text-rose-400',
    iconWell:
      'border-rose-500/35 bg-rose-500/10 shadow-sm ring-1 ring-rose-600/10 dark:bg-rose-950/28 dark:ring-rose-400/15',
    bullet: 'bg-rose-600 dark:bg-rose-400',
    hairline: 'bg-gradient-to-r from-transparent via-rose-500/40 to-transparent dark:via-rose-400/45',
  },
};

/** Nested rows inside research cards — calmer slab with hover lift. */
const RESEARCH_NESTED_ROW = cn(
  HATCH_NESTED_INSET_TILE_CLASS,
  'rounded-xl border-border/70 shadow-sm transition-[box-shadow,background-color,border-color]',
  'hover:border-border hover:bg-muted/30 hover:shadow-md dark:border-white/10 dark:hover:border-white/14 dark:hover:bg-white/[0.04]',
);

export default function CompanyResearchPage() {
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    const res = await authFetch<Record<string, unknown>>(`/api/hatch/admin/company-intelligence/${COMPANY_ID}`);
    if (res.status === 404) { setReport(null); return; }
    if (res.error || !res.data) { setError(res.error || 'Failed to load intelligence'); setReport(null); return; }
    setReport(res.data);
  }, []);

  const loadBrief = useCallback(async () => {
    const res = await authFetch<{ brief?: Brief }>(`/api/hatch/admin/company-intelligence/research-brief/${COMPANY_ID}`);
    if (res.status === 404) { setBrief(null); return; }
    if (res.data?.brief) setBrief(res.data.brief);
  }, []);

  const initialLoad = useCallback(async () => {
    setLoading(true); setError(null);
    await loadReport(); await loadBrief();
    setLoading(false);
  }, [loadReport, loadBrief]);

  useEffect(() => { void initialLoad(); }, [initialLoad]);

  const generateBrief = async (force: boolean) => {
    setGenerating(true); setError(null);
    const res = await authFetch<{ brief?: Brief; status?: string }>('/api/hatch/admin/company-intelligence/research-brief', {
      method: 'POST',
      body: JSON.stringify({ company_id: COMPANY_ID, force_refresh: force }),
    });
    if (res.error || !res.data?.brief) {
      setError(res.error || 'Could not generate research brief. Ensure company intelligence exists.');
      setGenerating(false); return;
    }
    setBrief(res.data.brief); setGenerating(false);
  };

  const str = (v: unknown) => (typeof v === 'string' ? v : v != null ? JSON.stringify(v) : '');
  const arrObj = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  const arrStr = (v: unknown): string[] => Array.isArray(v) ? (v as string[]) : [];

  return (
    <HatchLeadLibraryPageChrome>
      <HatchPageHeader
        badge="KIA · AI brief"
        badgeIcon={<Sparkles className="h-3 w-3" />}
        title="Company research"
        description="One place for products, demand, finances, marketing, gaps, and priorities — synthesized from live intelligence and your org context."
        backHref="/hatch/dashboard"
        backLabel="Back to Hatch dashboard"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" className="rounded-xl border-border text-muted-foreground hover:bg-muted hover:text-foreground" asChild>
              <Link href="/hatch/admin/company-intelligence">Charts & raw data</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={generating || !report}
              onClick={() => void generateBrief(true)}
              className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'min-h-9 px-4 py-2 text-xs sm:text-sm')}
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="ml-2">Regenerate AI brief</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div
          className="rounded-2xl border border-destructive/25 bg-card px-4 py-3 text-sm text-destructive shadow-sm"
          style={{ background: 'var(--sn-danger-soft)', borderColor: 'var(--sn-danger-border)' }}
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {!loading && !report && (
        <div className={cn('relative z-0 p-8 text-center', HATCH_DEEP_PANEL_CLASS, 'ring-1 ring-black/[0.03] dark:ring-white/[0.05]')}>
          <p className="text-muted-foreground">No company intelligence yet. Generate it from the admin hub, then return here for the owner brief.</p>
          <Button
            type="button"
            className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'mt-4 min-h-9 px-4 py-2 text-xs sm:text-sm')}
            asChild
          >
            <Link href="/hatch/admin/company-intelligence">Open company intelligence</Link>
          </Button>
        </div>
      )}

      {!loading && report && !brief && (
        <div className={cn('relative z-0 overflow-hidden p-10 text-center', HATCH_DEEP_PANEL_CLASS, 'ring-1 ring-black/[0.03] dark:ring-white/[0.05]')}>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--sn-red-border)]/40 bg-[var(--sn-red-soft)] shadow-sm ring-1 ring-[var(--sn-red)]/10">
            <Sparkles className="h-7 w-7 text-[var(--sn-red)]" />
          </div>
          <p className="text-lg font-bold text-foreground">Generate your owner brief</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            We&apos;ll combine the cached KIA intelligence snapshot with your Company DNA into a structured GM-ready analysis.
          </p>
          <Button
            type="button"
            className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'mt-6 min-h-10 px-5 py-2.5 text-sm')}
            disabled={generating}
            onClick={() => void generateBrief(false)}
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span className="ml-2">Generate AI research brief</span>
          </Button>
        </div>
      )}

      {brief && (
        <div className="space-y-6 sm:space-y-7">
          {/* Executive headline */}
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

          {/* Products + Local market */}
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

          {/* Marketing + Financial */}
          <ResearchCard title="Marketing playbook" icon={ArrowUpRight} accent="fuchsia">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.marketing_playbook)}</p>
          </ResearchCard>

          <ResearchCard title="Financial snapshot" icon={TrendingUp} accent="violet">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.financial_snapshot)}</p>
          </ResearchCard>

          {/* Competitive + Gaps */}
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

          {/* Improvement roadmap — purple accent only here */}
          <ResearchCard title="Improvement roadmap" icon={Flag} accent="violet">
            <div className="space-y-3">
              {arrObj(brief.improvement_roadmap).map((row, i) => (
                <div
                  key={i}
                  className={cn(
                    RESEARCH_NESTED_ROW,
                    'flex flex-wrap items-start justify-between gap-3 p-4 sm:p-4',
                  )}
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

          {/* Risks + KPI */}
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
                    <p className="text-xs text-muted-foreground mt-0.5">{str(row.why_it_matters)}</p>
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
                  className={cn(
                    RESEARCH_NESTED_ROW,
                    'flex items-start gap-3 px-3 py-2.5 text-sm text-foreground',
                  )}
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
        </div>
      )}
    </HatchLeadLibraryPageChrome>
  );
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
  /** Course hub build tiles — deeper slate slab in dark mode, zinc lift in light. */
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