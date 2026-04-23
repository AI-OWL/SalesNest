'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  BarChart2,
  Database,
  FileText,
  LineChart,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  HATCH_BENTO_TILE_CLASS,
  HATCH_COMMAND_DEEP_TILE_CLASS,
  HATCH_STAT_CARD_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';
import {
  getCrmEnrichmentStatus,
  startCrmEnrichment,
  type CrmEnrichmentStatusApi,
} from '@/features/hatch-admin/api';
import { HatchSetupProgressBar, HatchSetupWizardFrame } from '@/components/hatch/HatchSetupProgressBar';
import { clearReturnToForOAuthState } from '@/lib/crmOAuthReturnTo';
import type { CRMProvider } from '@/types';

const TIMELINE_OPTIONS = [30, 60, 90, 180] as const;
const SKIP_KEY = 'hatch_crm_deal_insights_dismissed';
/** One-shot GET /api/crm/connections when no `?connected=true` (avoids stuck “no CRM” on slow or stale first fetch). */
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
  return connections.some(
    (c) =>
      c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce')
  );
}

/** POST /crm-enrichment/start returns 400 when there is no row or no saved OAuth tokens. */
function isCrmEnrichmentServerDenied(err: string | null | undefined): boolean {
  if (!err) return false;
  return err.toLowerCase().includes('no crm connected');
}

function PageHeader() {
  return (
    <header className="text-center mb-6 sm:mb-8">
      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">Setup wizard</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
        Enrich with real deal data
      </h1>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
        Analyze your pipeline to find actual objections, win patterns, and competitive intelligence from
        closed deals
      </p>
    </header>
  );
}

function SetupWiring({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '';
  const isSetup = pathname.startsWith('/hatch/setup');
  if (!isSetup) {
    return <div className="w-full max-w-2xl mx-auto">{children}</div>;
  }
  return (
    <div className="w-full max-w-2xl mx-auto">
      <HatchSetupWizardFrame className="mb-6">
        <HatchSetupProgressBar />
      </HatchSetupWizardFrame>
      {children}
    </div>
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
  /** True when the server refused to start (e.g. connected in UI but no credentials in DB). */
  const [needsCrmReconnect, setNeedsCrmReconnect] = useState(false);
  /** From `?connected=true` after HubSpot/Salesforce OAuth to CRM enrichment — treat as connected without waiting for connections API. */
  const [crmTrustedByParam, setCrmTrustedByParam] = useState(false);
  /** 1s flash: “Connected! Ready to analyze” (only when crmTrustedByParam is set on load). */
  const [paramSuccessFlash, setParamSuccessFlash] = useState(false);

  const loadStatus = useCallback(async () => {
    const r = await getCrmEnrichmentStatus();
    if (r.data && !r.error) {
      setCrmStatus(r.data);
    } else {
      setCrmStatus({
        status: 'not_started',
        timeline_days: 0,
        deals_analyzed: 0,
        objections_found: 0,
        win_rate: 0,
        updated_at: '',
        error: null,
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let successTimer: ReturnType<typeof setTimeout> | undefined;
    setStatusLoading(true);
    void (async () => {
      if (typeof window === 'undefined') {
        setStatusLoading(false);
        return;
      }
      const sp = new URLSearchParams(window.location.search);
      const fromParam = sp.get('connected') === 'true';
      if (fromParam) {
        setCrmTrustedByParam(true);
        setNeedsCrmReconnect(false);
        setParamSuccessFlash(true);
        successTimer = setTimeout(() => {
          if (!cancelled) setParamSuccessFlash(false);
        }, 1000);
        if (!sp.get('callback')) {
          window.history.replaceState({}, '', window.location.pathname);
        }
      }
      const token = await getToken();
      if (!token) {
        if (!cancelled) setStatusLoading(false);
        return;
      }
      if (fromParam) {
        try {
          await loadStatus();
        } catch {
          /* */
        }
        if (cancelled) return;
        void fetchConnections(token);
        setStatusLoading(false);
        return;
      }
      try {
        await Promise.race([
          fetchConnections(token),
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, CONNECTIONS_FETCH_TIMEOUT_MS);
          }),
        ]);
      } catch {
        /* */
      }
      if (cancelled) return;
      try {
        await loadStatus();
      } catch {
        /* */
      }
      if (!cancelled) setStatusLoading(false);
    })();
    return () => {
      cancelled = true;
      if (successTimer) clearTimeout(successTimer);
    };
  }, [getToken, fetchConnections, loadStatus]);

  useEffect(() => {
    if (crmStatus?.status !== 'pending') return;
    const t = setInterval(() => {
      void loadStatus();
    }, 3000);
    return () => clearInterval(t);
  }, [crmStatus?.status, loadStatus]);

  useEffect(() => {
    if (crmStatus?.status === 'complete') {
      void fetchCompanyDna({ silent: true });
    }
  }, [crmStatus?.status, fetchCompanyDna]);

  // Complete OAuth when CRM provider redirects back here (see integrations/callback/*).
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof window === 'undefined') return;
      if (!window.location.pathname.includes('crm-enrichment')) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('callback') !== 'true') return;
      const code = params.get('code');
      const state = params.get('state');
      if (!code || !state) return;
      let provider = params.get('provider') as CRMProvider | null;
      if (!provider) {
        provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null;
      }
      if (!provider) return;
      const processedKey = `oauth_processed_${code}`;
      if (sessionStorage.getItem(processedKey)) return;
      sessionStorage.setItem(processedKey, 'true');
      const token = await getToken();
      if (!token || cancelled) {
        sessionStorage.removeItem(processedKey);
        return;
      }
      try {
        await completeOAuthFlow(provider, code, state, token);
        if (cancelled) return;
        try {
          sessionStorage.removeItem('sn_crm_oauth_next');
        } catch {
          /* */
        }
        clearReturnToForOAuthState(state);
        localStorage.removeItem('crm_oauth_provider');
        localStorage.removeItem('crm_oauth_state');
        await fetchConnections(token);
        setCrmTrustedByParam(true);
        setParamSuccessFlash(true);
        window.setTimeout(() => setParamSuccessFlash(false), 1000);
        setNeedsCrmReconnect(false);
        await loadStatus();
        void fetchCompanyDna({ silent: true });
        window.history.replaceState({}, '', window.location.pathname);
      } catch (e) {
        sessionStorage.removeItem(processedKey);
        setCrmTrustedByParam(false);
        console.error('CRM OAuth callback failed:', e);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [getToken, completeOAuthFlow, fetchConnections, loadStatus, fetchCompanyDna]);

  const hasCrmConnection = hasHubSpotOrSalesforce(connections);
  const connectedForUi = hasCrmConnection || crmTrustedByParam;
  /** Reconnect or “no CRM” only when the UI does not already trust a connection (incl. ?connected=true). */
  const showConnectFlow = !connectedForUi || (needsCrmReconnect && !crmTrustedByParam);
  const st = crmStatus?.status ?? 'not_started';

  const topObjections = useMemo((): string[] => {
    const crm = companyDna?.ai_insights && (companyDna.ai_insights as Record<string, unknown>)['crm_enrichment'];
    if (!crm || typeof crm !== 'object') return [];
    const arr = (crm as { crm_objections?: unknown }).crm_objections;
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((x) => typeof x === 'string' && (x as string).trim())
      .map((x) => (x as string).trim())
      .slice(0, 3);
  }, [companyDna?.ai_insights]);

  const handleStartOAuth = async (provider: CRMProvider) => {
    const token = await getToken();
    if (!token) return;
    setStartError(null);
    try {
      const returnTo =
        paths.crmEnrichment === '/hatch/admin/crm-enrichment'
          ? '/hatch/admin/crm-enrichment'
          : '/hatch/setup/crm-enrichment';
      await startOAuthFlow(provider, token, { returnTo });
    } catch (e) {
      setStartError(e instanceof Error ? e.message : 'Could not start OAuth');
    }
  };

  const markSkipped = () => {
    try {
      localStorage.setItem(SKIP_KEY, '1');
    } catch {
      /* */
    }
    router.push(paths.configure);
  };

  const onAnalyze = async () => {
    setStartError(null);
    setStartLoading(true);
    const r = await startCrmEnrichment(timelineDays);
    if (r.error) {
      if (isCrmEnrichmentServerDenied(r.error)) {
        setNeedsCrmReconnect(true);
      }
      setStartError(r.error);
      setStartLoading(false);
      return;
    }
    setNeedsCrmReconnect(false);
    await loadStatus();
    setStartLoading(false);
  };

  if (statusLoading) {
    return (
      <div className="flex min-h-[280px] w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // No HubSpot / Salesforce in list — or server refused start (missing/stale credentials)
  if (showConnectFlow) {
    return (
      <SetupWiring>
        <PageHeader />
        <div
          className={cn(
            'mx-auto max-w-md rounded-2xl border border-border/80 bg-card/80 p-8 text-center shadow-sm',
            HATCH_COMMAND_DEEP_TILE_CLASS,
          )}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted/60">
            <Database className="h-6 w-6 text-muted-foreground" />
          </div>
          {needsCrmReconnect && hasCrmConnection ? (
            <>
              <h2 className="mt-4 text-lg font-semibold text-foreground">Reconnect your CRM</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                This step needs a valid HubSpot or Salesforce link with saved tokens. Reconnect to continue, or
                use Integrations to fix the connection.
              </p>
            </>
          ) : (
            <>
              <h2 className="mt-4 text-lg font-semibold text-foreground">No CRM connected</h2>
              <p className="mt-1 text-sm text-muted-foreground">Connect your CRM to pull real deal data</p>
            </>
          )}
          {startError ? <p className="mt-3 text-xs text-destructive">{startError}</p> : null}
          <div className="mt-6 flex flex-col gap-2 sm:gap-3">
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full justify-center gap-2"
              onClick={() => void handleStartOAuth('hubspot')}
              disabled={!!connecting}
            >
              {connecting === 'hubspot' ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>🟠</span>}
              HubSpot
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full justify-center gap-2"
              onClick={() => void handleStartOAuth('salesforce')}
              disabled={!!connecting}
            >
              {connecting === 'salesforce' ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>☁️</span>}
              Salesforce
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full justify-center gap-2"
              onClick={() => router.push('/settings/integrations')}
            >
              <span>🔵</span>
              Pipedrive
              <span className="text-xs font-normal text-muted-foreground">— more in Integrations</span>
            </Button>
          </div>
          <p className="mt-2 text-left text-[11px] text-muted-foreground">
            Pipedrive is available from Integrations when your workspace supports it. Connect HubSpot or
            Salesforce here to continue the guided flow.
          </p>
          {needsCrmReconnect && hasCrmConnection ? (
            <button
              type="button"
              className="mt-3 text-center text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
              onClick={() => {
                setNeedsCrmReconnect(false);
                setStartError(null);
              }}
            >
              I already reconnected in another window — try the analyze step again
            </button>
          ) : null}
          <div className="mt-6 border-t border-border/60 pt-4">
            <button
              type="button"
              onClick={markSkipped}
              className="text-sm font-medium text-primary hover:underline decoration-primary/40 underline-offset-2"
            >
              Skip for now &rarr;
            </button>
          </div>
        </div>
      </SetupWiring>
    );
  }

  if (st === 'failed' && !startLoading) {
    return (
      <SetupWiring>
        <PageHeader />
        <div
          className={cn('rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center', HATCH_COMMAND_DEEP_TILE_CLASS)}
        >
          <p className="text-sm text-destructive">Analysis failed</p>
          {crmStatus?.error ? <p className="mt-2 text-xs text-destructive/90">{crmStatus.error}</p> : null}
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button
              type="button"
              onClick={() => {
                void (async () => {
                  setStartLoading(true);
                  setStartError(null);
                  const r = await startCrmEnrichment(timelineDays);
                  if (r.error) {
                    if (isCrmEnrichmentServerDenied(r.error)) {
                      setNeedsCrmReconnect(true);
                    }
                    setStartError(r.error);
                    setStartLoading(false);
                    return;
                  }
                  setNeedsCrmReconnect(false);
                  await loadStatus();
                  setStartLoading(false);
                })();
              }}
            >
              Retry analysis
            </Button>
            <Button type="button" variant="ghost" onClick={() => router.push(paths.configure)}>
              Skip for now &rarr;
            </Button>
          </div>
        </div>
      </SetupWiring>
    );
  }

  if (st === 'not_started') {
    const conn = connections.find(
      (c) => c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce')
    );
    const provGuess =
      typeof window !== 'undefined' ? localStorage.getItem('crm_oauth_provider') : null;
    const name = conn
      ? (PROVIDER_LABEL[conn.provider] ?? conn.provider)
      : crmTrustedByParam && (provGuess === 'hubspot' || provGuess === 'salesforce')
        ? (PROVIDER_LABEL[provGuess] ?? provGuess)
        : 'CRM';
    return (
      <SetupWiring>
        <PageHeader />
        {paramSuccessFlash ? (
          <p
            className="mb-4 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-center text-sm font-medium text-foreground"
            role="status"
          >
            Connected! Ready to analyze
          </p>
        ) : null}
        <div className={cn('rounded-2xl border border-border/80 p-6 sm:p-8', HATCH_COMMAND_DEEP_TILE_CLASS)}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div
              className="inline-flex w-fit max-w-full items-center gap-2.5 rounded-full border border-border/80 bg-card/60 px-3.5 py-2 text-sm text-foreground ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.05]"
              role="status"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary ring-2 ring-primary/25"
                aria-hidden
              />
              <span className="font-medium">{name}</span>
              <span className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                · Connected
              </span>
            </div>
          </div>
          <p className="mt-5 text-sm font-medium text-foreground">Ready to analyze your deals</p>
          <p className="mt-1 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Time range</p>
          <div className="mt-2 flex w-full max-w-lg flex-col gap-0 rounded-xl border border-border/80 bg-muted/30 p-1 sm:inline-flex sm:flex-row sm:gap-0">
            {TIMELINE_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setTimelineDays(d)}
                className={cn(
                  'w-full min-w-0 flex-1 rounded-lg px-3 py-2.5 text-center text-xs font-medium transition-all sm:px-4',
                  timelineDays === d
                    ? 'bg-card text-foreground shadow-sm ring-1 ring-border/70'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Last {d} days
              </button>
            ))}
          </div>
          <div className={cn('mt-6 p-4 sm:p-5', HATCH_BENTO_TILE_CLASS)}>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              What you&rsquo;ll get
            </p>
            <ul className="mt-3 space-y-0">
              {STATE2_BENEFIT_ROWS.map(({ Icon, label: rowLabel }, idx) => (
                <li
                  key={rowLabel}
                  className={cn(
                    'flex gap-3 py-2.5 text-left text-sm leading-snug text-muted-foreground first:pt-0 last:pb-0',
                    idx < STATE2_BENEFIT_ROWS.length - 1 && 'border-b border-border/50',
                  )}
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-card text-foreground shadow-sm">
                    <Icon className="h-4 w-4 text-primary" />
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5 text-foreground/90">{rowLabel}</span>
                </li>
              ))}
            </ul>
          </div>
          {startError ? <p className="mt-4 text-sm text-destructive">{startError}</p> : null}
          <div className="mt-7 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <Button
              type="button"
              className="rounded-xl shadow-btn-3d"
              onClick={() => void onAnalyze()}
              disabled={startLoading}
            >
              {startLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Starting&hellip;
                </>
              ) : (
                <>
                  Analyze {timelineDays} days of deals
                  <Sparkles className="ml-2 h-4 w-4" />
                </>
              )}
            </Button>
            <Button type="button" variant="ghost" onClick={markSkipped} className="justify-start text-primary">
              Skip for now
            </Button>
          </div>
        </div>
      </SetupWiring>
    );
  }

  if (st === 'pending') {
    const tdays = crmStatus?.timeline_days || timelineDays;
    return (
      <SetupWiring>
        <div className="py-10 text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
          <p className="mt-4 text-base font-medium text-foreground">
            Analyzing your last {tdays} days of deals&hellip;
          </p>
          <p className="mt-1 text-sm text-muted-foreground">This takes 20&ndash;40 seconds</p>
          {(crmStatus?.deals_analyzed ?? 0) > 0 && (
            <p className="mt-2 text-sm text-muted-foreground">Found {crmStatus?.deals_analyzed} deals so far&hellip;</p>
          )}
        </div>
      </SetupWiring>
    );
  }

  if (st === 'complete') {
    const win = crmStatus?.win_rate;
    const completeConn = connections.find(
      (c) => c.status === 'connected' && (c.provider === 'hubspot' || c.provider === 'salesforce')
    );
    const providerNameForHeader = completeConn
      ? (PROVIDER_LABEL[completeConn.provider] ?? completeConn.provider)
      : 'CRM';
    const td = crmStatus?.timeline_days;
    const timelineN = typeof td === 'number' && td > 0 ? td : 90;
    const winNum = win != null && !Number.isNaN(Number(win)) ? Number(win) : null;
    const hasWin = winNum !== null;
    const pipelineInsightLines: string[] = [];
    if (hasWin && winNum === 0) {
      pipelineInsightLines.push(
        'All analyzed deals were closed-lost — pricing or timing may be the primary blocker',
      );
    } else if (hasWin && winNum > 0) {
      pipelineInsightLines.push(`Win rate of ${winNum.toFixed(1)}% across analyzed deals`);
    }
    pipelineInsightLines.push('These objections have been added to your Company DNA automatically');

    return (
      <SetupWiring>
        <header className="mb-6 sm:mb-8">
          <p className="text-center text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            Setup wizard · deal intelligence
          </p>
          <h1 className="mt-2 text-center text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Your pipeline, analyzed
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-center text-sm leading-relaxed text-muted-foreground">
            We found real objections and patterns from your {providerNameForHeader} deals
          </p>
          <div className="mt-4 flex justify-center">
            <span
              className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-foreground ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.05]"
              role="status"
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-primary ring-1 ring-primary/30"
                aria-hidden
              />
              <span>
                {providerNameForHeader} · {timelineN} days · Analysis complete
              </span>
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className={HATCH_STAT_CARD_CLASSNAME}>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Deals analyzed
            </p>
            <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-3xl">
              {crmStatus?.deals_analyzed ?? 0}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Last {timelineN} days</p>
          </div>
          <div className={HATCH_STAT_CARD_CLASSNAME}>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Objections found
            </p>
            <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-3xl">
              {crmStatus?.objections_found ?? 0}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">From closed-lost reasons</p>
          </div>
          <div className={HATCH_STAT_CARD_CLASSNAME}>
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Win rate</p>
            <p className="mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:text-3xl">
              {hasWin && winNum !== null ? `${winNum.toFixed(1)}%` : '—'}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Across analyzed deals</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div
            className={cn(
              'flex flex-col rounded-2xl border border-border/80 p-4 sm:p-5',
              HATCH_COMMAND_DEEP_TILE_CLASS,
            )}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Objections from real deals
            </p>
            {topObjections.length > 0 ? (
              <ul className="mt-3 w-full" role="list">
                {topObjections.map((o, i) => (
                  <li
                    key={o + String(i)}
                    className="flex items-start justify-between gap-3 border-b border-border/50 py-3 first:pt-0 last:border-0 last:pb-0"
                  >
                    <span className="min-w-0 text-sm leading-snug text-foreground/95">{o}</span>
                    <span className="shrink-0 rounded-md border border-border/80 bg-muted/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      CRM
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">No objections in this run.</p>
            )}
            {topObjections.length === 1 || topObjections.length === 2 ? (
              <p className="mt-3 text-xs italic text-muted-foreground/90">
                Add more deals to find more patterns
              </p>
            ) : null}
          </div>

          <div
            className={cn(
              'flex flex-col rounded-2xl border border-border/80 p-4 sm:p-5',
              HATCH_COMMAND_DEEP_TILE_CLASS,
            )}
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Pipeline insights
            </p>
            <ul className="mt-3 space-y-3">
              {pipelineInsightLines.map((line, i) => (
                <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-muted-foreground">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary ring-1 ring-primary/30"
                    aria-hidden
                  />
                  <span className="min-w-0 text-foreground/90">{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-border/70 pt-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="order-2 text-left text-sm text-muted-foreground sm:order-1">
              Objections added to Company DNA ·{' '}
              <Link
                href={paths.dna}
                className="font-medium text-primary decoration-primary/40 underline-offset-2 hover:underline"
              >
                View in Company DNA
              </Link>
            </p>
            <Button
              className="order-1 w-full rounded-xl shadow-btn-3d sm:order-2 sm:w-auto"
              type="button"
              onClick={() => router.push(paths.configure)}
            >
              Continue to training setup
            </Button>
          </div>
        </div>
      </SetupWiring>
    );
  }

  return null;
}
