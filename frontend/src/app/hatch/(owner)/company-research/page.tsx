'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, Target, TrendingUp, AlertTriangle, LineChart, ArrowUpRight, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { authFetch } from '@/lib/api/authFetch';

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
              className="border-0 text-white"
              style={{ background: '#e53935', boxShadow: '0 3px 12px rgba(229,57,53,0.35)' }}
            >
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              <span className="ml-2">Regenerate AI brief</span>
            </Button>
          </div>
        }
      />

      {error && (
        <div className="rounded-xl border px-4 py-3 text-sm text-destructive" style={{ background: 'rgba(229,57,53,0.08)', borderColor: 'rgba(229,57,53,0.25)' }}>
          {error}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {!loading && !report && (
        <div className="relative overflow-hidden rounded-2xl border p-8 text-center" style={{ background: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.08)' }}>
          <p className="text-muted-foreground">No company intelligence yet. Generate it from the admin hub, then return here for the owner brief.</p>
          <Button type="button" className="mt-4 border-0 text-white" style={{ background: '#e53935' }} asChild>
            <Link href="/hatch/admin/company-intelligence">Open company intelligence</Link>
          </Button>
        </div>
      )}

      {!loading && report && !brief && (
        <div className="relative overflow-hidden rounded-2xl border p-10 text-center" style={{ background: 'linear-gradient(135deg, rgba(229,57,53,0.08) 0%, rgba(15,15,22,0.97) 60%)', borderColor: 'rgba(229,57,53,0.2)' }}>
          <div className="pointer-events-none absolute inset-0 opacity-25" style={{ background: 'radial-gradient(ellipse 60% 70% at 0% 0%, rgba(229,57,53,0.3), transparent 52%), radial-gradient(ellipse 50% 60% at 100% 100%, rgba(167,139,250,0.2), transparent 50%)' }} aria-hidden />
          <Sparkles className="mx-auto mb-3 h-10 w-10" style={{ color: '#e53935' }} />
          <p className="text-lg font-bold text-foreground">Generate your owner brief</p>
          <p className="mt-2 max-w-lg mx-auto text-sm text-muted-foreground">We&apos;ll combine the cached KIA intelligence snapshot with your Company DNA into a structured GM-ready analysis.</p>
          <Button type="button" className="mt-6 border-0 text-white" style={{ background: '#e53935', boxShadow: '0 4px 16px rgba(229,57,53,0.3)' }} disabled={generating} onClick={() => void generateBrief(false)}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span className="ml-2">Generate AI research brief</span>
          </Button>
        </div>
      )}

      {brief && (
        <div className="space-y-5">
          {/* Executive headline */}
          <section className="relative overflow-hidden rounded-2xl border" style={{ background: 'linear-gradient(145deg, rgba(229,57,53,0.1) 0%, rgba(15,15,22,0.98) 50%)', borderColor: 'rgba(229,57,53,0.25)', boxShadow: '0 20px 48px -24px rgba(0,0,0,0.5)' }}>
            <div className="pointer-events-none absolute inset-0 opacity-25" style={{ background: 'radial-gradient(ellipse 60% 75% at 0% 0%, rgba(229,57,53,0.3), transparent 54%), radial-gradient(ellipse 50% 62% at 100% 100%, rgba(167,139,250,0.2), transparent 50%)' }} aria-hidden />
            <div className="border-b px-6 py-5" style={{ borderColor: 'rgba(255,255,255,0.08)' }}>
              <div className="flex items-start gap-3">
                <div className="mt-1 rounded-lg p-2 shrink-0" style={{ background: 'rgba(229,57,53,0.15)', border: '1px solid rgba(229,57,53,0.25)' }}>
                  <Sparkles className="h-4 w-4" style={{ color: '#e53935' }} />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-foreground leading-snug">{str(brief.executive_headline)}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{str(brief.owner_summary)}</p>
                </div>
              </div>
            </div>
          </section>

          {/* Products + Local market */}
          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Products & momentum" icon={LineChart} iconColor="#3b82f6">
              <ul className="space-y-3">
                {arrObj(brief.products_pipeline).map((row, i) => (
                  <li key={i} className="rounded-xl border p-3" style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)' }}>
                    <p className="font-semibold text-foreground text-sm">{str(row.name)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{str(row.role_in_lineup)} · {str(row.demand_signal)}</p>
                    {row.watchouts != null && (
                      <p className="mt-1.5 text-xs font-medium" style={{ color: '#f59e0b' }}>⚠ {str(row.watchouts)}</p>
                    )}
                  </li>
                ))}
              </ul>
            </ResearchCard>

            <ResearchCard title="Local market & showroom" icon={Target} iconColor="#22c55e">
              <p className="text-sm leading-relaxed text-foreground/90">{str(brief.local_market_and_showroom)}</p>
            </ResearchCard>
          </div>

          {/* Marketing + Financial */}
          <ResearchCard title="Marketing playbook" icon={ArrowUpRight} iconColor="#a78bfa">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.marketing_playbook)}</p>
          </ResearchCard>

          <ResearchCard title="Financial snapshot" icon={TrendingUp} iconColor="#22c55e">
            <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap">{str(brief.financial_snapshot)}</p>
          </ResearchCard>

          {/* Competitive + Gaps */}
          <div className="grid gap-5 md:grid-cols-2">
            <ResearchCard title="Competitive landscape" icon={TrendingUp} iconColor="#3b82f6">
              <ul className="space-y-2">
                {arrStr(brief.competitive_landscape).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: '#3b82f6' }} />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="Gaps & weaknesses" icon={AlertTriangle} iconColor="#f59e0b">
              <ul className="space-y-2">
                {arrStr(brief.gaps_and_weaknesses).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: '#f59e0b' }} />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          {/* Improvement roadmap */}
          <ResearchCard title="Improvement roadmap" icon={Flag} iconColor="#e53935">
            <div className="space-y-3">
              {arrObj(brief.improvement_roadmap).map((row, i) => (
                <div key={i} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4" style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)' }}>
                  <div>
                    <span className="inline-block rounded-md px-2 py-0.5 text-xs font-bold mb-1" style={{ background: 'rgba(229,57,53,0.12)', color: '#e53935', border: '1px solid rgba(229,57,53,0.2)' }}>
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
            <ResearchCard title="Risks" icon={AlertTriangle} iconColor="#e53935">
              <ul className="space-y-2">
                {arrStr(brief.risks).map((x) => (
                  <li key={x} className="flex items-start gap-2 text-sm text-foreground/90">
                    <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: '#e53935' }} />
                    {x}
                  </li>
                ))}
              </ul>
            </ResearchCard>
            <ResearchCard title="KPI scorecard" icon={TrendingUp} iconColor="#22c55e">
              <ul className="space-y-2">
                {arrObj(brief.kpi_scorecard).map((row, i) => (
                  <li key={i} className="rounded-xl border px-3 py-2" style={{ background: 'rgba(255,255,255,0.03)', borderColor: 'rgba(255,255,255,0.07)' }}>
                    <span className="text-sm font-semibold text-foreground">{str(row.metric)}</span>
                    <span className="text-sm text-muted-foreground"> — {str(row.target_range)}</span>
                    <p className="text-xs text-muted-foreground mt-0.5">{str(row.why_it_matters)}</p>
                  </li>
                ))}
              </ul>
            </ResearchCard>
          </div>

          {/* Deals to win */}
          <section className="relative overflow-hidden rounded-2xl border p-5" style={{ background: 'linear-gradient(135deg, rgba(229,57,53,0.1) 0%, rgba(15,15,22,0.97) 60%)', borderColor: 'rgba(229,57,53,0.3)' }}>
            <div className="pointer-events-none absolute inset-0 opacity-20" style={{ background: 'radial-gradient(ellipse 60% 70% at 0% 0%, rgba(229,57,53,0.35), transparent 52%)' }} aria-hidden />
            <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] mb-3" style={{ color: '#e53935' }}>
              🎯 Deals to win — next 90 days
            </h3>
            <ul className="space-y-2">
              {arrStr(brief.deals_to_win_next_90_days).map((x) => (
                <li key={x} className="flex items-start gap-2 text-sm text-foreground">
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: '#e53935' }} />
                  {x}
                </li>
              ))}
            </ul>
          </section>

          <p className="text-right text-xs text-muted-foreground">Brief generated: {str(brief.generated_at)}</p>
        </div>
      )}
    </div>
  );
}

function ResearchCard({ title, icon: Icon, iconColor, children }: { title: string; icon: React.ElementType; iconColor: string; children: React.ReactNode }) {
  return (
    <section
      className="relative overflow-hidden rounded-2xl border p-5"
      style={{ background: 'rgba(255,255,255,0.02)', borderColor: 'rgba(255,255,255,0.08)', boxShadow: '0 8px 24px -12px rgba(0,0,0,0.4)' }}
    >
      <h3 className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] mb-4" style={{ color: 'rgba(255,255,255,0.45)' }}>
        <Icon className="h-3.5 w-3.5" style={{ color: iconColor }} />
        {title}
      </h3>
      {children}
    </section>
  );
}