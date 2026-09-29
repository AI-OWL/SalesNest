'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Sparkles, MapPin, Building2, Network } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HATCH_DEEP_PANEL_CLASS, TRAINING_HUB_SCENARIO_CTA_CLASSNAME } from '@/components/hatch/hatchUiTokens';
import { authFetch } from '@/lib/api/authFetch';
import { cn } from '@/lib/utils';
import {
  loadHatchResearchTarget,
  saveHatchResearchTarget,
  slugifyCompanyId,
  type HatchResearchTarget,
} from '@/lib/hatchResearchTarget';
import { getCompanyDna } from '@/features/hatch-admin/api';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ResearchLocalSalesPanel } from '@/features/hatch-admin/components/company-research/ResearchLocalSalesPanel';
import {
  ResearchOwnerBrief,
  type ResearchContextMeta,
} from '@/features/hatch-admin/components/company-research/ResearchOwnerBrief';

type Brief = Record<string, unknown>;


function defaultResearchTarget(): HatchResearchTarget {
  if (typeof window === 'undefined') return { companyLabel: '', companyId: 'company', location: '' };
  return loadHatchResearchTarget() ?? { companyLabel: '', companyId: 'company', location: '' };
}

export default function CompanyResearchPage() {
  const [target, setTarget] = useState<HatchResearchTarget>(defaultResearchTarget);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [intelRunning, setIntelRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [industryBadge, setIndustryBadge] = useState<string | null>(null);
  const [contextMeta, setContextMeta] = useState<ResearchContextMeta | null>(null);
  const [docUploading, setDocUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = loadHatchResearchTarget();
      const dna = await getCompanyDna();
      if (cancelled) return;

      const fromDna = dna.data?.industry?.trim();
      if (fromDna) {
        setIndustryBadge(fromDna);
      } else {
        const res = await authFetch<{
          industry_id: string;
          industry_label?: string | null;
        }>('/api/user/industry-context');
        if (!cancelled && !res.error && res.data) {
          const match = INDUSTRY_CONTEXTS.find((c) => c.id === res.data!.industry_id);
          const label = res.data.industry_label?.trim();
          setIndustryBadge(label && label.length > 0 ? label : match?.label ?? null);
        }
      }

      if (saved?.companyLabel?.trim()) return;
      if (dna.data?.company_name) {
        const label = dna.data.company_name.trim();
        const id = slugifyCompanyId(label);
        const next = { companyLabel: label, companyId: id, location: '' };
        setTarget(next);
        saveHatchResearchTarget(next);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const companyId = target.companyId.trim() || 'company';

  const loadReport = useCallback(async () => {
    const res = await authFetch<Record<string, unknown>>(
      `/api/hatch/admin/company-intelligence/${encodeURIComponent(companyId)}`,
    );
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
  }, [companyId]);

  const loadBrief = useCallback(async () => {
    const res = await authFetch<{ brief?: Brief }>(
      `/api/hatch/admin/company-intelligence/research-brief/${encodeURIComponent(companyId)}`,
    );
    if (res.status === 404) {
      setBrief(null);
      return;
    }
    if (res.data?.brief) setBrief(res.data.brief);
  }, [companyId]);

  const loadContextMeta = useCallback(async () => {
    const res = await authFetch<ResearchContextMeta>(
      `/api/hatch/admin/company-intelligence/research-context/${encodeURIComponent(companyId)}`,
    );
    if (res.error || !res.data) {
      setContextMeta(null);
      return;
    }
    setContextMeta(res.data);
  }, [companyId]);

  const initialLoad = useCallback(async () => {
    setLoading(true);
    setError(null);
    await loadReport();
    await loadBrief();
    await loadContextMeta();
    setLoading(false);
  }, [loadReport, loadBrief, loadContextMeta]);

  useEffect(() => {
    void initialLoad();
  }, [initialLoad]);

  const applyResearchTarget = () => {
    const label = target.companyLabel.trim();
    if (!label) {
      setError('Enter a company name to run research.');
      return;
    }
    const id = slugifyCompanyId(label);
    const next: HatchResearchTarget = {
      companyLabel: label,
      companyId: id,
      location: target.location.trim(),
    };
    setTarget(next);
    saveHatchResearchTarget(next);
    setBrief(null);
    setReport(null);
    /* Data reload runs via useEffect when `companyId` updates */
  };

  const runIntelligencePipeline = async () => {
    const label = target.companyLabel.trim();
    if (!label) {
      setError('Enter a company name first.');
      return;
    }
    const id = slugifyCompanyId(label);
    const next: HatchResearchTarget = {
      companyLabel: label,
      companyId: id,
      location: target.location.trim(),
    };
    setTarget(next);
    saveHatchResearchTarget(next);

    setIntelRunning(true);
    setError(null);
    const start = await authFetch<{ task_id: string }>('/api/hatch/admin/company-intelligence/generate', {
      method: 'POST',
      body: JSON.stringify({
        company_id: id,
        force_refresh: true,
        location: next.location || null,
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (start.error || !start.data?.task_id) {
      setError(start.error || 'Could not start intelligence generation');
      setIntelRunning(false);
      return;
    }
    if (start.data.task_id === 'ready') {
      const snap = await authFetch<Record<string, unknown>>(
        `/api/hatch/admin/company-intelligence/${encodeURIComponent(id)}`,
      );
      if (snap.status === 404) setReport(null);
      else if (snap.data) {
        setReport(snap.data);
        setError(null);
      }
      setIntelRunning(false);
      return;
    }
    for (let i = 0; i < 80; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const st = await authFetch<{ status: string; error?: string | null }>(
        `/api/hatch/admin/company-intelligence/status/${start.data.task_id}`,
      );
      if (st.data?.status === 'failed') {
        setError(
          st.data.error ||
            'Intelligence generation failed (timeouts can occur on slow networks — retry, or check OPENAI_API_KEY).',
        );
        setIntelRunning(false);
        return;
      }
      if (st.data?.status === 'complete') break;
    }
    const snap = await authFetch<Record<string, unknown>>(
      `/api/hatch/admin/company-intelligence/${encodeURIComponent(id)}`,
    );
    if (snap.status === 404) setReport(null);
    else if (snap.error || !snap.data) {
      setError(snap.error || 'Failed to load intelligence');
      setReport(null);
    } else {
      setReport(snap.data);
      setError(null);
    }
    setIntelRunning(false);
  };

  const generateBrief = async (force: boolean) => {
    setGenerating(true);
    setError(null);
    const res = await authFetch<{ brief?: Brief; status?: string }>('/api/hatch/admin/company-intelligence/research-brief', {
      method: 'POST',
      body: JSON.stringify({ company_id: companyId, force_refresh: force }),
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.error || !res.data?.brief) {
      setError(res.error || 'Could not generate research brief. Ensure company intelligence exists.');
      setGenerating(false);
      return;
    }
    setBrief(res.data.brief);
    setGenerating(false);
  };

  const uploadResearchDoc = async (file: File) => {
    setDocUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    const res = await authFetch<{ status?: string }>(
      `/api/hatch/admin/company-intelligence/research-context/${encodeURIComponent(companyId)}`,
      { method: 'POST', body: fd },
    );
    setDocUploading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    await loadContextMeta();
    setBrief(null);
  };

  const clearResearchContext = async () => {
    setDocUploading(true);
    setError(null);
    const res = await authFetch(
      `/api/hatch/admin/company-intelligence/research-context/${encodeURIComponent(companyId)}`,
      { method: 'DELETE' },
    );
    setDocUploading(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    await loadContextMeta();
    setBrief(null);
  };

  const str = (v: unknown) => (typeof v === 'string' ? v : v != null ? JSON.stringify(v) : '');
  const arrObj = (v: unknown): Record<string, unknown>[] => Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  const arrStr = (v: unknown): string[] => Array.isArray(v) ? (v as string[]) : [];

  return (
    <HatchLeadLibraryPageChrome>
      <HatchPageHeader
        badge={industryBadge ?? undefined}
        badgeIcon={<Sparkles className="h-3 w-3" />}
        title="Company research"
        description="Run intelligence, upload internal PDFs/DOCX for accuracy, then open the Hatch brief: overview, senior sales analyst brain, marketing lab, and manager ready priorities. Owner only."
        backHref="/workspace"
        backLabel="Back to Command Center"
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
              <span className="ml-2">Regenerate Hatch brief</span>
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

      <section
        className={cn(
          'relative z-0 overflow-hidden rounded-2xl p-4 sm:p-5',
          HATCH_DEEP_PANEL_CLASS,
          'ring-1 ring-black/[0.03] dark:ring-white/[0.06]',
        )}
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-3 sm:flex sm:flex-wrap sm:items-end sm:gap-4">
            <div className="min-w-[200px] flex-1 space-y-2">
              <Label htmlFor="cr-company" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Company name
              </Label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="cr-company"
                  value={target.companyLabel}
                  onChange={(e) => setTarget((t) => ({ ...t, companyLabel: e.target.value }))}
                  placeholder="e.g. KIA America"
                  className="rounded-xl pl-9"
                  autoComplete="organization"
                />
              </div>
            </div>
            <div className="min-w-[200px] flex-1 space-y-2">
              <Label htmlFor="cr-location" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Primary market / location
              </Label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="cr-location"
                  value={target.location}
                  onChange={(e) => setTarget((t) => ({ ...t, location: e.target.value }))}
                  placeholder="e.g. Greater Los Angeles"
                  className="rounded-xl pl-9"
                />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" className="rounded-xl" onClick={() => applyResearchTarget()}>
              Save target
            </Button>
            <Button
              type="button"
              className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'min-h-9 px-4 py-2 text-xs sm:text-sm')}
              disabled={intelRunning || !target.companyLabel.trim()}
              onClick={() => void runIntelligencePipeline()}
            >
              {intelRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span className="ml-2">{intelRunning ? 'Generating…' : 'Run intelligence'}</span>
            </Button>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Research is keyed as <code className="rounded bg-muted px-1 py-0.5 font-mono text-sn-xs">{companyId}</code>
          . Industry from signup still applies; location sharpens regional demand and showroom context.
        </p>
      </section>

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading…
        </div>
      )}

      {!loading && !report && (
        <div className={cn('relative z-0 p-8 text-center', HATCH_DEEP_PANEL_CLASS, 'ring-1 ring-black/[0.03] dark:ring-white/[0.05]')}>
          <p className="text-muted-foreground">
            No intelligence snapshot for this target yet. Run <strong className="text-foreground">Run intelligence</strong>{' '}
            above (or open the data hub), then generate your owner brief.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'min-h-9 px-4 py-2 text-xs sm:text-sm')}
              disabled={intelRunning || !target.companyLabel.trim()}
              onClick={() => void runIntelligencePipeline()}
            >
              {intelRunning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span className="ml-2">Run intelligence</span>
            </Button>
            <Button type="button" variant="outline" className="min-h-9 rounded-xl" asChild>
              <Link href="/hatch/admin/company-intelligence">Charts &amp; raw data</Link>
            </Button>
          </div>
        </div>
      )}

      {!loading && report && (
        <Tabs
          defaultValue={
            report.local_sales_intelligence &&
            typeof report.local_sales_intelligence === 'object' &&
            !('error' in (report.local_sales_intelligence as object))
              ? 'local'
              : 'national'
          }
          className="w-full space-y-6"
        >
          <TabsList className="grid h-auto min-h-[3rem] w-full grid-cols-1 gap-2 p-1.5 sm:grid-cols-2">
            <TabsTrigger value="local" className="rounded-lg py-2.5">
              Local &amp; floor playbook
            </TabsTrigger>
            <TabsTrigger value="national" className="rounded-lg py-2.5">
              Nationwide intelligence
            </TabsTrigger>
          </TabsList>

          <TabsContent value="local" className="mt-0 space-y-4 outline-none">
            {report.local_sales_intelligence && typeof report.local_sales_intelligence === 'object' ? (
              <ResearchLocalSalesPanel
                local={report.local_sales_intelligence as Record<string, unknown>}
                locationLabel={target.location}
              />
            ) : (
              <div
                className={cn(
                  'rounded-2xl border border-dashed border-border/80 bg-muted/20 px-6 py-10 text-center',
                  'dark:bg-muted/10',
                )}
              >
                <MapPin className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden />
                <p className="mt-4 text-base font-semibold text-foreground">Local layer not generated yet</p>
                <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                  Enter a <strong className="text-foreground">Primary market / location</strong> (metro, region, or city)
                  in the form above, then run <strong className="text-foreground">Run intelligence</strong>. We&apos;ll
                  add local competitors (including emerging entrants), buyer personas, a mind map, and floor coaching
                  tailored to that trade area.
                </p>
              </div>
            )}
          </TabsContent>

          <TabsContent value="national" className="mt-0 space-y-5 outline-none">
            <div
              className={cn(
                'relative z-0 overflow-hidden rounded-2xl border border-border/60',
                HATCH_DEEP_PANEL_CLASS,
                'ring-1 ring-black/[0.03] dark:ring-white/[0.06]',
              )}
            >
              <div className="border-b border-border/50 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-2">
                  <Network className="h-5 w-5 text-sky-600 dark:text-sky-400" aria-hidden />
                  <h3 className="text-sm font-semibold text-foreground">National snapshot (from intelligence run)</h3>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Use this for OEM positioning; pair with the Local tab for showroom execution.
                </p>
              </div>
              <div className="space-y-5 px-5 py-5 sm:px-6">
                {arrStr((report as Record<string, unknown>).headline_insights).length > 0 ? (
                  <div>
                    <p className="text-sn-xs font-bold uppercase tracking-wide text-muted-foreground">Headline insights</p>
                    <ul className="mt-2 space-y-2">
                      {arrStr((report as Record<string, unknown>).headline_insights).map((x) => (
                        <li key={x} className="flex gap-2 text-sm text-foreground/90">
                          <span className="text-sky-600 dark:text-sky-400">→</span>
                          <span>{x}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {(report as Record<string, unknown>).overview_ai_analysis ? (
                  <div>
                    <p className="text-sn-xs font-bold uppercase tracking-wide text-muted-foreground">Hatch overview</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                      {str((report as Record<string, unknown>).overview_ai_analysis)}
                    </p>
                  </div>
                ) : null}
                {(report as Record<string, unknown>).competitive_usa_narrative ? (
                  <div>
                    <p className="text-sn-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Competitive USA narrative
                    </p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">
                      {str((report as Record<string, unknown>).competitive_usa_narrative)}
                    </p>
                  </div>
                ) : null}
                {arrStr((report as Record<string, unknown>).dealer_implications).length > 0 ? (
                  <div>
                    <p className="text-sn-xs font-bold uppercase tracking-wide text-muted-foreground">
                      Dealer implications
                    </p>
                    <ul className="mt-2 space-y-2">
                      {arrStr((report as Record<string, unknown>).dealer_implications).map((x) => (
                        <li
                          key={x}
                          className="rounded-lg border border-border/50 bg-muted/25 px-3 py-2 text-sm dark:bg-muted/10"
                        >
                          {x}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      )}

      {!loading && report && !brief && (
        <div className={cn('relative z-0 overflow-hidden p-10 text-center', HATCH_DEEP_PANEL_CLASS, 'ring-1 ring-black/[0.03] dark:ring-white/[0.05]')}>
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--sn-red-border)]/40 bg-[var(--sn-red-soft)] shadow-sm ring-1 ring-[var(--sn-red)]/10">
            <Sparkles className="h-7 w-7 text-[var(--sn-red)]" />
          </div>
          <p className="text-lg font-bold text-foreground">Generate your owner brief</p>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
            We&apos;ll combine the cached intelligence snapshot for {target.companyLabel || 'your company'} with your
            Company Information and any documents you uploaded (see <strong className="text-foreground">Your docs</strong> in the
            brief) into a structured GM-ready analysis.
          </p>
          <Button
            type="button"
            className={cn(TRAINING_HUB_SCENARIO_CTA_CLASSNAME, 'mt-6 min-h-10 px-5 py-2.5 text-sm')}
            disabled={generating}
            onClick={() => void generateBrief(false)}
          >
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            <span className="ml-2">Generate Hatch research brief</span>
          </Button>
        </div>
      )}

      {brief && (
        <ResearchOwnerBrief
          brief={brief}
          companyId={companyId}
          contextMeta={contextMeta}
          uploadBusy={docUploading}
          onUploadFile={(f) => void uploadResearchDoc(f)}
          onClearContext={() => void clearResearchContext()}
        />
      )}

    </HatchLeadLibraryPageChrome>
  );
}

