'use client';

import { useCallback, useEffect, useState, type ElementType } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, Target, TrendingUp, AlertTriangle, LineChart, ArrowUpRight, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_NESTED_INSET_TILE_CLASS,
  TRAINING_HUB_SCENARIO_CTA_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';

const COMPANY_ID = 'kia';

type Brief = Record<string, unknown>;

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
        <div className={cn('relative z-0 p-8 text-center', HATCH_DEEP_PANEL_CLASS)}>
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
        <div className={cn('relative z-0 overflow-hidden p-10 text-center', HATCH_DEEP_PANEL_CLASS)}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.2] dark:opacity-[0.26]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <Sparkles className="relative mx-auto mb-3 h-10 w-10 text-[var(--sn-red)]" />
          <p className="relative text-lg font-bold text-foreground">Generate your owner brief</p>
          <p className="relative mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
            We&apos;ll combine the cached KIA intelligence snapshot with your Company DNA into a structured GM-ready analysis.
          </p>
          <Button
            type="button"
            className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'relative mt-6 min-h-10 px-5 py-2.5 text-sm')}
            disabled={generating}
            onClick={() => void generateBrief(false)}
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span className="ml-2">Generate AI research brief</span>
          </Button>
        </div>
      )}

      {brief && (
        <div className="space-y-5 sm:space-y-6">
          {/* Executive headline */}
          <section className={cn('relative z-0 overflow-hidden', HATCH_DEEP_PANEL_CLASS)}>
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.24]"
              style={HATCH_HUB_AMBIENT_STYLE}
              aria-hidden
            />
            <div className="relative border-b border-border/60 px-6 py-5">
              <div className="flex items-start gap-3">
                <div className="mt-1 shrink-0 rounded-lg border border-[var(--sn-red)]/30 bg-[var(--sn-red-soft)] p-2">
                  <Sparkles className="h-4 w-4 text-[var(--sn-red)]" />
                </div>
                <div>
                  <h2 className="text-xl font-bold leading-snug text-foreground">{str(brief.executive_headline)}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{str(brief.owner_summary)}</p>
                </div>
              </div>
            </div>
          </section>

          {/* Products + Local market */}
          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Products & momentum" icon={LineChart} iconColor="var(--sn-red)">
              <ul className="space-y-3">
                {arrObj(brief.products_pipeline).map((row, i) => (
                  <li key={i} className={cn(HATCH_NESTED_INSET_TILE_CLASS, 'p-3')}>
                    <p className="font-semibold text-foreground text-sm">{str(row.name)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{str(row.role_in_lineup)} · {str(row.demand_signal)}</p>
                    {row.watchouts != null && (
                      <p className="mt-1.5 text-xs font-medium" style={{ color: '#f59e0b' }}>⚠ {str(row.watchouts)}</p>
                    )}
                  </li>
                ))}
              </ul>
            </ResearchCard>

            <ResearchCard title="Local market & showroom" icon={Target} iconColor="var(--sn-red)">
              <p className="text-sm leading-relaxed text-foreground/90">{str(brief.local_market_and_showroom)}</p>
            </ResearchCard>
          </div>

          {/* Marketing + Financial */}
          <ResearchCard title="Marketing playbook" icon={ArrowUpRight} iconColor="var(--sn-red)">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.marketing_playbook)}</p>
          </ResearchCard>

          <ResearchCard title="Financial snapshot" icon={TrendingUp} iconColor="var(--sn-red)">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.financial_snapshot)}</p>
          </ResearchCard>

          {/* Competitive + Gaps */}
          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Competitive landscape" icon={TrendingUp} iconColor="var(--sn-red)">
              <ul className="space-y-2">
                {arrStr(brief.competitive_landscape).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sn-red)]/90" />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="Gaps & weaknesses" icon={AlertTriangle} iconColor="var(--sn-red)">
              <ul className="space-y-2">
                {arrStr(brief.gaps_and_weaknesses).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sn-red)]/85" />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          {/* Improvement roadmap — purple accent only here */}
          <ResearchCard
            title="Improvement roadmap"
            icon={Flag}
            iconColor="#a78bfa"
            headingAccent="violet"
          >
            <div className="space-y-3">
              {arrObj(brief.improvement_roadmap).map((row, i) => (
                <div
                  key={i}
                  className={cn(
                    'flex flex-wrap items-start justify-between gap-3 p-4',
                    HATCH_NESTED_INSET_TILE_CLASS,
                  )}
                >
                  <div>
                    <span className="mb-1 inline-block rounded-md border border-violet-600/35 bg-violet-100/90 px-2 py-0.5 text-xs font-bold text-violet-900 dark:border-violet-400/50 dark:bg-violet-950 dark:text-violet-100">
                      P{str(row.priority)}
                    </span>
                    <p className="font-semibold text-foreground text-sm">{str(row.initiative)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{str(row.rationale)}</p>
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xs text-right">{str(row.expected_impact)}</p>
                </div>
              ))}
            </div>
          </ResearchCard>

          {/* Risks + KPI */}
          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Risks" icon={AlertTriangle} iconColor="var(--sn-red)">
              <ul className="space-y-2">
                {arrStr(brief.risks).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sn-red)]/90" />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="KPI scorecard" icon={TrendingUp} iconColor="var(--sn-red)">
              <ul className="space-y-2">
                {arrObj(brief.kpi_scorecard).map((row, i) => (
                  <li key={i} className={cn(HATCH_NESTED_INSET_TILE_CLASS, 'px-3 py-2')}>
                    <span className="text-sm font-semibold text-foreground">{str(row.metric)}</span>
                    <span className="text-sm text-muted-foreground"> — {str(row.target_range)}</span>
                    <p className="text-xs text-muted-foreground mt-0.5">{str(row.why_it_matters)}</p>
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          {/* Deals to win — purple accent only here */}
          <section className={cn('relative z-0 overflow-hidden p-5', HATCH_DEEP_PANEL_CLASS)}>
            <div
              className="pointer-events-none absolute inset-0 opacity-[0.16] dark:opacity-[0.22]"
              style={HATCH_HUB_AMBIENT_STYLE}
              aria-hidden
            />
            <h3 className="relative mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-violet-800 dark:text-violet-300">
              Deals to win — next 90 days
            </h3>
            <ul className="relative space-y-2">
              {arrStr(brief.deals_to_win_next_90_days).map((x) => (
                <li key={x} className="flex items-start gap-2 text-sm text-foreground">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-600 dark:bg-[#a78bfa]/90" />
                  {x}
                </li>
              ))}
            </ul>
          </section>

          <p className="text-right text-xs text-muted-foreground">Brief generated: {str(brief.generated_at)}</p>
        </div>
      )}
    </HatchLeadLibraryPageChrome>
  );
}

function ResearchCard({
  title,
  icon: Icon,
  iconColor,
  headingAccent = 'red',
  children,
}: {
  title: string;
  icon: ElementType;
  iconColor: string;
  headingAccent?: 'red' | 'violet';
  children: React.ReactNode;
}) {
  const violetHeading = headingAccent === 'violet';
  return (
    <section className={cn('relative z-0 overflow-hidden p-5 sm:p-6', HATCH_DEEP_PANEL_CLASS)}>
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.12] dark:opacity-[0.18]"
        style={HATCH_HUB_AMBIENT_STYLE}
        aria-hidden
      />
      <h3
        className={cn(
          'relative mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em]',
          violetHeading ? 'text-violet-800 dark:text-violet-300' : 'text-[var(--sn-red)]',
        )}
      >
        <Icon className="h-3.5 w-3.5" style={{ color: iconColor }} />
        {title}
      </h3>
      <div className="relative">{children}</div>
    </section>
  );
}