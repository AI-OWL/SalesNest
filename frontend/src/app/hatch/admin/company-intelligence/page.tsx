'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { authFetch } from '@/lib/api/authFetch';
import { LocationIntelligencePanel } from '@/components/intelligence/LocationIntelligencePanel';

function num(v: unknown): number | null {
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  if (typeof v === 'string') {
    const n = parseFloat(v);
    return Number.isNaN(n) ? null : n;
  }
  return null;
}

export default function CompanyIntelligencePage() {
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [location, setLocation] = useState('');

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
      body: JSON.stringify({ company_id: 'kia', force_refresh: true, location }),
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <HatchPageHeader
        title="KIA America Intelligence"
        description="Financial history, product momentum, and market share — with local demand context."
        backHref="/hatch/admin"
        backLabel="Back to Hatch admin"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Optional: emphasize a region in the national report"
            />
            <Button type="button" variant="default" disabled={generating} onClick={() => void generate()}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="ml-2">Refresh data</span>
            </Button>
          </div>
        }
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading cache…
        </div>
      )}

      {!loading && !report && (
        <p className="text-sm text-muted-foreground">
          No report yet. Click <strong>Refresh data</strong> to generate (runs in the background; may take a minute).
        </p>
      )}

      {report && (
        <div className="mt-6 space-y-6">
          <Tabs defaultValue="overview" className="w-full">
            <TabsList className="flex flex-wrap gap-1 h-auto py-1">
              <TabsTrigger value="overview">Overview</TabsTrigger>
              <TabsTrigger value="financials">Financials</TabsTrigger>
              <TabsTrigger value="products">Products</TabsTrigger>
              <TabsTrigger value="market">U.S. share</TabsTrigger>
              <TabsTrigger value="local">Local market</TabsTrigger>
              <TabsTrigger value="raw">Raw JSON</TabsTrigger>
            </TabsList>

            <TabsContent value="overview" className="mt-4 space-y-4">
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-lg font-semibold">Headline insights</h2>
                <ul className="mt-3 list-inside list-disc space-y-2 text-sm text-muted-foreground">
                  {headline.length > 0
                    ? headline.map((h) => <li key={h}>{h}</li>)
                    : typeof report.executive_summary === 'string' && (
                        <li>{report.executive_summary}</li>
                      )}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Data as of {String(report.generated_at || report.data_freshness || 'latest run')}
                </p>
              </section>
              {typeof report.five_year_narrative === 'string' && (
                <section className="rounded-2xl border border-border bg-card p-5">
                  <h2 className="text-lg font-semibold">Five-year narrative</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{report.five_year_narrative}</p>
                </section>
              )}
            </TabsContent>

            <TabsContent value="financials" className="mt-4">
              <section className="rounded-2xl border border-border bg-card p-5">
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

            <TabsContent value="products" className="mt-4">
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="mb-4 text-lg font-semibold">U.S. product sales (annual units)</h2>
                {products.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No product_performance rows.</p>
                ) : (
                  <div className="h-[360px] w-full">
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
            </TabsContent>

            <TabsContent value="market" className="mt-4">
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="mb-4 text-lg font-semibold">U.S. market share history</h2>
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
                        <Line type="monotone" dataKey="share" name="Share %" stroke="#E11D48" strokeWidth={2} dot />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>
            </TabsContent>

            <TabsContent value="local" className="mt-4">
              <section className="rounded-2xl border border-border bg-card p-5">
                <h2 className="mb-1 text-lg font-semibold">Local market scanner</h2>
                <p className="mb-4 text-sm text-muted-foreground">
                  Search any US city, ZIP, or metro. Each market is analyzed and cached for 48 hours. Save up to 10
                  dealership markets.
                </p>
                <LocationIntelligencePanel companyId="kia" />
              </section>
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
