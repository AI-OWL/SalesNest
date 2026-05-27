'use client';

/**
 * First-time Company DNA onboarding — “Create Company DNA” screen (profile + sources),
 * then analyst digest → CRM → follow-ups → finish. See `firstTimeCompanyDnaOnboarding.ts`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Globe,
  Loader2,
  PlugZap,
  Sparkles,
  Users,
} from 'lucide-react';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { CompanyDnaCreateScreen } from '@/features/onboarding/company-dna-create/CompanyDnaCreateScreen';
import { isValidCompanyWebsiteUrl } from '@/features/onboarding/company-dna-create/dnaCreateUrl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { industrySelectionToRawLabel } from '@/app/onboarding/components/IndustryVerticalPicker';
import {
  completeTeamOnboarding,
  selectOnboardingPath,
  teamCompleteRedirectPath,
  withCompanyDnaReadyQuery,
} from '@/lib/onboardingComplete';
import { analyzeCompany, type AnalyzeCompanyResult } from '@/features/hatch-admin/api/companyAnalyzer';
import {
  generateInsights,
  getCompanyDna,
  getDnaEnrichmentStatus,
  saveCompanyDna,
  uploadCompanyDocument,
  type CompanyDna,
} from '@/features/hatch-admin/api';
import { clearReturnToForOAuthState } from '@/lib/crmOAuthReturnTo';
import {
  TEAM_SIZE_PRESET_CUSTOM_ID,
  resolveTeamSizeFromPickerState,
} from '@/lib/onboardingTeamSize';
import type { CRMProvider } from '@/types';

const STEPS = 6;

const INDUSTRY_PILL_OPTIONS: { id: string; label: string }[] = [
  ...INDUSTRY_CONTEXTS.map((c) => ({ id: c.id, label: c.label })),
  { id: 'other', label: 'Other' },
];

function withUrlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function AnalystCard({
  title,
  body,
  icon: Icon,
}: {
  title: string;
  body: string;
  icon: typeof Sparkles;
}) {
  if (!body?.trim()) return null;
  return (
    <Card className="border-[color:var(--line)] bg-[color:var(--s2)]/80 shadow-none">
      <CardHeader className="space-y-2 p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-medium text-black dark:text-[color:var(--t1)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[color:var(--s3)] text-[color:var(--t2)]">
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          {title}
        </div>
        <CardDescription className="text-sm leading-relaxed text-[color:var(--t2)]">{body}</CardDescription>
      </CardHeader>
    </Card>
  );
}

export function CompanyDnaOnboardingWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, getToken, fetchProfile } = useAuthStore();
  const { startOAuthFlow, completeOAuthFlow, fetchConnections } = useCRMStore();

  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [organizationName, setOrganizationName] = useState('');
  const [verticalId, setVerticalId] = useState('');
  const [customVertical, setCustomVertical] = useState('');
  const [teamSizeSeg, setTeamSizeSeg] = useState<string>('');
  const [teamSizeCustom, setTeamSizeCustom] = useState('');
  const [whatSelling, setWhatSelling] = useState('');
  const [primaryUrl, setPrimaryUrl] = useState('');
  const [linkedUrls, setLinkedUrls] = useState<string[]>([]);
  const [urlDraft, setUrlDraft] = useState('');
  const [showAddIndustry, setShowAddIndustry] = useState(false);

  const [buildPhase, setBuildPhase] = useState<string>('');
  const [quickAnalysis, setQuickAnalysis] = useState<AnalyzeCompanyResult | null>(null);
  const [companyDna, setCompanyDna] = useState<CompanyDna | null>(null);

  const [extraNotes, setExtraNotes] = useState('');
  const [docFiles, setDocFiles] = useState<{ id: string; file: File }[]>([]);
  const [docUploadError, setDocUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [crmConnected, setCrmConnected] = useState(false);
  const [crmBusy, setCrmBusy] = useState(false);

  const [icpRefine, setIcpRefine] = useState('');
  const [objectionNotes, setObjectionNotes] = useState('');
  const [competitorNotes, setCompetitorNotes] = useState('');

  const rawIndustry = useMemo(() => {
    if (!verticalId) return '';
    return industrySelectionToRawLabel(verticalId, customVertical, INDUSTRY_CONTEXTS).trim();
  }, [verticalId, customVertical]);

  const resolvedTeamSize = useMemo(
    () => resolveTeamSizeFromPickerState(teamSizeSeg, teamSizeCustom),
    [teamSizeSeg, teamSizeCustom]
  );

  useEffect(() => {
    void selectOnboardingPath('team').catch(() => {});
  }, []);

  /* HubSpot OAuth return */
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof window === 'undefined') return;
      if (!window.location.pathname.startsWith('/onboarding/company-dna')) return;
      const params = new URLSearchParams(window.location.search);
      if (params.get('callback') !== 'true') return;
      const code = params.get('code');
      const state = params.get('state');
      if (!code || !state) return;
      let provider = params.get('provider') as CRMProvider | null;
      if (!provider) provider = localStorage.getItem('crm_oauth_provider') as CRMProvider | null;
      if (!provider) return;
      const processedKey = `oauth_processed_${code}`;
      if (sessionStorage.getItem(processedKey)) return;
      sessionStorage.setItem(processedKey, 'true');
      setCrmBusy(true);
      const token = await getToken();
      if (!token || cancelled) {
        sessionStorage.removeItem(processedKey);
        setCrmBusy(false);
        return;
      }
      try {
        await completeOAuthFlow(provider, code, state, token);
        if (cancelled) return;
        clearReturnToForOAuthState(state);
        localStorage.removeItem('crm_oauth_provider');
        localStorage.removeItem('crm_oauth_state');
        await fetchConnections(token);
        setCrmConnected(true);
        setStep(3);
        window.history.replaceState({}, '', '/onboarding/company-dna');
      } catch (e) {
        sessionStorage.removeItem(processedKey);
        setSubmitError(e instanceof Error ? e.message : 'Could not finish CRM connection');
      } finally {
        if (!cancelled) setCrmBusy(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [searchParams, getToken, completeOAuthFlow, fetchConnections]);

  useEffect(() => {
    const crm = searchParams.get('crm');
    if (crm === '1') {
      setCrmConnected(true);
      setStep(3);
      const next = new URLSearchParams(searchParams.toString());
      next.delete('crm');
      const q = next.toString();
      router.replace(q ? `/onboarding/company-dna?${q}` : '/onboarding/company-dna', { scroll: false });
    }
  }, [searchParams, router]);

  const pollDnaReady = useCallback(async (organizationId: string) => {
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      const { data, error } = await getDnaEnrichmentStatus(organizationId);
      if (!error && data?.status === 'complete') return true;
      if (data?.status === 'failed') return false;
      await sleep(2200);
    }
    return false;
  }, []);

  const loadCompanyDnaWithRetry = useCallback(async () => {
    for (let i = 0; i < 25; i++) {
      const { data, error } = await getCompanyDna();
      if (data && !error) {
        setCompanyDna(data);
        return data;
      }
      await sleep(1500);
    }
    return null;
  }, []);

  const runBuildWorkspace = async () => {
    setSubmitError(null);
    setBusy(true);
    setStep(1);
    setBuildPhase('Creating your workspace…');
    try {
      const industry = rawIndustry || 'Technology';
      const ws = whatSelling.trim() || 'B2B product or service (refine later)';
      const size = resolvedTeamSize ?? 10;
      const site = withUrlHost(primaryUrl).trim();
      const extraUrlBlock = linkedUrls
        .map((u) => withUrlHost(u).trim())
        .filter(Boolean)
        .join('\n');

      const payload = {
        organization_name: organizationName.trim(),
        industry,
        what_selling: ws,
        team_size: size,
        lead_acquisition_methods: ['Outbound Prospecting' as const],
        connection_method: 'manual' as const,
        team_comparison_enabled: false,
        hatch_enabled: true,
        ...(site ? { company_website: site } : {}),
      };

      const result = await completeTeamOnboarding(payload);
      teamCompleteRedirectPath(result);
      await fetchProfile();

      const orgId = result.organization_id;
      setBuildPhase('Scanning public signals & your site…');

      const analysisRes = await Promise.all([
        pollDnaReady(orgId),
        analyzeCompany({
          company_name: organizationName.trim(),
          website_url: site || undefined,
          product_description: extraUrlBlock
            ? `Additional public URLs to consider:\n${extraUrlBlock}`
            : undefined,
          value_proposition: ws,
        }),
      ]);
      const analyzePayload = analysisRes[1] as { data: AnalyzeCompanyResult | null; error: string | null };
      const { data: analysis, error: aErr } = analyzePayload;
      if (aErr || !analysis) {
        setSubmitError(aErr || 'Quick analysis did not return data — you can still continue.');
      } else {
        setQuickAnalysis(analysis);
      }

      setBuildPhase('Merging deep profile…');
      const dnaRow = await loadCompanyDnaWithRetry();
      if (dnaRow) {
        if (analysis) {
          await saveCompanyDna({
            company_name: dnaRow.company_name,
            industry: analysis.industry || dnaRow.industry || industry,
            company_description: analysis.company_description || dnaRow.company_description || undefined,
            icp_description: analysis.icp_description || dnaRow.icp_description || undefined,
            prospect_roles: analysis.prospect_roles?.length ? analysis.prospect_roles : dnaRow.prospect_roles || undefined,
            prospect_company_size_range:
              analysis.prospect_company_size_range || dnaRow.prospect_company_size_range || undefined,
            sales_methodology: analysis.sales_methodology || dnaRow.sales_methodology || undefined,
            company_website: site || dnaRow.company_website || undefined,
            company_one_pager: [
              analysis.core_value_proposition && `Value proposition: ${analysis.core_value_proposition}`,
              analysis.analyst_snapshot && `Analyst view: ${analysis.analyst_snapshot}`,
              analysis.competitive_context && `Competitive context: ${analysis.competitive_context}`,
            ]
              .filter(Boolean)
              .join('\n\n'),
          });
        }
        const refreshed = await getCompanyDna();
        let working = refreshed.data ?? dnaRow;
        if (working) {
          let pager = (working.company_one_pager || '').trim();
          setBuildPhase('Ingesting your files & notes…');
          for (const row of docFiles) {
            const { data: upData, error: upErr } = await uploadCompanyDocument(row.file);
            if (upErr) {
              setSubmitError(upErr);
              break;
            }
            if (upData?.extracted_text) {
              const slice = upData.extracted_text.slice(0, 12_000);
              pager = [pager, '---', `From uploaded document (${row.file.name}):`, slice].filter(Boolean).join('\n');
            }
          }
          const notes = extraNotes.trim();
          if (notes) {
            pager = [pager, notes].filter(Boolean).join('\n\n');
          }
          if (pager && pager !== (working.company_one_pager || '').trim()) {
            await saveCompanyDna({
              company_name: working.company_name,
              company_one_pager: pager,
            });
            const r3 = await getCompanyDna();
            if (r3.data) working = r3.data;
          }
          setCompanyDna(working);
        } else {
          if (refreshed.data) setCompanyDna(refreshed.data);
          else setCompanyDna(dnaRow);
        }
      }

      setBuildPhase('');
      setStep(2);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not build workspace');
      setStep(0);
    } finally {
      setBusy(false);
      setBuildPhase('');
    }
  };

  const onConnectHubspot = async () => {
    const token = await getToken();
    if (!token) {
      setSubmitError('Sign in required');
      return;
    }
    setCrmBusy(true);
    setSubmitError(null);
    try {
      await startOAuthFlow('hubspot' as CRMProvider, token, { returnTo: '/onboarding/company-dna' });
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Could not start HubSpot');
      setCrmBusy(false);
    }
  };

  const addDocFiles = (files: FileList | null) => {
    setDocUploadError(null);
    if (!files?.length) return;
    const additions: { id: string; file: File }[] = [];
    for (const f of Array.from(files)) {
      if (!/\.(pdf|docx)$/i.test(f.name)) {
        setDocUploadError('Use PDF or DOCX only');
        continue;
      }
      additions.push({ id: `${f.name}-${Date.now()}-${Math.random().toString(36).slice(2)}`, file: f });
    }
    if (additions.length) setDocFiles((prev) => [...prev, ...additions]);
  };

  const removeDocFile = (id: string) => {
    setDocFiles((prev) => prev.filter((d) => d.id !== id));
  };

  const addLinkedUrl = () => {
    const raw = urlDraft.trim();
    if (!raw) return;
    const u = withUrlHost(raw);
    try {
      // eslint-disable-next-line no-new -- validate URL shape
      new URL(u);
    } catch {
      setSubmitError('Enter a valid URL (e.g. blog.example.com)');
      return;
    }
    setSubmitError(null);
    setLinkedUrls((prev) => (prev.includes(u) ? prev : [...prev, u]));
    setUrlDraft('');
  };

  const removeLinkedUrl = (u: string) => {
    setLinkedUrls((prev) => prev.filter((x) => x !== u));
  };

  const saveFollowups = async () => {
    if (!companyDna) {
      setStep(5);
      return;
    }
    setBusy(true);
    try {
      const bits = [
        icpRefine.trim() && `ICP notes from team: ${icpRefine.trim()}`,
        objectionNotes.trim() && `Objections / deal friction: ${objectionNotes.trim()}`,
        competitorNotes.trim() && `Competitors & alternatives: ${competitorNotes.trim()}`,
      ].filter(Boolean);
      if (bits.length) {
        const merged = [companyDna.company_one_pager, '---', ...bits].filter(Boolean).join('\n\n');
        await saveCompanyDna({
          company_name: companyDna.company_name,
          company_one_pager: merged,
          icp_description: icpRefine.trim() || companyDna.icp_description || undefined,
        });
      }
      setStep(5);
    } finally {
      setBusy(false);
    }
  };

  const finalizeAndEnter = async () => {
    setBusy(true);
    try {
      await generateInsights().catch(() => {});
      router.replace(withCompanyDnaReadyQuery('/companydna'));
    } finally {
      setBusy(false);
    }
  };

  const deepInsights = companyDna?.ai_insights as Record<string, unknown> | null | undefined;
  const deepBlock =
    deepInsights && typeof deepInsights.deep_enrichment === 'object'
      ? (deepInsights.deep_enrichment as Record<string, unknown>)
      : null;

  const canSubmitCreate = useMemo(
    () =>
      organizationName.trim().length >= 2 &&
      !!verticalId &&
      !(verticalId === 'other' && customVertical.trim().length < 2) &&
      resolvedTeamSize != null &&
      !!whatSelling.trim() &&
      isValidCompanyWebsiteUrl(primaryUrl),
    [organizationName, verticalId, customVertical, resolvedTeamSize, whatSelling, primaryUrl],
  );

  if (!user || user.is_anonymous) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm text-muted-foreground">Sign in to continue.</p>
        <Button asChild>
          <Link href="/auth/login">Sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]">
      {step === 0 ? (
        <>
          {submitError ? (
            <div className="fixed left-0 right-0 top-14 z-[45] flex justify-center px-4 pt-2 sm:top-16">
              <div className="w-full max-w-[720px]">
                <Alert variant="destructive" className="border-[color:var(--r)]/40 bg-[color:var(--rt)]">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              </div>
            </div>
          ) : null}
          <CompanyDnaCreateScreen
            organizationName={organizationName}
            onOrganizationNameChange={setOrganizationName}
            industryOptions={INDUSTRY_PILL_OPTIONS}
            verticalId={verticalId}
            onVerticalChange={(id) => {
              setVerticalId(id);
              if (id !== 'other') setCustomVertical('');
              setShowAddIndustry(id === 'other');
            }}
            customVertical={customVertical}
            onCustomVerticalChange={setCustomVertical}
            showAddIndustry={showAddIndustry}
            onShowAddIndustry={() => setShowAddIndustry(true)}
            teamSizeSeg={teamSizeSeg}
            onTeamSizeSeg={(id) => {
              setTeamSizeSeg(id);
              setTeamSizeCustom('');
            }}
            teamSizeCustom={teamSizeCustom}
            onTeamSizeCustom={setTeamSizeCustom}
            whatSelling={whatSelling}
            onWhatSellingChange={setWhatSelling}
            primaryUrl={primaryUrl}
            onPrimaryUrlChange={setPrimaryUrl}
            linkedUrls={linkedUrls}
            urlDraft={urlDraft}
            onUrlDraftChange={setUrlDraft}
            onAddLinkedUrl={addLinkedUrl}
            onRemoveLinkedUrl={removeLinkedUrl}
            docFiles={docFiles}
            docUploadError={docUploadError}
            fileInputRef={fileRef}
            onAddDocFiles={addDocFiles}
            onRemoveDocFile={removeDocFile}
            extraNotes={extraNotes}
            onExtraNotesChange={setExtraNotes}
            busy={busy}
            canSubmit={canSubmitCreate}
            onSubmit={() => void runBuildWorkspace()}
          />
        </>
      ) : (
        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
          <div className="mx-auto flex w-full max-w-[960px] flex-1 flex-col px-4 pb-10 pt-5 sm:px-6 sm:pt-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <Link href="/" className="w-fit" aria-label="SalesNest home">
                <SalesNestLogo className="h-8 w-auto max-w-[180px] sm:h-9" />
              </Link>
              {step > 0 && step < 5 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-fit pl-0 text-xs text-[color:var(--t2)] hover:text-[color:var(--t1)]"
                  onClick={() => {
                    setSubmitError(null);
                    if (step === 1) setStep(0);
                    else if (step === 2) setStep(0);
                    else if (step === 3) setStep(2);
                    else if (step === 4) setStep(3);
                  }}
                >
                  <ArrowLeft className="mr-1 h-3.5 w-3.5" />
                  Back
                </Button>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-1 pt-1">
              <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: STEPS }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      'h-1.5 w-1.5 rounded-full border transition-all sm:h-2 sm:w-2',
                      i === step
                        ? 'border-[color:var(--t2)] bg-[color:var(--t2)]'
                        : 'border-[color:var(--line)] bg-transparent opacity-40',
                    )}
                  />
                ))}
              </div>
            </div>
          </div>

          {submitError ? (
            <Alert variant="destructive" className="mb-4 border-[color:var(--r)]/40 bg-[color:var(--rt)]">
              <AlertDescription>{submitError}</AlertDescription>
            </Alert>
          ) : null}

          <main className="relative z-10 mx-auto flex w-full max-w-[920px] flex-1 flex-col pb-10">

            {step === 1 && (
              <div className="flex flex-1 flex-col items-center justify-center gap-6 py-16 text-center">
                <Loader2 className="h-12 w-12 animate-spin text-[color:var(--t3)]" aria-hidden />
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold text-black dark:text-[color:var(--t1)]">Pulling everything together</h2>
                  <p className="max-w-md text-sm text-[color:var(--t2)]">{buildPhase || 'Starting…'}</p>
                </div>
                <ul className="max-w-sm space-y-2 text-left text-sm text-[color:var(--t2)]">
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[color:var(--t3)]" /> Workspace live — you&apos;re the owner
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[color:var(--t3)]" /> Public web & site scrape
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[color:var(--t3)]" /> Deep enrichment (async)
                  </li>
                </ul>
              </div>
            )}

            {step === 2 && (
              <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-6">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-black dark:text-[color:var(--t1)] sm:text-2xl">Your analyst-grade snapshot</h2>
                  <p className="text-sm text-[color:var(--t2)]">
                    Curated for clarity — we keep enriching in the background as you use SalesNest.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <AnalystCard title="Snapshot" body={quickAnalysis?.analyst_snapshot || companyDna?.company_description || ''} icon={Sparkles} />
                  <AnalystCard title="Market signals" body={quickAnalysis?.market_signals || ''} icon={Globe} />
                  <AnalystCard title="Competitive context" body={quickAnalysis?.competitive_context || ''} icon={Users} />
                  <AnalystCard title="Culture & ethics signals" body={quickAnalysis?.org_culture_ethics || ''} icon={Building2} />
                  <AnalystCard title="Gaps & risks" body={quickAnalysis?.gaps_and_risks || ''} icon={ArrowRight} />
                </div>
                {companyDna?.company_description ? (
                  <Card className="border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
                    <p className="text-xs font-medium uppercase tracking-wider text-black dark:text-[color:var(--t1)]">Deep profile</p>
                    <p className="mt-2 text-sm leading-relaxed text-[color:var(--t1)]">{companyDna.company_description}</p>
                  </Card>
                ) : null}
                {deepBlock && typeof deepBlock.company_one_pager === 'string' ? (
                  <Card className="border-[color:var(--line)] bg-[color:var(--s2)] p-4">
                    <p className="text-xs font-bold uppercase text-black dark:text-[color:var(--t1)]">Enrichment bundle</p>
                    <p className="mt-2 text-sm text-[color:var(--t2)]">{String(deepBlock.company_one_pager).slice(0, 1200)}</p>
                  </Card>
                ) : null}
                <div className="flex justify-end">
                  <Button
                    size="lg"
                    className="rounded-xl bg-[color:var(--t1)] text-[color:var(--bg)] hover:bg-[color:var(--t2)]"
                    onClick={() => setStep(3)}
                  >
                    Continue <ChevronRight className="ml-1 h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-6">
                <h2 className="text-xl font-bold text-black dark:text-[color:var(--t1)] sm:text-2xl">Connect your CRM</h2>
                <p className="text-sm text-[color:var(--t2)]">
                  Connect HubSpot so we can mine objections, deal notes, and win/loss patterns (runs as a follow-up enrichment job).
                </p>
                <Card className="border-[color:var(--line)] bg-[color:var(--s2)] p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[color:var(--s3)] text-[color:var(--t2)]">
                        <PlugZap className="h-6 w-6" />
                      </div>
                      <div>
                        <p className="font-semibold text-black dark:text-[color:var(--t1)]">HubSpot</p>
                        <p className="text-sm text-[color:var(--t2)]">Recommended for objection intelligence.</p>
                      </div>
                    </div>
                    <Button
                      onClick={() => void onConnectHubspot()}
                      disabled={crmBusy || crmConnected}
                      className="shrink-0 rounded-xl bg-[color:var(--t1)] text-[color:var(--bg)] hover:bg-[color:var(--t2)]"
                    >
                      {crmBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : crmConnected ? 'Connected' : 'Connect HubSpot'}
                    </Button>
                  </div>
                </Card>
                <div className="flex flex-wrap justify-between gap-3">
                  <Button variant="ghost" size="sm" className="text-[color:var(--t2)]" onClick={() => setStep(2)}>
                    Back
                  </Button>
                  <Button size="lg" variant="secondary" className="rounded-xl" onClick={() => setStep(4)}>
                    {crmConnected ? 'Continue' : 'Skip for now'}
                  </Button>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-6">
                <h2 className="text-xl font-bold text-black dark:text-[color:var(--t1)] sm:text-2xl">Fill the gaps</h2>
                <p className="text-sm text-[color:var(--t2)]">Add ICP nuance, objections, or competitors you lose to.</p>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="icp" className="text-black dark:text-[color:var(--t1)]">
                      ICP refinements
                    </Label>
                    <Textarea
                      id="icp"
                      rows={3}
                      className="mt-1.5 border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)]"
                      value={icpRefine}
                      onChange={(e) => setIcpRefine(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="obj" className="text-black dark:text-[color:var(--t1)]">
                      Objections your team hears
                    </Label>
                    <Textarea
                      id="obj"
                      rows={3}
                      className="mt-1.5 border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)]"
                      value={objectionNotes}
                      onChange={(e) => setObjectionNotes(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="comp" className="text-black dark:text-[color:var(--t1)]">
                      Competitors & alternatives
                    </Label>
                    <Textarea
                      id="comp"
                      rows={2}
                      className="mt-1.5 border-[color:var(--line)] bg-[color:var(--s2)] text-sm text-[color:var(--t1)]"
                      value={competitorNotes}
                      onChange={(e) => setCompetitorNotes(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap justify-between gap-3">
                  <Button variant="ghost" size="sm" className="text-[color:var(--t2)]" onClick={() => setStep(3)}>
                    Back
                  </Button>
                  <Button
                    size="lg"
                    className="rounded-xl bg-[color:var(--t1)] text-[color:var(--bg)] hover:bg-[color:var(--t2)]"
                    disabled={busy}
                    onClick={() => void saveFollowups()}
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Review & finish'}
                  </Button>
                </div>
              </div>
            )}

            {step === 5 && (
              <div className="animate-in fade-in slide-in-from-bottom-2 flex flex-1 flex-col items-center justify-center space-y-6 py-10 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[color:var(--s3)] text-[color:var(--t2)]">
                  <Sparkles className="h-8 w-8" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-black dark:text-[color:var(--t1)]">You&apos;re set</h2>
                  <p className="max-w-md text-sm text-[color:var(--t2)]">
                    We merged quick analysis, deep enrichment, and your notes into Company DNA. Next we&apos;ll generate objection cards — then you land on your live DNA workspace.
                  </p>
                </div>
                <Button
                  size="lg"
                  className="rounded-xl bg-[color:var(--t1)] px-8 text-[color:var(--bg)] hover:bg-[color:var(--t2)]"
                  disabled={busy}
                  onClick={() => void finalizeAndEnter()}
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enter Company DNA'}
                </Button>
              </div>
            )}
          </main>
        </div>
      </div>
      )}
    </div>
  );
}
