'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { BarChart2, Check, ChevronLeft, Database, FileText, LineChart, Loader2, MessageSquare, Sparkles } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HATCH_COMMAND_DEEP_TILE_CLASS } from '@/components/hatch/hatchUiTokens';
import { getCrmEnrichmentStatus, startCrmEnrichment, type CrmEnrichmentStatusApi } from '@/features/hatch-admin/api';
import { clearReturnToForOAuthState } from '@/lib/crmOAuthReturnTo';
import type { CRMProvider } from '@/types';

const TIMELINE_OPTIONS = [30, 60, 90, 180] as const;
const SKIP_KEY = 'hatch_crm_deal_insights_dismissed';
const CONNECTIONS_FETCH_TIMEOUT_MS = 2500;

const PROVIDER_LABEL: Record<string, string> = {
  hubspot: 'HubSpot',
  salesforce: 'Salesforce',
  followupboss: 'Follow Up Boss',
};

const STATE2_BENEFIT_ROWS: { Icon: typeof MessageSquare; label: string }[] = [
  { Icon: MessageSquare, label: 'Objections extracted from closed-lost deal reasons' },
  { Icon: FileText, label: 'Buyer language patterns from deal notes' },
  { Icon: BarChart2, label: 'Win/loss breakdown by pipeline stage' },
  { Icon: LineChart, label: 'Competitor mentions found in lost deals' },
];

function hasHubSpotOrSalesforce(connections: { provider: string; status: string }[]) {
  return connections.some((c) => c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce'));
}

function isCrmEnrichmentServerDenied(err: string | null | undefined): boolean {
  if (!err) return false;
  return err.toLowerCase().includes('no crm connected');
}

/** Centered page wrapper matching onboarding style */
function PageShell({ children }: { children: ReactNode }) {
  return <div className="w-full max-w-2xl mx-auto px-4 py-6 sm:px-0">{children}</div>;
}

/** Onboarding-style centered header */
function PageHeader({ title, subtitle, eyebrow }: { title: string; subtitle: string; eyebrow?: string }) {
  return (
    <div className="text-center mb-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
        {eyebrow ?? 'Program admin · Deal intelligence'}
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
    </div>
  );
}

function BackToCompanyDna({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="mb-6 -ml-1 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
      Back to Company DNA
    </Link>
  );
}

export function CrmEnrichmentPage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { getToken } = useAuthStore();
  const { connections, fetchConnections, startOAuthFlow, completeOAuthFlow, connecting } = useCRMStore();
  const { fetchCompanyDna, companyDna } = useHatchAdminStore();

  const [crmStatus, setCrmStatus] = useState<CrmEnrichmentStatusApi | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [timelineDays, setTimelineDays] = useState<30 | 60 | 90 | 180>(90);
  const [startLoading, setStartLoading] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [needsCrmReconnect, setNeedsCrmReconnect] = useState(false);
  const [crmTrustedByParam, setCrmTrustedByParam] = useState(false);
  const [paramSuccessFlash, setParamSuccessFlash] = useState(false);
  const [dnaSavedFlash, setDnaSavedFlash] = useState(false);

  const loadStatus = useCallback(async () => {
    const r = await getCrmEnrichmentStatus();
    if (r.data && !r.error) { setCrmStatus(r.data); }
    else { setCrmStatus({ status: 'not_started', timeline_days: 0, deals_analyzed: 0, objections_found: 0, win_rate: 0, updated_at: '', error: null }); }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let successTimer: ReturnType<typeof setTimeout> | undefined;
    let dnaSavedTimer: ReturnType<typeof setTimeout> | undefined;
    setStatusLoading(true);
    void (async () => {
      if (typeof window === 'undefined') { setStatusLoading(false); return; }
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('dnaSaved') === '1') {
        if (!cancelled) setDnaSavedFlash(true);
        dnaSavedTimer = setTimeout(() => { if (!cancelled) setDnaSavedFlash(false); }, 8000);
        if (!sp.get('callback')) {
          const clean = new URLSearchParams(sp.toString());
          clean.delete('dnaSaved');
          const q = clean.toString();
          window.history.replaceState({}, '', q ? `${window.location.pathname}?${q}` : window.location.pathname);
        }
      }
      const fromParam = sp.get('connected') === 'true';
      if (fromParam) {
        setCrmTrustedByParam(true); setNeedsCrmReconnect(false); setParamSuccessFlash(true);
        successTimer = setTimeout(() => { if (!cancelled) setParamSuccessFlash(false); }, 1000);
        if (!sp.get('callback')) window.history.replaceState({}, '', window.location.pathname);
      }
      const token = await getToken();
      if (!token) { if (!cancelled) setStatusLoading(false); return; }
      if (fromParam) {
        try { await loadStatus(); } catch { /* */ }
        if (cancelled) return;
        void fetchConnections(token);
        setStatusLoading(false); return;
      }
      try { await Promise.race([fetchConnections(token), new Promise<void>((resolve) => { window.setTimeout(resolve, CONNECTIONS_FETCH_TIMEOUT_MS); })]); } catch { /* */ }
      if (cancelled) return;
      try { await loadStatus(); } catch { /* */ }
      if (!cancelled) setStatusLoading(false);
    })();
    return () => {
      cancelled = true;
      if (successTimer) clearTimeout(successTimer);
      if (dnaSavedTimer) clearTimeout(dnaSavedTimer);
    };
  }, [getToken, fetchConnections, loadStatus]);

  useEffect(() => {
    if (crmStatus?.status !== 'pending') return;
    const t = setInterval(() => { void loadStatus(); }, 3000);
    return () => clearInterval(t);
  }, [crmStatus?.status, loadStatus]);

  useEffect(() => { if (crmStatus?.status === 'complete') void fetchCompanyDna({ silent: true }); }, [crmStatus?.status, fetchCompanyDna]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof window === 'undefined') return;
      if (!window.location.pathname.includes('crm-enrichment')) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('callback') !== 'true') return;
      const code = params.get('code'); const state = params.get('state');
      if (!code || !state) return;
      let provider = params.get('provider') as CRMProvider | null;
      if (!provider) provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null;
      if (!provider) return;
      const processedKey = `oauth_processed_${code}`;
      if (sessionStorage.getItem(processedKey)) return;
      sessionStorage.setItem(processedKey, 'true');
      const token = await getToken();
      if (!token || cancelled) { sessionStorage.removeItem(processedKey); return; }
      try {
        await completeOAuthFlow(provider, code, state, token);
        if (cancelled) return;
        try { sessionStorage.removeItem('sn_crm_oauth_next'); } catch { /* */ }
        clearReturnToForOAuthState(state);
        localStorage.removeItem('crm_oauth_provider'); localStorage.removeItem('crm_oauth_state');
        await fetchConnections(token);
        setCrmTrustedByParam(true); setParamSuccessFlash(true);
        window.setTimeout(() => setParamSuccessFlash(false), 1000);
        setNeedsCrmReconnect(false);
        await loadStatus();
        void fetchCompanyDna({ silent: true });
        window.history.replaceState({}, '', window.location.pathname);
      } catch (e) { sessionStorage.removeItem(processedKey); setCrmTrustedByParam(false); console.error('CRM OAuth callback failed:', e); }
    };
    void run();
    return () => { cancelled = true; };
  }, [getToken, completeOAuthFlow, fetchConnections, loadStatus, fetchCompanyDna]);

  const hasCrmConnection = hasHubSpotOrSalesforce(connections);
  const connectedForUi = hasCrmConnection || crmTrustedByParam;
  const showConnectFlow = !connectedForUi || (needsCrmReconnect && !crmTrustedByParam);
  const st = crmStatus?.status ?? 'not_started';

  const topObjections = useMemo((): string[] => {
    const crm = companyDna?.ai_insights && (companyDna.ai_insights as Record<string, unknown>)['crm_enrichment'];
    if (!crm || typeof crm !== 'object') return [];
    const arr = (crm as { crm_objections?: unknown }).crm_objections;
    if (!Array.isArray(arr)) return [];
    return arr.filter((x) => typeof x === 'string' && (x as string).trim()).map((x) => (x as string).trim()).slice(0, 3);
  }, [companyDna?.ai_insights]);

  const handleStartOAuth = async (provider: CRMProvider) => {
    const token = await getToken();
    if (!token) return;
    setStartError(null);
    try {
      await startOAuthFlow(provider, token, { returnTo: paths.crmEnrichment });
    } catch (e) { setStartError(e instanceof Error ? e.message : 'Could not start OAuth'); }
  };

  const markSkipped = () => {
    try { localStorage.setItem(SKIP_KEY, '1'); } catch { /* */ }
    router.push(paths.configure);
  };

  const onAnalyze = async () => {
    setStartError(null); setStartLoading(true);
    const r = await startCrmEnrichment(timelineDays);
    if (r.error) {
      if (isCrmEnrichmentServerDenied(r.error)) setNeedsCrmReconnect(true);
      setStartError(r.error); setStartLoading(false); return;
    }
    setNeedsCrmReconnect(false);
    await loadStatus();
    setStartLoading(false);
  };

  const dnaSavedBanner = dnaSavedFlash ? (
    <div
      className="mb-6 flex w-full items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-left text-sm [text-wrap:pretty] text-foreground sm:items-center"
      role="status"
    >
      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 sm:mt-0" strokeWidth={2.5} aria-hidden />
      <span>
        <span className="font-semibold">Success.</span> Your company DNA is saved. You can start or review deal analysis below.
      </span>
    </div>
  ) : null;

  if (statusLoading) {
    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        {dnaSavedBanner}
        <div className="flex min-h-[320px] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </PageShell>
    );
  }

  // ─── State 1: No CRM / reconnect ────────────────────────────────────────────
  if (showConnectFlow) {
    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        <PageHeader
          eyebrow="Setup wizard · Deal intelligence"
          title="Enrich with real deal data"
          subtitle="Connect your CRM to pull objections, win patterns, and competitive intelligence from your closed deals"
        />
        {dnaSavedBanner}
        <div className={cn('rounded-2xl border border-border/80 p-8 text-center', HATCH_COMMAND_DEEP_TILE_CLASS)}>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
            <Database className="h-6 w-6 text-muted-foreground" />
          </div>
          {needsCrmReconnect && hasCrmConnection ? (
            <>
              <h2 className="mt-4 text-lg font-semibold text-foreground">Reconnect your CRM</h2>
              <p className="mt-2 text-sm text-muted-foreground">Your saved credentials have expired. Reconnect to continue.</p>
            </>
          ) : (
            <>
              <h2 className="mt-4 text-lg font-semibold text-foreground">No CRM connected</h2>
              <p className="mt-2 text-sm text-muted-foreground">Connect HubSpot or Salesforce to pull real deal data</p>
            </>
          )}
          {startError ? <p className="mt-3 text-xs text-destructive">{startError}</p> : null}
          <div className="mt-6 flex flex-col gap-2">
            <Button type="button" variant="outline" className="h-12 w-full justify-center gap-2 rounded-xl text-sm font-medium" onClick={() => void handleStartOAuth('hubspot')} disabled={!!connecting}>
              {connecting === 'hubspot' ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>🟠</span>}HubSpot
            </Button>
            <Button type="button" variant="outline" className="h-12 w-full justify-center gap-2 rounded-xl text-sm font-medium" onClick={() => void handleStartOAuth('salesforce')} disabled={!!connecting}>
              {connecting === 'salesforce' ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>☁️</span>}Salesforce
            </Button>
            <Button type="button" variant="outline" className="h-12 w-full justify-center gap-2 rounded-xl text-sm font-medium" onClick={() => router.push('/settings/integrations')}>
              <span>🔵</span>Pipedrive <span className="text-xs font-normal text-muted-foreground">— more in Integrations</span>
            </Button>
          </div>
          {needsCrmReconnect && hasCrmConnection ? (
            <button type="button" className="mt-4 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline" onClick={() => { setNeedsCrmReconnect(false); setStartError(null); }}>
              I already reconnected — try the analyze step again
            </button>
          ) : null}
          <div className="mt-8 border-t border-border/60 pt-5">
            <button type="button" onClick={markSkipped} className="text-sm font-medium text-primary hover:underline underline-offset-2">
              Skip for now →
            </button>
          </div>
        </div>
      </PageShell>
    );
  }

  // ─── State: Failed ───────────────────────────────────────────────────────────
  if (st === 'failed' && !startLoading) {
    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        {dnaSavedBanner}
        <PageHeader title="Analysis failed" subtitle="Something went wrong while analyzing your deals" />
        <div className={cn('rounded-2xl border border-destructive/30 bg-destructive/5 p-8 text-center', HATCH_COMMAND_DEEP_TILE_CLASS)}>
          {crmStatus?.error ? <p className="text-sm text-destructive/90 mb-6">{crmStatus.error}</p> : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button type="button" className="rounded-xl shadow-btn-3d" onClick={() => { void (async () => { setStartLoading(true); setStartError(null); const r = await startCrmEnrichment(timelineDays); if (r.error) { if (isCrmEnrichmentServerDenied(r.error)) setNeedsCrmReconnect(true); setStartError(r.error); setStartLoading(false); return; } setNeedsCrmReconnect(false); await loadStatus(); setStartLoading(false); })(); }}>
              Retry analysis
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.push(paths.configure)}>Skip for now →</Button>
          </div>
        </div>
      </PageShell>
    );
  }

  // ─── State 2: Connected, not started ────────────────────────────────────────
  if (st === 'not_started') {
    const conn = connections.find((c) => c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce'));
    const provGuess = typeof window !== 'undefined' ? localStorage.getItem('crm_oauth_provider') : null;
    const name = conn ? (PROVIDER_LABEL[conn.provider] ?? conn.provider) : crmTrustedByParam && (provGuess === 'hubspot' || provGuess === 'salesforce') ? (PROVIDER_LABEL[provGuess] ?? provGuess) : 'CRM';

    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        <PageHeader title="Enrich with real deal data" subtitle="Analyze your pipeline to find actual objections, win patterns, and competitive intelligence" />
        {dnaSavedBanner}
        {paramSuccessFlash ? (
          <div className="mb-6 flex items-center justify-center gap-2 rounded-xl border border-border/60 bg-card px-4 py-3 text-sm font-medium text-foreground" role="status">
            <span className="h-2 w-2 rounded-full [background-color:hsl(var(--success))]" aria-hidden />
            Connected! Ready to analyze
          </div>
        ) : null}

        <div className={cn('rounded-2xl border border-border/80 p-6 sm:p-8', HATCH_COMMAND_DEEP_TILE_CLASS)}>
          {/* Connected badge */}
          <div className="inline-flex items-center gap-2.5 rounded-full border border-border/80 bg-card/60 px-3.5 py-2 text-sm text-foreground" role="status">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary ring-2 ring-primary/25" aria-hidden />
            <span className="font-medium">{name}</span>
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Connected</span>
          </div>

          {/* Timeline selector */}
          <p className="mt-6 text-sm font-medium text-foreground">Choose your time range</p>
          <div className="mt-2 flex w-full rounded-xl border border-border/80 bg-muted/30 p-1">
            {TIMELINE_OPTIONS.map((d) => (
              <button key={d} type="button" onClick={() => setTimelineDays(d)} className={cn('flex-1 rounded-lg py-2.5 text-center text-xs font-medium transition-all', timelineDays === d ? 'bg-card text-foreground shadow-sm ring-1 ring-border/70' : 'text-muted-foreground hover:text-foreground')}>
                {d} days
              </button>
            ))}
          </div>

          {/* Benefits */}
          <div className="mt-6 rounded-xl border border-border/60 bg-muted/20 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground mb-3">What you&rsquo;ll get</p>
            <ul className="space-y-0">
              {STATE2_BENEFIT_ROWS.map(({ Icon, label: rowLabel }, idx) => (
                <li key={rowLabel} className={cn('flex items-center gap-3 py-2.5 text-sm text-foreground/90', idx < STATE2_BENEFIT_ROWS.length - 1 && 'border-b border-border/40')}>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card"><Icon className="h-3.5 w-3.5 text-primary" /></span>
                  {rowLabel}
                </li>
              ))}
            </ul>
          </div>

          {startError ? <p className="mt-4 text-sm text-destructive">{startError}</p> : null}

          {/* CTA */}
          <div className="mt-8 flex flex-col gap-3">
            <Button type="button" className="h-12 w-full rounded-xl shadow-btn-3d text-sm" onClick={() => void onAnalyze()} disabled={startLoading}>
              {startLoading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Starting&hellip;</> : <>Analyze last {timelineDays} days of deals <Sparkles className="ml-2 h-4 w-4" /></>}
            </Button>
            <button type="button" onClick={markSkipped} className="text-sm font-medium text-muted-foreground hover:text-foreground">Skip for now →</button>
          </div>
        </div>
      </PageShell>
    );
  }

  // ─── State 3: Pending ────────────────────────────────────────────────────────
  if (st === 'pending') {
    const tdays = crmStatus?.timeline_days || timelineDays;
    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        {dnaSavedBanner}
        <div className="flex min-h-[400px] flex-col items-center justify-center text-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <p className="mt-5 text-lg font-semibold text-foreground">Analyzing your last {tdays} days of deals&hellip;</p>
          <p className="mt-2 text-sm text-muted-foreground">This takes 20–40 seconds</p>
          {(crmStatus?.deals_analyzed ?? 0) > 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Found {crmStatus?.deals_analyzed} deals so far&hellip;</p>
          ) : null}
        </div>
      </PageShell>
    );
  }

  // ─── State 4: Complete ───────────────────────────────────────────────────────
  if (st === 'complete') {
    const win = crmStatus?.win_rate;
    const completeConn = connections.find((c) => c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce'));
    const providerNameForHeader = completeConn ? (PROVIDER_LABEL[completeConn.provider] ?? completeConn.provider) : 'CRM';
    const td = crmStatus?.timeline_days;
    const timelineN = typeof td === 'number' && td > 0 ? td : 90;
    const winNum = win != null && !Number.isNaN(Number(win)) ? Number(win) : null;
    const hasWin = winNum !== null;
    const pipelineInsightLines: string[] = [];
    if (hasWin && winNum === 0) pipelineInsightLines.push('All analyzed deals were closed-lost — pricing or timing may be the primary blocker');
    else if (hasWin && winNum > 0) pipelineInsightLines.push(`Win rate of ${winNum.toFixed(1)}% across analyzed deals`);
    pipelineInsightLines.push('These objections have been added to your Company DNA automatically');

    return (
      <PageShell>
        <BackToCompanyDna href={paths.dna} />
        {dnaSavedBanner}
        {/* Header */}
        <div className="text-center mb-8">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Setup wizard · Deal intelligence</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Your pipeline, analyzed</h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">We found real objections and patterns from your {providerNameForHeader} deals</p>
          {/* Success pill */}
          <div className="mt-4 flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card px-4 py-2 text-xs font-medium text-foreground" role="status">
              <span className="h-2 w-2 shrink-0 rounded-full [background-color:hsl(var(--success))] ring-1 ring-green-500/30" aria-hidden />
              {providerNameForHeader} · {timelineN} days · Analysis complete
            </span>
          </div>
        </div>

        {/* Stats row — single bordered container */}
        <div className="flex w-full overflow-hidden rounded-2xl border border-border/80">
          {[
            { label: 'Deals analyzed', value: String(crmStatus?.deals_analyzed ?? 0), sub: `Last ${timelineN} days` },
            { label: 'Objections found', value: String(crmStatus?.objections_found ?? 0), sub: 'From closed-lost reasons' },
            { label: 'Win rate', value: hasWin && winNum !== null ? `${winNum.toFixed(1)}%` : '0', sub: 'Across analyzed deals' },
          ].map((stat, i, arr) => (
            <div key={stat.label} className={cn('flex-1 px-5 py-5 text-center', i < arr.length - 1 && 'border-r border-border/80')}>
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{stat.label}</p>
              <p className="mt-2 text-3xl font-semibold tabular-nums tracking-tight text-foreground">{stat.value}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* Two column cards */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Objections card */}
          <div className={cn('rounded-2xl border border-border/80 p-5', HATCH_COMMAND_DEEP_TILE_CLASS)}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-3">Objections from real deals</p>
            {topObjections.length > 0 ? (
              <ul role="list">
                {topObjections.map((o, i) => (
                  <li key={o + String(i)} className="flex items-start justify-between gap-3 border-b border-border/50 py-3 first:pt-0 last:border-0 last:pb-0">
                    <span className="min-w-0 text-sm leading-snug text-foreground/95">{o}</span>
                    <span className="shrink-0 rounded-md border border-border/80 bg-muted/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">CRM</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No objections in this run.</p>
            )}
            {topObjections.length > 0 && topObjections.length < 3 ? (
              <p className="mt-3 text-xs italic text-muted-foreground/80">Add more deals to find more patterns</p>
            ) : null}
          </div>

          {/* Insights card */}
          <div className={cn('rounded-2xl border border-border/80 p-5', HATCH_COMMAND_DEEP_TILE_CLASS)}>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground mb-3">Pipeline insights</p>
            <ul className="space-y-3">
              {pipelineInsightLines.map((line, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary ring-1 ring-primary/30" aria-hidden />
                  <span className="min-w-0 text-foreground/90">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col gap-4">
          <Button className="h-12 w-full rounded-xl shadow-btn-3d text-sm" type="button" onClick={() => router.push(paths.configure)}>
            Continue to training setup →
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            Objections saved to Company DNA ·{' '}
            <Link href={paths.dna} className="font-medium text-primary hover:underline underline-offset-2">View in DNA →</Link>
          </p>
        </div>
      </PageShell>
    );
  }

  return null;
}