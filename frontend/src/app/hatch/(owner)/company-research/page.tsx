'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, Target, TrendingUp, AlertTriangle, LineChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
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
    if (res.status === 404) {
      setReport(null);
      return;
    }
    if (res.error || !res.data) {
      setError(res.error || 'Failed to load intelligence');
      setReport(null);
      return;
    }
    setReport(res.data);
  }, []);

  const loadBrief = useCallback(async () => {
    const res = await authFetch<{ brief?: Brief }>(
      `/api/hatch/admin/company-intelligence/research-brief/${COMPANY_ID}`
    );
    if (res.status === 404) {
      setBrief(null);
      return;
    }
    if (res.data?.brief) setBrief(res.data.brief);
  }, []);

  const initialLoad = useCallback(async () => {
    setLoading(true);
    setError(null);
    await loadReport();
    await loadBrief();
    setLoading(false);
  }, [loadReport, loadBrief]);

  useEffect(() => {
    void initialLoad();
  }, [initialLoad]);

  const generateBrief = async (force: boolean) => {
    setGenerating(true);
    setError(null);
    const res = await authFetch<{ brief?: Brief; status?: string }>(
      '/api/hatch/admin/company-intelligence/research-brief',
      {
        method: 'POST',
        body: JSON.stringify({ company_id: COMPANY_ID, force_refresh: force }),
      }
    );
    if (res.error || !res.data?.brief) {
      setError(res.error || 'Could not generate research brief. Ensure company intelligence exists.');
      setGenerating(false);
      return;
    }
    setBrief(res.data.brief);
    setGenerating(false);
  };

  const str = (v: unknown) => (typeof v === 'string' ? v : v != null ? JSON.stringify(v) : '');

  const arrObj = (v: unknown): Record<string, unknown>[] =>
    Array.isArray(v) ? (v as Record<string, unknown>[]) : [];

  const arrStr = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);

  return (
    <div className="relative mx-auto max-w-5xl space-y-8 pb-16">
      <HatchPageHeader
        title="Company research — KIA"
        description="One place for products, demand, finances, marketing, gaps, and priorities — synthesized from live intelligence + your org context."
        backHref="/hatch/dashboard"
        backLabel="Back to dashboard"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href="/hatch/admin/company-intelligence">Charts & raw data</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={generating || !report}
              onClick={() => void generateBrief(true)}
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="ml-2">Regenerate AI brief</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="sn-panel-dark-soft rounded-xl border border-destructive/30 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {!loading && !report && (
        <div
          className={cn(
            'sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-8 text-center shadow-xl'
          )}
        >
          <p className="text-muted-foreground">
            No company intelligence yet. Generate it from the admin hub, then return here for the owner brief.
          </p>
          <Button type="button" className="mt-4" asChild>
            <Link href="/hatch/admin/company-intelligence">Open company intelligence</Link>
          </Button>
        </div>
      )}

      {!loading && report && !brief && (
        <div
          className={cn(
            'sn-panel-dark-soft relative overflow-hidden rounded-2xl border border-dashed border-white/20 p-10 text-center'
          )}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              background:
                'radial-gradient(ellipse 60% 70% at 0% 0%, rgba(229,57,53,0.2), transparent 52%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(167,139,250,0.16), transparent 50%)',
            }}
            aria-hidden
          />
          <Sparkles className="mx-auto mb-3 h-10 w-10 text-primary" />
          <p className="text-lg font-semibold text-foreground">Generate your owner brief</p>
          <p className="mt-2 max-w-lg mx-auto text-sm text-muted-foreground">
            We&apos;ll combine the cached KIA intelligence snapshot with your Company DNA (if configured) into a
            structured GM-ready analysis.
          </p>
          <Button type="button" className="mt-6" disabled={generating} onClick={() => void generateBrief(false)}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span className="ml-2">Generate AI research brief</span>
          </Button>
        </div>
      )}

      {brief && (
        <div className="space-y-6">
          <section
            className={cn(
              'sn-panel-dark relative overflow-hidden rounded-2xl border border-border dark:border-white/10 shadow-2xl'
            )}
          >
            <div
              className="pointer-events-none absolute inset-0 opacity-30"
              style={{
                background:
                  'radial-gradient(ellipse 60% 75% at 0% 0%, rgba(229,57,53,0.2), transparent 54%), radial-gradient(ellipse 50% 62% at 100% 100%, rgba(167,139,250,0.16), transparent 50%)',
              }}
              aria-hidden
            />
            <div className="border-b border-border bg-muted/40 px-6 py-4 dark:border-white/10 dark:bg-muted/20">
              <h2 className="text-xl font-bold text-foreground">{str(brief.executive_headline)}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{str(brief.owner_summary)}</p>
            </div>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <LineChart className="h-4 w-4" /> Products &amp; momentum
              </h3>
              <ul className="mt-3 space-y-3">
                {arrObj(brief.products_pipeline).map((row, i) => (
                  <li key={i} className="rounded-lg border border-border dark:border-white/10 bg-muted/35 dark:bg-black/20 p-3 text-sm">
                    <p className="font-medium text-foreground">{str(row.name)}</p>
                    <p className="mt-1 text-muted-foreground">{str(row.role_in_lineup)} · {str(row.demand_signal)}</p>
                    {row.watchouts != null && (
                      <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Watch: {str(row.watchouts)}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <Target className="h-4 w-4" /> Local market &amp; showroom
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-foreground/90">{str(brief.local_market_and_showroom)}</p>
            </section>
          </div>

          <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Marketing playbook</h3>
            <p className="mt-3 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
              {str(brief.marketing_playbook)}
            </p>
          </section>

          <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Financial snapshot</h3>
            <p className="mt-3 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
              {str(brief.financial_snapshot)}
            </p>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <TrendingUp className="h-4 w-4" /> Competitive landscape
              </h3>
              <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-foreground/90">
                {arrStr(brief.competitive_landscape).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                <AlertTriangle className="h-4 w-4" /> Gaps &amp; weaknesses
              </h3>
              <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-foreground/90">
                {arrStr(brief.gaps_and_weaknesses).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          </div>

          <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Improvement roadmap</h3>
            <div className="mt-4 space-y-3">
              {arrObj(brief.improvement_roadmap).map((row, i) => (
                <div
                  key={i}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border dark:border-white/10 bg-muted/35 dark:bg-black/20 p-4"
                >
                  <div>
                    <span className="text-xs font-bold text-primary">P{str(row.priority)}</span>
                    <p className="mt-1 font-medium text-foreground">{str(row.initiative)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{str(row.rationale)}</p>
                  </div>
                  <p className="text-xs text-muted-foreground max-w-xs">{str(row.expected_impact)}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Risks</h3>
              <ul className="mt-3 list-inside list-disc space-y-1 text-sm">
                {arrStr(brief.risks).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
            <section className="sn-panel-dark-soft rounded-2xl border border-border dark:border-white/10 p-5 shadow-xl">
              <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">KPI scorecard</h3>
              <ul className="mt-3 space-y-2">
                {arrObj(brief.kpi_scorecard).map((row, i) => (
                  <li key={i} className="rounded-lg border border-border dark:border-white/10 bg-muted/35 dark:bg-black/20 px-3 py-2 text-sm">
                    <span className="font-medium text-foreground">{str(row.metric)}</span>
                    <span className="text-muted-foreground"> — {str(row.target_range)}</span>
                    <p className="text-xs text-muted-foreground mt-0.5">{str(row.why_it_matters)}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="sn-panel-dark relative overflow-hidden rounded-2xl border border-primary/30 p-5">
            <div
              className="pointer-events-none absolute inset-0 opacity-35"
              style={{
                background:
                  'radial-gradient(ellipse 60% 70% at 0% 0%, rgba(229,57,53,0.22), transparent 52%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(167,139,250,0.18), transparent 50%)',
              }}
              aria-hidden
            />
            <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">Deals to win — next 90 days</h3>
            <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-foreground">
              {arrStr(brief.deals_to_win_next_90_days).map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>

          <p className="text-right text-xs text-muted-foreground">
            Brief generated: {str(brief.generated_at)}
          </p>
        </div>
      )}
    </div>
  );
}
