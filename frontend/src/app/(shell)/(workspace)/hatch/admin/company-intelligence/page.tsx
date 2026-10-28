'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Loader2, RefreshCw, AlertCircle, TrendingDown, Users, MapPin, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { authFetch } from '@/lib/api/authFetch';
import {
  LocationIntelligencePanel,
  type MarketContextPayload,
} from '@/components/intelligence/LocationIntelligencePanel';
import {
  CompanyIntelOemTrajectoryChart,
  type TrajectoryRow,
} from '@/components/intelligence/CompanyIntelOemTrajectoryChart';
import { hatchElevatedCard } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

function num(v: unknown): number | null {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

/** Normalize model names so "KIA Sportage" matches "Sportage" in forecasts. */
function normModelKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^kia\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function IntelCard({
  title,
  eyebrow,
  children,
  className,
  noPadding,
}: {
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
}) {
  return (
    <section className={cn(hatchElevatedCard(), !noPadding && 'p-5 sm:p-6', className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">{eyebrow}</p>
      ) : null}
      {title ? (
        <h2 className={cn('text-lg font-semibold text-foreground', eyebrow && 'mt-2')}>{title}</h2>
      ) : null}
      <div className={cn(Boolean(title || eyebrow) && 'mt-3')}>{children}</div>
    </section>
  );
}

const TIMELINE_OPTS = [
  { key: '1w' as const, label: '1 week' },
  { key: '1m' as const, label: '1 month' },
  { key: '1y' as const, label: '1 year' },
  { key: '5y' as const, label: '5 years' },
];

export default function CompanyIntelligencePage() {
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [timeline, setTimeline] = useState<'1w' | '1m' | '1y' | '5y'>('1y');
  const [marketCtx, setMarketCtx] = useState<MarketContextPayload>({
    label: '',
    metro: '',
    opportunitySummary: '',
    topRivalBrands: '',
    opportunityScore: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await authFetch<Record<string, unknown>>('/api/hatch/admin/company-intelligence/kia');
    if (res.status === 404) {
      setReport(null);
      setLoading(false);
      return;
    }
    if (res.error || !res.data) {
      setError(res.error || 'Failed to load');
      setLoading(false);
      return;
    }
    setReport(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setGenerating(true);
    setError(null);
    const start = await authFetch<{ task_id: string }>('/api/hatch/admin/company-intelligence/generate', {
      method: 'POST',
      body: JSON.stringify({ company_id: 'kia', force_refresh: true }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (start.error || !start.data?.task_id) {
      setError(start.error || 'Could not start');
      setGenerating(false);
      return;
    }
    if (start.data.task_id === 'ready') {
      await load();
      setGenerating(false);
      return;
    }
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const st = await authFetch<{ status: string }>(
        `/api/hatch/admin/company-intelligence/status/${start.data.task_id}`,
      );
      if (st.data?.status === 'complete' || st.data?.status === 'failed') break;
    }
    await load();
    setGenerating(false);
  };

  const headline = Array.isArray(report?.headline_insights)
    ? (report!.headline_insights as string[])
    : [];

  const quarterly = useMemo(() => {
    const raw = report?.quarterly_financials;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        period: String(r.period ?? r.label ?? `Q${i + 1}`),
        revenue: num(r.revenue_usd_billions),
        opProfit: num(r.operating_profit_usd_billions),
        net: num(r.net_income_usd_billions),
        usUnits: num(r.us_sales_units),
      };
    });
  }, [report]);

  const products = useMemo(() => {
    const raw = report?.product_performance;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        name: String(r.model_name ?? r.name ?? `Model ${i + 1}`),
        sales: num(r.annual_us_sales),
        yoy: num(r.yoy_change_pct),
      };
    });
  }, [report]);

  const shareHistory = useMemo(() => {
    const raw = report?.us_market_share_history;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        year: String(r.year ?? r.period ?? i),
        share: num(r.share_pct ?? r.pct),
      };
    });
  }, [report]);

  const oemSnapshot = useMemo(() => {
    const raw = report?.us_oem_share_snapshot;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        brand: String(r.brand ?? `OEM ${i}`),
        share: num(r.est_us_market_share_pct),
        yoy: String(r.yoy_direction ?? '0'),
        vsKia: String(r.vs_kia_summary ?? ''),
      };
    });
  }, [report]);

  const gapDimensions = useMemo(() => {
    const raw = report?.multi_dimension_gap_analysis;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      const fixes = Array.isArray(r.ethical_and_strategic_fixes) ? (r.ethical_and_strategic_fixes as string[]) : [];
      return {
        id: i,
        dimension: String(r.dimension ?? ''),
        kiaVs: String(r.kia_vs_competitors ?? ''),
        whyLag: String(r.why_kia_may_lag ?? ''),
        severity: num(r.severity_1_5),
        fixes,
      };
    });
  }, [report]);

  const modelForecastsByName = useMemo(() => {
    const raw = report?.model_showroom_forecasts;
    const map = new Map<string, Record<string, unknown>>();
    if (!Array.isArray(raw)) return map;
    for (const row of raw) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const name = normModelKey(String(r.model_name ?? ''));
      if (name) map.set(name, r);
    }
    return map;
  }, [report]);

  const productDetailRows = useMemo(() => {
    const raw = report?.product_performance;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      const modelName = String(r.model_name ?? r.name ?? `Model ${i + 1}`);
      const key = normModelKey(modelName);
      const fc = key ? modelForecastsByName.get(key) : undefined;
      const atp = num(r.avg_transaction_price_usd) ?? num(r.avg_transaction_price);
      const prior = num(r.prior_year_us_sales_or_null) ?? num(r.prior_year_us_sales);
      return {
        id: i,
        modelName,
        category: String(r.category ?? ''),
        annual: num(r.annual_us_sales),
        prior,
        yoy: num(r.yoy_change_pct),
        atp,
        trend: String(r.trend ?? ''),
        competitivePosition: String(r.competitive_position ?? ''),
        strengths: Array.isArray(r.key_strengths) ? (r.key_strengths as string[]).join(' · ') : '',
        weaknesses: Array.isArray(r.key_weaknesses) ? (r.key_weaknesses as string[]).join(' · ') : '',
        outlook: fc ? String(fc.demand_outlook_12m ?? '') : '',
        confidence: fc ? num(fc.confidence_1_5) : null,
        priceBand: fc ? String(fc.price_band_usd ?? '') : '',
        colSens: fc ? String(fc.cost_of_living_sensitivity ?? '') : '',
        segmentMom: fc ? String(fc.segment_momentum ?? '') : '',
        suburbanFit: fc ? String(fc.predicted_fit_for_typical_suburban_buyer ?? '') : '',
        managerActions: Array.isArray(fc?.showroom_manager_actions)
          ? (fc!.showroom_manager_actions as string[])
          : [],
        riskWatch: fc ? String(fc.risk_watchouts ?? '') : '',
      };
    });
  }, [report, modelForecastsByName]);

  const salesMotion = report?.sales_motion_benchmark as Record<string, unknown> | undefined;
  const pricingStrategy = report?.pricing_and_targeting_strategy as Record<string, unknown> | undefined;

  const oemTrajectoryData = useMemo((): TrajectoryRow[] => {
    const tr = report?.oem_share_trajectories as Record<string, unknown> | undefined;
    if (!tr) return [];
    const raw = tr[timeline];
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        name: String(r.period_label ?? r.label ?? `P${i + 1}`),
        kia: num(r.kia_share_pct ?? r.kia),
        toyota: num(r.toyota_share_pct ?? r.toyota),
        hyundai: num(r.hyundai_share_pct ?? r.hyundai),
        honda: num(r.honda_share_pct ?? r.honda),
      };
    });
  }, [report, timeline]);

  const modelMatrix = useMemo(() => {
    const raw = report?.competitive_model_matrix;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        segment: String(r.segment ?? ''),
        kiaModel: String(r.kia_model ?? ''),
        rivalOem: String(r.rival_oem ?? ''),
        rivalModel: String(r.rival_model ?? ''),
        cross: String(r.cross_shop_reason ?? ''),
        kiaAdv: String(r.kia_advantage ?? ''),
        rivalAdv: String(r.rival_advantage ?? ''),
        pressure: num(r.pressure_level_1_5),
        talk: String(r.showroom_talking_points ?? ''),
      };
    });
  }, [report]);

  const rivalGrowth = useMemo(() => {
    const raw = report?.rival_growth_narratives;
    if (!Array.isArray(raw)) return [];
    return raw.map((row, i) => {
      const r = row as Record<string, unknown>;
      return {
        id: i,
        oem: String(r.rival_oem ?? ''),
        drivers: String(r.growth_drivers ?? ''),
        strategy: String(r.us_sales_strategy_themes ?? ''),
        whyGrow: String(r.why_growing_vs_kia ?? ''),
        counter: String(r.kia_counter_moves ?? ''),
      };
    });
  }, [report]);

  const stakeholderLens = report?.stakeholder_lens as Record<string, unknown> | undefined;

  return (
    <div className="mx-auto w-full min-w-0 max-w-none px-4 py-6 sm:px-7 sm:py-8">
      <HatchPageHeader
        title="KIA America Intelligence"
        description="Research hub: national OEM trajectories, model vs model maps, CFO/CMO/sales lenses, and a pinned local market from the Location tab. Refresh rebuilds the U.S. cache and (when configured) fetches a live web pulse."
        backHref="/hatch/admin"
        backLabel="Back to program admin"
        actions={
          <Button type="button" variant="default" disabled={generating} onClick={() => void generate()}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            <span className="ml-2">Refresh national data</span>
          </Button>
        }
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading && <RouteMorphLoading label="Loading cache" variant="embedded" />}

      {!loading && !report && (
        <p className="text-sm text-muted-foreground">
          No report yet. Click <strong>Refresh national data</strong> to generate (runs in the background; may take a
          minute).
        </p>
      )}

      {report && (
        <div className="mt-6 space-y-6">
          <div
            className={cn(
              hatchElevatedCard(),
              'flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6',
            )}
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <p className="text-sn-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pinned market (Location tab)
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {marketCtx.label || 'No market pinned — open Location and add your showroom city.'}
                </p>
                {marketCtx.metro ? <p className="text-xs text-muted-foreground">{marketCtx.metro}</p> : null}
                {marketCtx.topRivalBrands ? (
                  <p className="mt-1 text-xs text-muted-foreground">Local rival focus: {marketCtx.topRivalBrands}</p>
                ) : null}
                {marketCtx.opportunityScore ? (
                  <p className="mt-1 text-xs font-medium text-primary">Opportunity score: {marketCtx.opportunityScore}</p>
                ) : null}
              </div>
            </div>
            {marketCtx.opportunitySummary ? (
              <p className="max-w-2xl text-sm leading-relaxed text-foreground/90">{marketCtx.opportunitySummary}</p>
            ) : (
              <p className="max-w-xl text-xs text-muted-foreground">
                Add a saved location to tie national OEM insights to your turf — competitors, budgets, and conquest
                angles update in the Location tab.
              </p>
            )}
          </div>

          <Tabs defaultValue="location" className="w-full">
            <TabsList className="flex h-auto min-h-0 w-full flex-wrap justify-start gap-1.5 rounded-2xl border border-border bg-muted/50 p-1.5 dark:border-white/10 dark:bg-muted/30">
              <TabsTrigger
                value="location"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Location
              </TabsTrigger>
              <TabsTrigger
                value="overview"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Overview
              </TabsTrigger>
              <TabsTrigger
                value="competition"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Competition
              </TabsTrigger>
              <TabsTrigger
                value="financials"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Financials
              </TabsTrigger>
              <TabsTrigger
                value="products"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Products
              </TabsTrigger>
              <TabsTrigger
                value="market"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                U.S. share
              </TabsTrigger>
              <TabsTrigger
                value="raw"
                className="rounded-xl px-3 py-2 text-xs font-medium data-[state=active]:bg-primary data-[state=active]:text-primary-foreground sm:px-4"
              >
                Raw JSON
              </TabsTrigger>
            </TabsList>

            <TabsContent value="location" className="mt-4">
              <IntelCard eyebrow="Territory" title="Location intelligence">
                <p className="mb-4 text-sm text-muted-foreground">
                  Search a US city or ZIP. We synthesize local demand, budgets, shopper priorities, and competitors —
                  scoped to your showroom. Markets cache for 48 hours (use Retry if a scan was partial).
                </p>
                <LocationIntelligencePanel companyId="kia" onMarketContextChange={setMarketCtx} />
              </IntelCard>
            </TabsContent>

            <TabsContent value="overview" className="mt-4 space-y-4">
              {typeof report.overview_ai_analysis === 'string' && report.overview_ai_analysis.length > 0 && (
                <IntelCard eyebrow="Command view" title="Strategic analysis">
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {report.overview_ai_analysis}
                  </p>
                </IntelCard>
              )}

              {stakeholderLens &&
              (typeof stakeholderLens.cfo === 'string' ||
                typeof stakeholderLens.cmo === 'string' ||
                typeof stakeholderLens.vp_sales === 'string') ? (
                <div>
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Stakeholder lenses
                  </p>
                  <div className="grid gap-4 md:grid-cols-3">
                    {typeof stakeholderLens.cfo === 'string' && stakeholderLens.cfo.length > 0 && (
                      <IntelCard eyebrow="CFO" title="Capital &amp; margin">
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{String(stakeholderLens.cfo)}</p>
                      </IntelCard>
                    )}
                    {typeof stakeholderLens.cmo === 'string' && stakeholderLens.cmo.length > 0 && (
                      <IntelCard eyebrow="Marketing" title="Brand &amp; demand gen">
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{String(stakeholderLens.cmo)}</p>
                      </IntelCard>
                    )}
                    {typeof stakeholderLens.vp_sales === 'string' && stakeholderLens.vp_sales.length > 0 && (
                      <IntelCard eyebrow="Sales leader" title="Floor &amp; conquest">
                        <p className="text-sm leading-relaxed whitespace-pre-wrap">{String(stakeholderLens.vp_sales)}</p>
                      </IntelCard>
                    )}
                  </div>
                </div>
              ) : null}

              {typeof report.external_research_pulse === 'string' && report.external_research_pulse.length > 0 && (
                <IntelCard eyebrow="Outside in" title="Recent market pulse (web grounded)">
                  <div className="flex items-start gap-2">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <div>
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{report.external_research_pulse}</p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Enriched via Perplexity when configured. Triangulate with OEM bulletins and your CRM.
                      </p>
                    </div>
                  </div>
                </IntelCard>
              )}

              <IntelCard title="Headline insights">
                <ul className="list-inside list-disc space-y-2 text-sm text-muted-foreground">
                  {headline.length > 0
                    ? headline.map((h) => <li key={h}>{h}</li>)
                    : typeof report.executive_summary === 'string'
                      ? (
                          <li>{report.executive_summary}</li>
                        )
                      : null}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Data as of {String(report.generated_at || report.data_freshness || 'latest run')}
                </p>
              </IntelCard>
              {typeof report.executive_summary === 'string' && (
                <IntelCard title="Executive summary">
                  <p className="text-sm leading-relaxed text-muted-foreground">{report.executive_summary}</p>
                </IntelCard>
              )}
              {typeof report.five_year_narrative === 'string' && (
                <IntelCard title="Five year narrative">
                  <p className="text-sm leading-relaxed text-muted-foreground">{report.five_year_narrative}</p>
                </IntelCard>
              )}
              {Array.isArray(report.dealer_implications) && report.dealer_implications.length > 0 && (
                <section className="rounded-2xl border border-primary/25 bg-primary/5 p-5 dark:border-primary/35">
                  <h2 className="text-lg font-semibold text-foreground">Dealer implications — U.S.</h2>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground/90">
                    {(report.dealer_implications as string[]).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ol>
                </section>
              )}
            </TabsContent>

            <TabsContent value="competition" className="mt-4 space-y-4">
              <IntelCard eyebrow="Share dynamics" title="Comparable OEM trajectories (U.S., estimated)">
                <div className="mb-4 flex flex-wrap gap-2">
                  {TIMELINE_OPTS.map(({ key, label }) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={timeline === key ? 'default' : 'outline'}
                      className="rounded-full"
                      onClick={() => setTimeline(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <CompanyIntelOemTrajectoryChart
                  data={oemTrajectoryData}
                  title="KIA vs Toyota / Hyundai / Honda"
                  subtitle="Pick a horizon to compare directional share paths. Model generated for visualization — validate material decisions with OEM data."
                />
              </IntelCard>

              {typeof report.competitive_usa_narrative === 'string' && report.competitive_usa_narrative.length > 0 && (
                <IntelCard eyebrow="Field picture" title="U.S. competitive landscape vs KIA">
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {report.competitive_usa_narrative}
                  </p>
                </IntelCard>
              )}

              {oemSnapshot.length > 0 && (
                <IntelCard title="Cross OEM snapshot — latest estimated share">
                  <p className="mb-4 text-xs text-muted-foreground">
                    Benchmark snapshot (model estimates). Compare KIA&apos;s position vs Toyota, Hyundai, Honda, and
                    others.
                  </p>
                  <div className="h-[min(420px,50vh)] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={oemSnapshot}
                        layout="vertical"
                        margin={{ left: 4, right: 12 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis type="number" tick={{ fontSize: 10 }} tickFormatter={(v) => `${v}%`} />
                        <YAxis type="category" dataKey="brand" width={88} tick={{ fontSize: 10 }} />
                        <Tooltip
                          formatter={(v: number | string) => [`${v}%`, 'Est. share']}
                          contentStyle={{ fontSize: 11, maxWidth: 360 }}
                        />
                        <Bar dataKey="share" name="Est. U.S. share %" fill="#E11D48" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-4 overflow-x-auto rounded-lg border border-border dark:border-white/10">
                    <table className="sn-table-05 w-full min-w-[640px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground dark:border-white/10">
                          <th className="px-3 py-2">OEM</th>
                          <th className="px-3 py-2">Est. share</th>
                          <th className="px-3 py-2">YoY</th>
                          <th className="px-3 py-2">vs KIA</th>
                        </tr>
                      </thead>
                      <tbody>
                        {oemSnapshot.map((o) => (
                          <tr key={o.brand} className="border-b border-border/80 dark:border-white/5">
                            <td className="px-3 py-2 font-medium">{o.brand}</td>
                            <td className="px-3 py-2">{o.share != null ? `${o.share}%` : '0'}</td>
                            <td className="px-3 py-2 text-muted-foreground">{o.yoy}</td>
                            <td className="px-3 py-2 text-muted-foreground">{o.vsKia || ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </IntelCard>
              )}

              {modelMatrix.length > 0 && (
                <IntelCard eyebrow="Model vs model" title="Direct competitive map (U.S. shoppers)">
                  <div className="overflow-x-auto rounded-lg border border-border dark:border-white/10">
                    <table className="sn-table-05 w-full min-w-[880px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground dark:border-white/10">
                          <th className="px-3 py-2">Segment</th>
                          <th className="px-3 py-2">KIA</th>
                          <th className="px-3 py-2">Rival</th>
                          <th className="px-3 py-2">Why cross shop</th>
                          <th className="px-3 py-2">Pressure</th>
                          <th className="px-3 py-2">Showroom talk track</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modelMatrix.map((m) => (
                          <tr key={m.id} className="border-b border-border/80 dark:border-white/5">
                            <td className="px-3 py-2 align-top text-muted-foreground">{m.segment}</td>
                            <td className="px-3 py-2 align-top font-medium">{m.kiaModel}</td>
                            <td className="px-3 py-2 align-top">
                              {m.rivalOem} {m.rivalModel}
                            </td>
                            <td className="max-w-[220px] px-3 py-2 align-top text-xs">{m.cross}</td>
                            <td className="px-3 py-2 align-top text-xs">
                              {m.pressure != null ? `${m.pressure}/5` : '0'}
                            </td>
                            <td className="max-w-[280px] px-3 py-2 align-top text-xs text-foreground/90">{m.talk}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </IntelCard>
              )}

              {rivalGrowth.length > 0 && (
                <IntelCard eyebrow="Why rivals grow" title="Growth engines &amp; counter moves">
                  <div className="grid gap-4 md:grid-cols-2">
                    {rivalGrowth.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl border border-border bg-muted/25 p-4 dark:border-white/10"
                      >
                        <p className="font-semibold text-foreground">{r.oem}</p>
                        {r.drivers ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">Drivers: </span>
                            {r.drivers}
                          </p>
                        ) : null}
                        {r.strategy ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">U.S. strategy themes: </span>
                            {r.strategy}
                          </p>
                        ) : null}
                        {r.whyGrow ? (
                          <p className="mt-2 text-sm text-foreground/90">
                            <span className="text-muted-foreground">vs KIA: </span>
                            {r.whyGrow}
                          </p>
                        ) : null}
                        {r.counter ? (
                          <p className="mt-3 text-sm text-primary">
                            <span className="font-medium">KIA moves: </span>
                            {r.counter}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </IntelCard>
              )}

              {gapDimensions.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                  <h2 className="mb-1 text-lg font-semibold">Where KIA may lag — multi lens analysis</h2>
                  <p className="mb-4 text-sm text-muted-foreground">
                    Severity 1 = minor gap, 5 = urgent. Fixes emphasize ethical, sustainable retail practices — not
                    predatory tactics.
                  </p>
                  <div className="space-y-4">
                    {gapDimensions.map((g) => (
                      <div
                        key={g.id}
                        className="rounded-xl border border-border bg-muted/20 p-4 dark:border-white/10"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <AlertCircle className="h-4 w-4 text-amber-500" />
                            <h3 className="font-semibold text-foreground">{g.dimension}</h3>
                          </div>
                          {g.severity != null && (
                            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                              Severity {g.severity}/5
                            </span>
                          )}
                        </div>
                        <p className="mt-2 text-sm text-foreground/90">
                          <span className="font-medium text-muted-foreground">Field: </span>
                          {g.kiaVs}
                        </p>
                        <p className="mt-2 text-sm text-foreground/90">
                          <span className="font-medium text-muted-foreground">Why behind: </span>
                          {g.whyLag}
                        </p>
                        {g.fixes.length > 0 && (
                          <ul className="mt-3 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                            {g.fixes.map((f) => (
                              <li key={f}>{f}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {salesMotion && Object.keys(salesMotion).length > 0 && (
                <section className="rounded-2xl border border-primary/20 bg-primary/5 p-5 dark:border-primary/25">
                  <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-foreground">
                    <Users className="h-5 w-5 text-primary" />
                    Sales floor &amp; motion — benchmark vs rivals
                  </h2>
                  <div className="grid gap-4 md:grid-cols-2">
                    {[
                      ['Hyundai (sister set)', salesMotion.hyundai_dealer_motion],
                      ['Toyota', salesMotion.toyota_dealer_motion],
                      ['Honda', salesMotion.honda_dealer_motion],
                      ['Domestic / Ford reference', salesMotion.ford_or_domestic_reference],
                    ].map(([label, val]) =>
                      typeof val === 'string' && val.length > 0 ? (
                        <div key={String(label)} className="rounded-xl border border-border bg-card p-4 dark:border-white/10">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            {String(label)}
                          </p>
                          <p className="mt-2 text-sm leading-relaxed text-foreground/90">{val}</p>
                        </div>
                      ) : null
                    )}
                  </div>
                  {typeof salesMotion.typical_kia_dealer_gaps === 'string' &&
                    salesMotion.typical_kia_dealer_gaps.length > 0 && (
                      <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                        <p className="text-xs font-semibold uppercase text-amber-800 dark:text-amber-300">
                          Typical KIA showroom gaps
                        </p>
                        <p className="mt-2 text-sm leading-relaxed">{salesMotion.typical_kia_dealer_gaps}</p>
                      </div>
                    )}
                  {Array.isArray(salesMotion.ethical_sales_practices_to_emulate) &&
                    (salesMotion.ethical_sales_practices_to_emulate as string[]).length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase text-muted-foreground">
                          Ethical practices to emulate
                        </p>
                        <ul className="mt-2 space-y-1 text-sm text-foreground/90">
                          {(salesMotion.ethical_sales_practices_to_emulate as string[]).map((x) => (
                            <li key={x} className="flex gap-2">
                              <span className="text-primary">✓</span>
                              {x}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  {Array.isArray(salesMotion.process_changes_for_showroom) &&
                    (salesMotion.process_changes_for_showroom as string[]).length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase text-muted-foreground">
                          Process changes for your showroom
                        </p>
                        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-foreground/90">
                          {(salesMotion.process_changes_for_showroom as string[]).map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                </section>
              )}

              {pricingStrategy && Object.keys(pricingStrategy).length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                  <h2 className="mb-3 text-lg font-semibold">Pricing, incentives &amp; areas to target</h2>
                  {typeof pricingStrategy.price_positioning_vs_segment === 'string' &&
                    pricingStrategy.price_positioning_vs_segment.length > 0 && (
                      <p className="text-sm leading-relaxed text-foreground/90">
                        {pricingStrategy.price_positioning_vs_segment}
                      </p>
                    )}
                  {typeof pricingStrategy.incentive_dependency_risk === 'string' &&
                    pricingStrategy.incentive_dependency_risk.length > 0 && (
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                        <span className="font-medium text-foreground">Incentive risk: </span>
                        {pricingStrategy.incentive_dependency_risk}
                      </p>
                    )}
                  {Array.isArray(pricingStrategy.margin_defense_moves) &&
                    (pricingStrategy.margin_defense_moves as string[]).length > 0 && (
                      <ul className="mt-3 list-inside list-disc text-sm text-foreground/90">
                        {(pricingStrategy.margin_defense_moves as string[]).map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                  {Array.isArray(pricingStrategy.conquest_zip_archetypes) &&
                    (pricingStrategy.conquest_zip_archetypes as string[]).length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold uppercase text-muted-foreground">
                          Zip / area archetypes to target
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {(pricingStrategy.conquest_zip_archetypes as string[]).map((x) => (
                            <span
                              key={x}
                              className="rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs dark:border-white/10"
                            >
                              {x}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  {typeof pricingStrategy.areas_to_avoid_price_war === 'string' &&
                    pricingStrategy.areas_to_avoid_price_war.length > 0 && (
                      <p className="mt-4 flex items-start gap-2 text-sm text-amber-800 dark:text-amber-200">
                        <TrendingDown className="mt-0.5 h-4 w-4 shrink-0" />
                        {pricingStrategy.areas_to_avoid_price_war}
                      </p>
                    )}
                </section>
              )}

              {Array.isArray(report.competitive_battle_cards) && report.competitive_battle_cards.length > 0 && (
                <IntelCard eyebrow="Battle cards" title="Rivals — models, volume logic, and your counter">
                  <div className="grid gap-4 md:grid-cols-2">
                    {(report.competitive_battle_cards as Record<string, unknown>[]).map((bc, i) => {
                      const flagship = Array.isArray(bc.competitor_flagship_models)
                        ? (bc.competitor_flagship_models as string[])
                        : [];
                      const kiaFight = Array.isArray(bc.kia_models_that_compete)
                        ? (bc.kia_models_that_compete as string[])
                        : [];
                      return (
                        <div
                          key={i}
                          className="rounded-xl border border-border bg-muted/20 p-4 text-sm dark:border-white/10"
                        >
                          <p className="text-base font-semibold text-foreground">
                            {String(bc.competitor ?? bc.brand ?? bc.name ?? `Rival ${i + 1}`)}
                          </p>
                          {flagship.length > 0 && (
                            <p className="mt-2 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">Their models: </span>
                              {flagship.join(', ')}
                            </p>
                          )}
                          {kiaFight.length > 0 && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              <span className="font-medium text-primary">KIA lines to pair: </span>
                              {kiaFight.join(', ')}
                            </p>
                          )}
                          {bc.their_strength != null && (
                            <p className="mt-2 text-muted-foreground">
                              <span className="font-medium text-foreground">Their edge: </span>
                              {String(bc.their_strength)}
                            </p>
                          )}
                          {bc.why_they_move_volume != null && (
                            <p className="mt-2 text-xs text-foreground/90">
                              <span className="font-medium text-muted-foreground">Why they move volume: </span>
                              {String(bc.why_they_move_volume)}
                            </p>
                          )}
                          {bc.kia_counter != null && (
                            <p className="mt-2 text-foreground/90">
                              <span className="font-medium text-primary">KIA angle: </span>
                              {String(bc.kia_counter)}
                            </p>
                          )}
                          {bc.insight_for_manager != null && (
                            <p className="mt-3 rounded-lg bg-background/80 p-2 text-xs leading-relaxed text-foreground/95 dark:bg-black/20">
                              <span className="font-semibold text-primary">Manager takeaway: </span>
                              {String(bc.insight_for_manager)}
                            </p>
                          )}
                          {typeof bc.notes === 'string' && (
                            <p className="mt-2 text-xs text-muted-foreground">{bc.notes}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </IntelCard>
              )}

              {oemSnapshot.length === 0 &&
                oemTrajectoryData.length === 0 &&
                modelMatrix.length === 0 &&
                rivalGrowth.length === 0 &&
                gapDimensions.length === 0 &&
                (!salesMotion || Object.keys(salesMotion).length === 0) &&
                !(Array.isArray(report.competitive_battle_cards) && report.competitive_battle_cards.length > 0) &&
                !(typeof report.competitive_usa_narrative === 'string' && report.competitive_usa_narrative.length > 0) && (
                  <p className="text-sm text-muted-foreground">
                    Run <strong>Refresh national data</strong> to generate competitive benchmarks, trajectories, gap
                    analysis, and sales-motion comparisons.
                  </p>
                )}
            </TabsContent>

            <TabsContent value="financials" className="mt-4 space-y-4">
              {typeof report.financial_narrative === 'string' && report.financial_narrative.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Hatch commentary
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {report.financial_narrative}
                  </p>
                </section>
              )}
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                <h2 className="mb-4 text-lg font-semibold">Quarterly financials (USD billions)</h2>
                {quarterly.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No quarterly rows in this report.</p>
                ) : (
                  <div className="h-[320px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={quarterly}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ fontSize: 12 }} />
                        <Legend />
                        <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#3B82F6" dot />
                        <Line type="monotone" dataKey="opProfit" name="Operating profit" stroke="#0D9488" dot />
                        <Line type="monotone" dataKey="net" name="Net income" stroke="#F59E0B" dot />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <p className="mt-2 text-xs text-muted-foreground">
                  U.S. unit sales (if present) are shown in the raw JSON tab.
                </p>
              </section>
            </TabsContent>

            <TabsContent value="products" className="mt-4 space-y-4">
              {typeof report.products_narrative === 'string' && report.products_narrative.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                    Hatch commentary — lineup &amp; mix
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {report.products_narrative}
                  </p>
                </section>
              )}
              <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                <h2 className="mb-1 text-lg font-semibold">U.S. product sales (annual units)</h2>
                <p className="mb-4 text-sm text-muted-foreground">
                  Full lineup with volumes and YoY. Showroom forecasts (12m outlook, COL sensitivity, actions) layer on
                  when you refresh national data.
                </p>
                {products.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No product_performance rows.</p>
                ) : (
                  <div className="h-[min(400px,45vh)] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={products} layout="vertical" margin={{ left: 8, right: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={{ fontSize: 12 }} />
                        <Bar dataKey="sales" name="Annual U.S. sales" fill="#6366F1" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              {productDetailRows.length > 0 && (
                <section className="rounded-2xl border border-border bg-card p-5 shadow-sm dark:border-white/10">
                  <h2 className="mb-3 text-lg font-semibold">Full model table + Hatch showroom signals</h2>
                  <div className="overflow-x-auto rounded-lg border border-border dark:border-white/10">
                    <table className="sn-table-05 w-full min-w-[920px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground dark:border-white/10">
                          <th className="sticky left-0 z-[1] bg-muted px-3 py-2">Model</th>
                          <th className="px-3 py-2">Category</th>
                          <th className="px-3 py-2">Annual US</th>
                          <th className="px-3 py-2">Prior yr</th>
                          <th className="px-3 py-2">YoY %</th>
                          <th className="px-3 py-2">ATP $</th>
                          <th className="px-3 py-2">Trend</th>
                          <th className="px-3 py-2">12m outlook</th>
                          <th className="px-3 py-2">Conf.</th>
                          <th className="px-3 py-2">COL / price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {productDetailRows.map((row) => (
                          <tr key={row.id} className="border-b border-border/80 dark:border-white/5">
                            <td className="sticky left-0 z-[1] bg-card px-3 py-2 font-medium">{row.modelName}</td>
                            <td className="px-3 py-2 text-muted-foreground">{row.category}</td>
                            <td className="px-3 py-2">{row.annual != null ? row.annual.toLocaleString() : '0'}</td>
                            <td className="px-3 py-2">{row.prior != null ? row.prior.toLocaleString() : '0'}</td>
                            <td className="px-3 py-2">{row.yoy != null ? `${row.yoy > 0 ? '+' : ''}${row.yoy}%` : '0'}</td>
                            <td className="px-3 py-2">{row.atp != null ? `$${row.atp.toLocaleString()}` : '0'}</td>
                            <td className="max-w-[140px] px-3 py-2 text-xs text-muted-foreground">{row.trend}</td>
                            <td className="max-w-[220px] px-3 py-2 text-xs">{row.outlook || ''}</td>
                            <td className="px-3 py-2">{row.confidence != null ? `${row.confidence}/5` : '0'}</td>
                            <td className="max-w-[200px] px-3 py-2 text-xs text-muted-foreground">
                              {[row.priceBand, row.colSens].filter(Boolean).join(' · ') || '0'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {productDetailRows.some((r) => r.managerActions.length > 0 || r.suburbanFit || r.riskWatch) && (
                <section className="space-y-3">
                  <h3 className="text-sm font-semibold uppercase tracking-wide text-primary">
                    Per-model manager playbook (Hatch)
                  </h3>
                  <div className="grid gap-3 md:grid-cols-2">
                    {productDetailRows.map((row) => (
                      <div
                        key={`fc-${row.id}`}
                        className="rounded-xl border border-border bg-muted/20 p-4 dark:border-white/10"
                      >
                        <p className="font-semibold text-foreground">{row.modelName}</p>
                        {row.segmentMom ? (
                          <p className="mt-1 text-xs text-muted-foreground">Segment: {row.segmentMom}</p>
                        ) : null}
                        {row.suburbanFit ? (
                          <p className="mt-2 text-sm text-foreground/90">
                            <span className="text-muted-foreground">Buyer fit: </span>
                            {row.suburbanFit}
                          </p>
                        ) : null}
                        {row.managerActions.length > 0 && (
                          <ul className="mt-2 list-inside list-disc space-y-1 text-xs text-foreground/90">
                            {row.managerActions.map((a) => (
                              <li key={a}>{a}</li>
                            ))}
                          </ul>
                        )}
                        {row.riskWatch ? (
                          <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Risk: {row.riskWatch}</p>
                        ) : null}
                        {row.strengths ? (
                          <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400/90">+ {row.strengths}</p>
                        ) : null}
                        {row.weaknesses ? (
                          <p className="mt-1 text-xs text-muted-foreground">− {row.weaknesses}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </TabsContent>

            <TabsContent value="market" className="mt-4 space-y-4">
              {typeof report.us_share_narrative === 'string' && report.us_share_narrative.length > 0 && (
                <IntelCard eyebrow="Narrative" title="U.S. share — Hatch read">
                  <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">
                    {report.us_share_narrative}
                  </p>
                </IntelCard>
              )}

              <IntelCard eyebrow="Comparable OEMs" title="Multi brand trajectory (same ranges as Competition)">
                <div className="mb-4 flex flex-wrap gap-2">
                  {TIMELINE_OPTS.map(({ key, label }) => (
                    <Button
                      key={key}
                      type="button"
                      size="sm"
                      variant={timeline === key ? 'default' : 'outline'}
                      className="rounded-full"
                      onClick={() => setTimeline(key)}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
                <CompanyIntelOemTrajectoryChart
                  data={oemTrajectoryData}
                  title=""
                  subtitle="Aligned with Competition tab controls so leadership can narrate one story."
                />
              </IntelCard>

              <IntelCard title="KIA U.S. share — annual trend (report series)">
                {shareHistory.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No us_market_share_history rows.</p>
                ) : (
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={shareHistory}>
                        <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                        <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          domain={[0, 'auto']}
                          tickFormatter={(v) => `${v}%`}
                        />
                        <Tooltip formatter={(v) => [`${v}%`, 'Share']} contentStyle={{ fontSize: 12 }} />
                        <Line type="monotone" dataKey="share" name="KIA share %" stroke="#E11D48" strokeWidth={2} dot />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </IntelCard>
            </TabsContent>

            <TabsContent value="raw" className="mt-4">
              <pre className="max-h-[560px] overflow-auto rounded-xl bg-muted p-4 text-xs">{JSON.stringify(report, null, 2)}</pre>
            </TabsContent>
          </Tabs>
        </div>
      )}
    </div>
  );
}
