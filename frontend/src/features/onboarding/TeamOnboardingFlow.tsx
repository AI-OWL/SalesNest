'use client';

/**
 * Team workspace onboarding — full-screen stepped flow (path → account → company → offer → DNA).
 * Preserves: completeTeamOnboarding, selectOnboardingPath, register/convert, onboarding store, Hatch always on.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  FileUp,
  Loader2,
  PlugZap,
  Users,
} from 'lucide-react';
import { SalesNestLogo } from '@/components/layout/SalesNestLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { useCRMStore } from '@/store/crmStore';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import {
  completeTeamOnboarding,
  selectOnboardingPath,
  teamCompleteRedirectPath,
} from '@/lib/onboardingComplete';
import { uploadCompanyDocument } from '@/features/hatch-admin/api';
import { industrySelectionToRawLabel } from '@/app/onboarding/components/IndustryVerticalPicker';
import { fetchOnboardingCoachHints } from '@/features/onboarding/fetchCoachHints';
import { postOnboardingImproveDescription } from '@/features/onboarding/improveOnboardingDescription';
import { inferCanonicalIndustryIdFromPayload } from '@/features/onboarding/localCoachHints';
import { clearReturnToForOAuthState } from '@/lib/crmOAuthReturnTo';
import type { CRMProvider } from '@/types';

const STEPS = 5;
/** `completeTeamOnboarding` uses authFetch `timeoutMs` (see onboardingComplete.ts). */

const PERSONAL_EMAIL_DOMAINS = new Set(
  [
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'ymail.com',
    'hotmail.com',
    'outlook.com',
    'live.com',
    'msn.com',
    'icloud.com',
    'me.com',
    'mac.com',
    'aol.com',
    'protonmail.com',
    'proton.me',
    'pm.me',
    'gmx.com',
    'gmx.net',
    'zoho.com',
    'yandex.com',
    'fastmail.com',
    'hey.com',
    'tutanota.com',
    'mail.com',
    'icloud.com',
  ].map((d) => d.toLowerCase()),
);

const TEAM_SIZE_SEG = [
  { id: '1-5', label: '1–5' },
  { id: '6-15', label: '6–15' },
  { id: '16-50', label: '16–50' },
  { id: '50+', label: '50+' },
] as const;
const TEAM_SIZE_NUM: Record<string, number> = { '1-5': 4, '6-15': 10, '16-50': 30, '50+': 60 };

function extractDomainFromEmail(email: string): string | null {
  const t = email.trim();
  const at = t.indexOf('@');
  if (at < 0) return null;
  const d = t.slice(at + 1).trim().toLowerCase();
  if (!d || d.includes(' ')) return null;
  return d;
}

function isPersonalDomain(domain: string): boolean {
  if (PERSONAL_EMAIL_DOMAINS.has(domain)) return true;
  if (domain.endsWith('.edu')) return true;
  return false;
}

function titleCaseWords(s: string): string {
  return s
    .split(/[-\s_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function companyGuessFromDomain(domain: string): string {
  const base = domain.split('.')[0] || domain;
  return titleCaseWords(base) || 'Your company';
}

/** Known domain → extra tokens so keyword inference matches the right vertical (e.g. B2B SaaS). */
const DOMAIN_INDUSTRY_HINT: Record<string, string> = {
  'aiowl.org': 'b2b saas software ai sales coaching gtm enablement',
  'stripe.com': 'fintech payments b2b software platform',
  'hubspot.com': 'b2b saas crm software marketing',
  'salesforce.com': 'b2b saas crm cloud software',
};

function withUrlHost(url: string): string {
  const t = url.trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  return `https://${t}`;
}

/** Rich label string for /coach-hints + inferCanonical (same heuristics as local fallback). */
function buildIndustryContextLabel(
  orgName: string,
  workDomain: string | null,
  teamWebsite: string,
): string {
  const parts: string[] = [];
  if (orgName.trim()) parts.push(orgName.trim());
  const dom = (workDomain || '').toLowerCase();
  if (dom) {
    parts.push(DOMAIN_INDUSTRY_HINT[dom] || dom.split('.').filter((s) => s && s !== 'www').join(' '));
  }
  const w = withUrlHost(teamWebsite);
  if (w) {
    try {
      const host = new URL(w).hostname.replace(/^www\./, '').toLowerCase();
      if (host) {
        parts.push(DOMAIN_INDUSTRY_HINT[host] || host.split('.').filter((s) => s && s !== 'www').join(' '));
      }
    } catch {
      /* ignore */
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

const INDUSTRY_PILL_OPTIONS: { id: string; label: string }[] = [
  ...INDUSTRY_CONTEXTS.map((c) => ({ id: c.id, label: c.label })),
  { id: 'other', label: 'Other' },
];

function useDebouncedValue<T>(value: T, delay: number): T {
  const [d, setD] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setD(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return d;
}

const shell = 'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-background text-foreground';
const contentWrap =
  'mx-auto flex min-h-0 w-full min-w-0 max-w-4xl flex-1 flex-col items-center justify-center overflow-y-auto overflow-x-hidden px-4 py-6 pt-20 sm:px-6 sm:pt-20';
const stepAnim = 'animate-in fade-in slide-in-from-bottom-1 duration-300';

/** Matches CRM platform cards: border + light tint, not solid fill. */
const selectableChipClass = (active: boolean) =>
  cn(
    'shrink-0 border-2 px-2.5 py-1.5 text-left text-xs font-medium transition-all rounded-md',
    'hover:border-primary/50 hover:bg-primary/5',
    active
      ? 'border-primary bg-primary/10 text-foreground ring-2 ring-primary/20'
      : 'border-border bg-card text-muted-foreground',
  );

function StepProgress({ step }: { step: number }) {
  const pct = ((step + 1) / STEPS) * 100;
  return (
    <>
      <div className="fixed left-0 right-0 top-0 z-[3] h-0.5 bg-transparent">
        <div
          className="h-full bg-primary transition-all duration-500"
          style={{ width: `${pct}%` }}
          aria-hidden
        />
      </div>
      <div className="fixed left-0 right-0 top-1 z-[2] flex justify-center gap-1.5 sm:top-1.5">
        {Array.from({ length: STEPS }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 w-1.5 rounded-full border border-primary/40 transition-all sm:h-2 sm:w-2',
              i === step ? 'bg-primary' : 'bg-transparent opacity-50',
            )}
            aria-hidden
          />
        ))}
      </div>
    </>
  );
}

export function TeamOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, getToken, convertAnonToReal, registerUser, fetchProfile } = useAuthStore();
  const { startOAuthFlow, completeOAuthFlow, fetchConnections } = useCRMStore();

  const {
    setPath,
    setOrganizationName,
    setTeamCompanyWebsite,
    setIndustry,
    setWhatSelling,
    setTeamSize,
    setLeadAcquisitionMethods,
    setConnectionMethod,
    setTeamComparisonEnabled,
    setHatchEnabled,
    organizationName,
    teamCompanyWebsite,
  } = useOnboardingStore();

  const [step, setStep] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [finishingTeamSetup, setFinishingTeamSetup] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [companyForPersonal, setCompanyForPersonal] = useState('');

  const [verticalId, setVerticalId] = useState<string>('');
  const [customVertical, setCustomVertical] = useState('');
  const [industryInferBusy, setIndustryInferBusy] = useState(false);
  const [industrySuggestTag, setIndustrySuggestTag] = useState<'ai' | 'heuristic' | null>(null);
  const industryInferGen = useRef(0);
  const [industryTouched, setIndustryTouched] = useState(false);
  const industryTouchedRef = useRef(false);
  const prevStep = useRef(step);

  useEffect(() => {
    industryTouchedRef.current = industryTouched;
  }, [industryTouched]);

  const [domainHelpPill, setDomainHelpPill] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<'idle' | 'loading' | 'ready'>('idle');
  const [workDomain, setWorkDomain] = useState<string | null>(null);
  const [isPersonal, setIsPersonal] = useState(true);

  const [teamSizeSeg, setTeamSizeSeg] = useState<string>('');
  const [whatSellingLocal, setWhatSellingLocal] = useState('');
  const [sellingImproveBusy, setSellingImproveBusy] = useState(false);
  const [sellingJustImproved, setSellingJustImproved] = useState(false);
  const [sellingImproveAux, setSellingImproveAux] = useState<string | null>(null);
  const sellingImproveSuccessTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const debouncedOrg = useDebouncedValue(organizationName, 400);
  const debouncedWeb = useDebouncedValue(teamCompanyWebsite, 400);

  const [crmTouched, setCrmTouched] = useState(false);
  const [docTouched, setDocTouched] = useState(false);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docError, setDocError] = useState<string | null>(null);
  const [crmOAuthBusy, setCrmOAuthBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const completeTeamInFlightRef = useRef(false);
  const teamCompleteApiSucceededRef = useRef(false);

  const rawLabel = useMemo(() => {
    if (!verticalId) return '';
    return industrySelectionToRawLabel(verticalId, customVertical, INDUSTRY_CONTEXTS).trim();
  }, [verticalId, customVertical]);

  const emailDomain = useMemo(() => extractDomainFromEmail(email), [email]);

  const syncOnboardingDefaults = () => {
    setPath('team');
    setHatchEnabled(true);
    setTeamComparisonEnabled(false);
    setLeadAcquisitionMethods(['Outbound Prospecting']);
  };

  /** Complete CRM OAuth on this page when the provider redirects back here (avoids /settings/integrations → dashboard hop). */
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof window === 'undefined') return;
      if (!window.location.pathname.startsWith('/onboarding/team')) return;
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
      setCrmOAuthBusy(true);
      setSubmitError(null);
      const token = await getToken();
      if (!token || cancelled) {
        sessionStorage.removeItem(processedKey);
        setCrmOAuthBusy(false);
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
        setCrmTouched(true);
        setConnectionMethod('crm');
        setStep(4);
        window.history.replaceState({}, '', '/onboarding/team');
      } catch (e) {
        sessionStorage.removeItem(processedKey);
        console.error('[onboarding/team] CRM OAuth callback failed:', e);
        setSubmitError(e instanceof Error ? e.message : 'Could not finish CRM connection');
      } finally {
        if (!cancelled) setCrmOAuthBusy(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [searchParams, getToken, completeOAuthFlow, fetchConnections, setConnectionMethod]);

  useEffect(() => {
    const crm = searchParams.get('crm');
    if (crm) {
      setCrmTouched(true);
      setConnectionMethod('crm');
      setStep(4);
      const next = new URLSearchParams(searchParams.toString());
      next.delete('crm');
      const q = next.toString();
      router.replace(q ? `/onboarding/team?${q}` : '/onboarding/team', { scroll: false });
    }
  }, [searchParams, router, setConnectionMethod]);

  useEffect(() => {
    if (step === 2 && prevStep.current === 1) {
      setIndustryTouched(false);
    }
    prevStep.current = step;
  }, [step]);

  useEffect(() => {
    if (step !== 2 || lookupStatus !== 'ready') return;
    if (industryTouched) {
      setIndustryInferBusy(false);
      return;
    }
    const org = debouncedOrg.trim();
    const site = debouncedWeb.trim();
    const industryContextLabel = buildIndustryContextLabel(org, isPersonal ? null : workDomain, site);
    if (!industryContextLabel && !org) {
      return;
    }
    const gen = ++industryInferGen.current;
    setIndustryInferBusy(true);
    const baseLabel = industryContextLabel || org;
    const orgPlaceholder = org || (workDomain ? companyGuessFromDomain(workDomain) : 'Company');
    const defaultPayload: Record<string, unknown> = {
      organization_name: orgPlaceholder,
      company_website: (() => {
        if (withUrlHost(site)) return withUrlHost(site);
        if (workDomain) return `https://${workDomain}`;
        return undefined;
      })(),
      industry_label: baseLabel,
      team_size: 1,
      what_selling: 'B2B sales',
      hatch_enabled: true,
    };
    (async () => {
      try {
        const hints = await fetchOnboardingCoachHints('team', defaultPayload);
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        const textBlob = [String(defaultPayload.industry_label || ''), hints.headline, ...(hints.bullets || [])]
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        let id = inferCanonicalIndustryIdFromPayload({
          ...defaultPayload,
          industry_label: textBlob,
        });
        if (!id) {
          id = inferCanonicalIndustryIdFromPayload(defaultPayload);
        }
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        if (id) {
          setVerticalId(id);
          setCustomVertical('');
          setIndustrySuggestTag(hints.source === 'ai' ? 'ai' : 'heuristic');
        } else {
          setVerticalId('');
          setIndustrySuggestTag(null);
        }
      } catch {
        if (gen !== industryInferGen.current || industryTouchedRef.current) return;
        const id = inferCanonicalIndustryIdFromPayload({ ...defaultPayload, industry_label: baseLabel });
        if (id) {
          setVerticalId(id);
          setCustomVertical('');
          setIndustrySuggestTag('heuristic');
        } else {
          setVerticalId('');
          setIndustrySuggestTag(null);
        }
      } finally {
        if (gen === industryInferGen.current) setIndustryInferBusy(false);
      }
    })();
  }, [step, lookupStatus, debouncedOrg, debouncedWeb, workDomain, isPersonal, industryTouched]);

  const onEmailFieldChange = (v: string) => {
    setEmail(v);
    const d = extractDomainFromEmail(v);
    if (!d) {
      setDomainHelpPill(false);
      setIsPersonal(true);
      return;
    }
    const personal = isPersonalDomain(d);
    setIsPersonal(personal);
    setWorkDomain(personal ? null : d);
    if (!personal) {
      setDomainHelpPill(true);
      setTeamCompanyWebsite(`https://${d}`);
    } else {
      setDomainHelpPill(false);
    }
  };

  const goBack = () => {
    if (step <= 0) return;
    setSubmitError(null);
    setStep((s) => s - 1);
  };

  const onPickOrg = () => {
    syncOnboardingDefaults();
    void selectOnboardingPath('organization').catch(() => {});
    window.location.assign('/lp/request-demo?source=onboarding');
  };

  const onPickTeam = async () => {
    syncOnboardingDefaults();
    try {
      if (user && !user.is_anonymous) {
        await selectOnboardingPath('team');
      }
    } catch {
      /* local path still set */
    }
    setStep(1);
  };

  const onSubmitAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (password.length < 6) {
      setSubmitError('Password must be at least 6 characters');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match');
      return;
    }
    if (isPersonal && (companyForPersonal || '').trim().length < 2) {
      setSubmitError('Please enter your company name.');
      return;
    }
    setSubmitting(true);
    try {
      const hasAnonSession = user?.is_anonymous === true;
      const { error: authError } = hasAnonSession
        ? await convertAnonToReal(email.trim(), password, fullName.trim())
        : await registerUser(email.trim(), password, fullName.trim());
      if (authError) {
        setSubmitError(authError.message || 'Failed to create account');
        setSubmitting(false);
        return;
      }
      await fetchProfile();
      void selectOnboardingPath('team').catch(() => {});
      if (isPersonal) {
        setOrganizationName(companyForPersonal.trim());
        setWorkDomain(null);
        setTeamCompanyWebsite('');
        setLookupStatus('ready');
        setStep(2);
        setSubmitting(false);
        return;
      }
      if (workDomain) {
        setTeamCompanyWebsite(`https://${workDomain}`);
        setLookupStatus('loading');
        setStep(2);
        setTimeout(() => {
          setOrganizationName(companyGuessFromDomain(workDomain));
          setLookupStatus('ready');
        }, 1200);
      } else {
        setStep(2);
        setLookupStatus('ready');
      }
      setSubmitting(false);
    } catch (err) {
      const m = err instanceof Error ? err.message : 'Something went wrong';
      setSubmitError(m);
      setSubmitting(false);
    }
  };

  const onCompanyNext = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (organizationName.trim().length < 2) {
      setSubmitError('Enter your company name');
      return;
    }
    if (!verticalId) {
      setSubmitError('Select an industry');
      return;
    }
    if (verticalId === 'other' && customVertical.trim().length < 2) {
      setSubmitError('Describe your industry (at least 2 characters)');
      return;
    }
    if (rawLabel.length < 2) {
      setSubmitError('Select or describe your industry');
      return;
    }
    setIndustry(rawLabel);
    setWhatSellingLocal('');
    setSellingImproveAux(null);
    setSellingJustImproved(false);
    if (sellingImproveSuccessTimeout.current) {
      clearTimeout(sellingImproveSuccessTimeout.current);
      sellingImproveSuccessTimeout.current = null;
    }
    setStep(3);
  };

  const onImproveWhatSelling = async () => {
    setSubmitError(null);
    const original = whatSellingLocal;
    if (!original.trim()) {
      setSellingImproveAux("Add a description first, then we'll improve it");
      return;
    }
    setSellingImproveAux(null);
    setSellingImproveBusy(true);
    try {
      const { data, error } = await postOnboardingImproveDescription({
        text: original.trim(),
        company_name: organizationName.trim() || 'Company',
        industry: rawLabel.trim() || 'Other',
      });
      if (error || !data?.improved?.trim()) {
        setWhatSellingLocal(original);
        setSellingImproveAux("Couldn't improve — try again");
        return;
      }
      setWhatSellingLocal(data.improved.trim());
      if (sellingImproveSuccessTimeout.current) clearTimeout(sellingImproveSuccessTimeout.current);
      setSellingJustImproved(true);
      sellingImproveSuccessTimeout.current = setTimeout(() => {
        setSellingJustImproved(false);
        sellingImproveSuccessTimeout.current = null;
      }, 2500);
    } catch {
      setWhatSellingLocal(original);
      setSellingImproveAux("Couldn't improve — try again");
    } finally {
      setSellingImproveBusy(false);
    }
  };

  useEffect(() => {
    return () => {
      if (sellingImproveSuccessTimeout.current) clearTimeout(sellingImproveSuccessTimeout.current);
    };
  }, []);

  const onOfferNext = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamSizeSeg || !TEAM_SIZE_NUM[teamSizeSeg]) {
      setSubmitError('Select a team size');
      return;
    }
    setWhatSelling(whatSellingLocal.trim());
    setTeamSize(TEAM_SIZE_NUM[teamSizeSeg] ?? 10);
    setSubmitError(null);
    setStep(4);
  };

  const onConnectCrm = async () => {
    const token = await getToken();
    if (!token) {
      setSubmitError('Sign in required');
      return;
    }
    setCrmOAuthBusy(true);
    setSubmitError(null);
    try {
      const returnTo = '/onboarding/team?crm=1';
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('sn_crm_oauth_next', returnTo);
      }
      await startOAuthFlow('hubspot' as CRMProvider, token, { returnTo });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not start CRM connect');
    } finally {
      setCrmOAuthBusy(false);
    }
  };

  const onPickFile = (f: File | null) => {
    setDocError(null);
    if (!f) return;
    const ok = /\.(pdf|docx)$/i.test(f.name);
    if (!ok) {
      setDocError('Use a PDF or DOCX file');
      return;
    }
    setDocFile(f);
    setDocTouched(true);
  };

  /**
   * Refresh profile then navigate.
   *
   * NOTE: We do NOT call fetchProfile() here. completeTeamOnboarding() already:
   *   1. Called applyTeamCompleteClientProfile() to optimistically patch Zustand with
   *      onboarding_completed=true immediately from the API response.
   *   2. Called fetchProfile() to sync from the server.
   *
   * Calling fetchProfile() a second time here races the DB commit and can return
   * onboarding_completed=false (via /api/onboarding/status), which overwrites the
   * optimistic patch and causes ProtectedRoute to redirect back to /onboarding.
   */
  const redirectAfterTeamFinish = async (reason: string, path: string) => {
    console.log('[onboarding/team] redirect after finish', { reason, path });
    try {
      router.push(path);
    } catch (e) {
      console.error('[onboarding/team] router.push failed', e);
      if (typeof window !== 'undefined') {
        window.location.assign(path);
      }
    }
  };

  const runFinish = async (fromSkip: boolean) => {
    if (completeTeamInFlightRef.current) {
      console.log('[onboarding/team] runFinish: ignored (already in flight)');
      return;
    }
    completeTeamInFlightRef.current = true;
    setFinishingTeamSetup(true);
    setSubmitError(null);
    const st0 = useOnboardingStore.getState();
    st0.setHatchEnabled(true);
    st0.setConnectionMethod(crmTouched && !fromSkip ? 'crm' : 'manual');
    try {
      if (teamCompleteApiSucceededRef.current) {
        console.log(
          '[onboarding/team] runFinish: complete-team already returned OK this session — skip API',
        );
        router.push('/hatch/dashboard');
        return;
      }
      const latest = useOnboardingStore.getState();
      const ws = (latest.whatSelling || whatSellingLocal).trim() || 'Product or service (to be refined)';
      const ind = (latest.industry || '').trim() || rawLabel;
      const size = latest.teamSize ?? TEAM_SIZE_NUM[teamSizeSeg] ?? 10;
      const org = (latest.organizationName || '').trim();
      if (org.length < 2) {
        console.error('[onboarding/team] runFinish: organization_name missing/short, skipping API', {
          org: latest.organizationName,
        });
        router.push('/hatch/dashboard');
        return;
      }
      if (!ind) {
        console.error('[onboarding/team] runFinish: industry missing, skipping API');
        router.push('/hatch/dashboard');
        return;
      }
      const payload = {
        organization_name: org,
        industry: ind,
        what_selling: ws,
        team_size: size,
        lead_acquisition_methods: ['Outbound Prospecting' as const],
        connection_method: (crmTouched && !fromSkip ? 'crm' : 'manual') as 'crm' | 'manual' | 'email',
        team_comparison_enabled: false,
        hatch_enabled: true,
        ...(() => {
          const w = (latest.teamCompanyWebsite || '').trim();
          return w ? { company_website: w } : {};
        })(),
      };
      console.log('[onboarding/team] runFinish: about to call POST /api/onboarding/complete-team', {
        fromSkip,
        organization_name: payload.organization_name,
        industry: payload.industry,
        has_company_website: Boolean(payload.company_website),
        team_size: payload.team_size,
      });
      let finishPath = '/hatch/dashboard';
      try {
        const result = await completeTeamOnboarding(payload);
        teamCompleteApiSucceededRef.current = true;
        finishPath = teamCompleteRedirectPath(result);
      } catch (e) {
        console.error('[onboarding/team] runFinish: complete-team failed', e);
        setSubmitError('Could not complete setup. Please try again.');
        return;
      }
      if (docFile && teamCompleteApiSucceededRef.current) {
        void uploadCompanyDocument(docFile).then(({ error: upErr }) => {
          if (upErr) {
            console.warn('Document upload after onboarding', upErr);
          }
        });
      }
      await redirectAfterTeamFinish('api-settled-ok', finishPath);
    } catch (outer) {
      console.error('[onboarding/team] runFinish: top-level error', outer);
      router.push('/hatch/dashboard');
    } finally {
      completeTeamInFlightRef.current = false;
      setFinishingTeamSetup(false);
    }
  };

  const onSkipDna = () => {
    // Must log first: confirms the button actually fires (see debug checklist).
    console.log('[onboarding/team] Skip: onClick received');
    void runFinish(true);
  };

  return (
    <div className={shell}>
      <StepProgress step={step} />

      <div className="absolute left-4 top-3 z-20 flex flex-col gap-1.5 sm:left-5 sm:top-4">
        <Link href="/" className="w-fit" aria-label="SalesNest home">
          <SalesNestLogo className="h-8 w-auto max-w-[180px] sm:h-9" />
        </Link>
        {step > 0 && !finishingTeamSetup && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 w-fit pl-0 text-xs text-muted-foreground hover:text-foreground"
            onClick={goBack}
          >
            <ArrowLeft className="mr-1 h-3.5 w-3.5" />
            Back
          </Button>
        )}
      </div>

      <div className={contentWrap}>
        <>
            {step === 0 && (
              <div className={cn('w-full max-w-2xl', stepAnim)} key="p0">
                <div className="mb-8 text-center sm:mb-10">
                  <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    Choose your workspace
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                    Set up a team in minutes, or talk to us for enterprise.
                  </p>
                </div>
                <div className="grid w-full grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
                  <button
                    type="button"
                    onClick={onPickTeam}
                    className={cn(
                      'group relative flex w-full flex-col rounded-2xl border border-border/80 text-left',
                      'bg-gradient-to-b from-card/95 to-card/50 shadow-sm transition-all duration-300',
                      'hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-lg',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
                    )}
                  >
                    <div className="p-6 sm:p-7">
                      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-primary/10 text-primary ring-1 ring-primary/15">
                        <Users className="h-6 w-6" />
                      </div>
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Team</p>
                      <h2 className="mt-1 text-lg font-semibold">Team workspace</h2>
                      <p className="mt-2 text-sm text-muted-foreground">Shared company context, training, and Hatch for your go-to-market team.</p>
                      <div className="mt-5 text-sm font-semibold text-primary">Continue →</div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onPickOrg}
                    className={cn(
                      'group relative flex w-full flex-col rounded-2xl border border-border/80 text-left',
                      'bg-gradient-to-b from-card/95 to-card/50 shadow-sm transition-all duration-300',
                      'hover:-translate-y-0.5 hover:border-violet-500/35 hover:shadow-lg',
                    )}
                  >
                    <div className="p-6 sm:p-7">
                      <div className="mb-2 flex items-start justify-between">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-800 dark:text-violet-200">
                          <Building2 className="h-6 w-6" />
                        </div>
                        <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-800 dark:text-violet-200">
                          Talk to sales
                        </span>
                      </div>
                      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Organization</p>
                      <h2 className="mt-1 text-lg font-semibold">Enterprise rollout</h2>
                      <p className="mt-2 text-sm text-muted-foreground">SSO, security, volume pricing, and a dedicated team.</p>
                      <div className="mt-5 text-sm font-semibold text-violet-800 dark:text-violet-200">Request demo →</div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {step === 1 && (
              <form
                onSubmit={onSubmitAccount}
                className={cn('w-full max-w-[420px]', stepAnim)}
                key="p1"
              >
                <h1 className="text-center text-2xl font-semibold sm:text-3xl">Create your workspace</h1>
                <p className="mt-2 text-center text-sm text-muted-foreground sm:text-base">
                  Start with your work email — we&apos;ll build your company profile automatically
                </p>
                {submitError ? (
                  <Alert variant="destructive" className="mt-4 text-left">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                ) : null}
                <div className="mt-6 space-y-4 text-left">
                  <div>
                    <Label htmlFor="work-email">Work email</Label>
                    <Input
                      id="work-email"
                      type="email"
                      className="mt-1.5 h-12 text-base"
                      autoFocus
                      autoComplete="email"
                      value={email}
                      onChange={(e) => onEmailFieldChange(e.target.value)}
                      onBlur={() => onEmailFieldChange(email)}
                      required
                      disabled={submitting}
                    />
                    {emailDomain && !isPersonal && domainHelpPill ? (
                      <p
                        className="mt-2 inline-flex w-full flex-wrap items-center gap-1 rounded-full border border-border bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground"
                        role="status"
                      >
                        <span>We&apos;ll look up {emailDomain} for you</span>
                      </p>
                    ) : null}
                    {isPersonal && emailDomain ? (
                      <p className="mt-2 text-xs text-muted-foreground" role="status">
                        Looks personal — what company do you work for?
                      </p>
                    ) : null}
                  </div>
                  {isPersonal && emailDomain ? (
                    <div>
                      <Label htmlFor="co-personal">Company name</Label>
                      <Input
                        id="co-personal"
                        className="mt-1.5 h-12"
                        value={companyForPersonal}
                        onChange={(e) => setCompanyForPersonal(e.target.value)}
                        placeholder="Acme Inc"
                        required
                        disabled={submitting}
                      />
                    </div>
                  ) : null}
                  <div>
                    <Label htmlFor="full-name">Full name</Label>
                    <Input
                      id="full-name"
                      className="mt-1.5 h-11"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pw1">Password</Label>
                    <Input
                      id="pw1"
                      type="password"
                      className="mt-1.5 h-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={6}
                      required
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <Label htmlFor="pw2">Confirm password</Label>
                    <Input
                      id="pw2"
                      type="password"
                      className="mt-1.5 h-11"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      minLength={6}
                      required
                      disabled={submitting}
                    />
                  </div>
                </div>
                <Button type="submit" className="mt-6 w-full rounded-xl shadow-btn-3d" size="lg" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      One moment
                    </>
                  ) : (
                    <>Continue &rarr;</>
                  )}
                </Button>
                <p className="mt-4 text-center text-xs text-muted-foreground">
                  Already have an account?{' '}
                  <Link className="font-medium text-primary underline-offset-2 hover:underline" href="/auth/login">
                    Sign in
                  </Link>
                </p>
              </form>
            )}

            {step === 2 && (
              <div className={cn('w-full max-w-[560px] text-left', stepAnim)} key="p2">
                <h1 className="text-center text-2xl font-semibold sm:text-3xl">Your company</h1>
                {workDomain && !isPersonal && lookupStatus === 'loading' ? (
                  <div className="mt-8 flex flex-col items-center gap-3 text-center">
                    <Loader2 className="h-7 w-7 shrink-0 animate-spin text-primary" />
                    <p className="text-sm text-muted-foreground">Looking up {workDomain}…</p>
                  </div>
                ) : null}
                {lookupStatus === 'ready' && workDomain && !isPersonal ? (
                  <p className="mt-2 text-center text-sm text-muted-foreground">
                    We found this from your domain — confirm or edit
                  </p>
                ) : null}
                {lookupStatus === 'ready' && isPersonal ? (
                  <p className="mt-2 text-center text-sm text-muted-foreground">
                    Company, industry, and an optional site help us tune your workspace.
                  </p>
                ) : null}
                {submitError ? (
                  <Alert variant="destructive" className="mt-3">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                ) : null}
                {lookupStatus === 'ready' ? (
                  <form
                    onSubmit={onCompanyNext}
                    className="mt-6 space-y-5 rounded-2xl border border-border/80 bg-card/60 p-5 sm:p-6"
                  >
                    {workDomain && !isPersonal ? (
                      <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        via domain lookup
                      </p>
                    ) : null}
                    <div>
                      <Label htmlFor="oname">Company name</Label>
                      <Input
                        id="oname"
                        className="mt-1.5 h-11"
                        value={organizationName}
                        onChange={(e) => setOrganizationName(e.target.value)}
                        required
                      />
                    </div>
                    <div>
                      <div className="mb-2 flex min-h-[1.5rem] flex-wrap items-center gap-2">
                        <Label>Industry</Label>
                        {industryInferBusy ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
                        ) : null}
                        {industrySuggestTag && verticalId && !industryTouched ? (
                          <span className="leading-none rounded border border-primary/30 bg-primary/5 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-primary">
                            {industrySuggestTag === 'ai' ? 'AI suggested' : 'Suggested'}
                          </span>
                        ) : null}
                      </div>
                      <p className="mb-2 text-xs text-muted-foreground">
                        We use this to shape training, Hatch, and coaching to your market.
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {INDUSTRY_PILL_OPTIONS.map((p) => {
                          const active = verticalId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setIndustryTouched(true);
                                setVerticalId(p.id);
                                if (p.id !== 'other') setCustomVertical('');
                                setIndustrySuggestTag(null);
                              }}
                              className={selectableChipClass(active)}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                      {verticalId === 'other' ? (
                        <div className="mt-2.5">
                          <Label className="text-xs text-muted-foreground" htmlFor="other-ind">
                            Your industry
                          </Label>
                          <Input
                            id="other-ind"
                            className="mt-1.5 h-9 text-sm"
                            value={customVertical}
                            onChange={(e) => {
                              setIndustryTouched(true);
                              setCustomVertical(e.target.value);
                            }}
                            placeholder="e.g. commercial solar, farm equipment"
                          />
                        </div>
                      ) : null}
                    </div>
                    <div>
                      <Label htmlFor="cweb" className="text-muted-foreground">
                        Website <span className="text-xs">(optional)</span>
                      </Label>
                      <Input
                        id="cweb"
                        inputMode="url"
                        autoComplete="url"
                        className="mt-1.5 h-11"
                        value={teamCompanyWebsite}
                        onChange={(e) => setTeamCompanyWebsite(e.target.value)}
                        placeholder="https://"
                      />
                      {teamCompanyWebsite ? (
                        <p className="mt-1 text-xs text-muted-foreground">We&apos;ll use this in your company profile</p>
                      ) : null}
                    </div>
                    <Button type="submit" className="w-full rounded-xl" size="lg">
                      {workDomain && !isPersonal ? 'Looks right →' : 'Confirm company →'}
                    </Button>
                  </form>
                ) : null}
              </div>
            )}

            {step === 3 && (
              <form onSubmit={onOfferNext} className={cn('w-full max-w-[560px] text-left', stepAnim)} key="p3">
                <h1 className="text-2xl font-semibold sm:text-3xl">What does your team sell?</h1>
                <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                  One line is enough — we use this to build your first training scenarios
                </p>
                {submitError ? (
                  <Alert variant="destructive" className="mt-4">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                ) : null}
                <div className="mt-6 space-y-4">
                  <div>
                    <Label htmlFor="ws">Product or service</Label>
                    <Textarea
                      id="ws"
                      rows={2}
                      className="mt-1.5 min-h-[72px] text-base"
                      value={whatSellingLocal}
                      onChange={(e) => {
                        setWhatSellingLocal(e.target.value);
                        setSellingImproveAux(null);
                      }}
                      placeholder="e.g. AI sales coaching platform for B2B revenue teams"
                    />
                    {sellingImproveAux ? (
                      <p className="mt-2 text-xs text-muted-foreground">{sellingImproveAux}</p>
                    ) : null}
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-2 h-8 gap-1.5 text-xs font-medium"
                      disabled={sellingImproveBusy}
                      onClick={() => void onImproveWhatSelling()}
                    >
                      {sellingImproveBusy ? (
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
                      ) : null}
                      {sellingJustImproved && !sellingImproveBusy ? 'Improved ✓' : 'Improve with AI ✦'}
                    </Button>
                  </div>
                  <div>
                    <p className="text-sm font-medium">Team size</p>
                    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {TEAM_SIZE_SEG.map((o) => {
                        const active = teamSizeSeg === o.id;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            className={cn(selectableChipClass(active), 'w-full min-h-10 text-center sm:min-h-11')}
                            onClick={() => setTeamSizeSeg(o.id)}
                          >
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <Button type="submit" className="mt-6 w-full rounded-xl shadow-btn-3d" size="lg" disabled={submitting}>
                  Continue &rarr;
                </Button>
              </form>
            )}

            {step === 4 && (
              <div className={cn('w-full max-w-[680px] text-left', stepAnim)} key="p4">
                <h1 className="text-2xl font-semibold sm:text-3xl">Want a richer company profile?</h1>
                <p className="mt-2 text-sm text-muted-foreground sm:max-w-xl sm:text-base">
                  Connect a source to automatically pull objections, deal patterns, and buyer context — or skip
                  and we&apos;ll ask a few quick questions after your workspace is ready.
                </p>
                {submitError && (
                  <Alert variant="destructive" className="mt-4">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                )}
                <div className="mt-6 grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
                  <Card
                    className={cn(
                      'flex flex-col border-0 p-0 transition-all',
                      crmTouched && 'bg-primary/5',
                    )}
                  >
                    <CardHeader className="shrink-0 p-4">
                      <PlugZap className="mb-2 h-6 w-6 text-primary" />
                      <CardTitle className="text-base">Connect CRM</CardTitle>
                      <CardDescription>
                        We&apos;ll analyze closed-lost reasons, deal notes, and pipeline patterns to build your
                        objection playbook automatically.
                      </CardDescription>
                    </CardHeader>
                    <div className="mt-auto space-y-2 p-4 pt-0">
                      <div className="flex flex-wrap gap-1">
                        {['HubSpot', 'Salesforce', 'Pipedrive'].map((l) => (
                          <span key={l} className="rounded-md border border-border/80 bg-muted/30 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                            {l}
                          </span>
                        ))}
                      </div>
                      {crmTouched ? (
                        <p className="text-xs text-primary">Connected — you&apos;re set to finish.</p>
                      ) : null}
                      <Button
                        type="button"
                        className="w-full rounded-lg"
                        onClick={onConnectCrm}
                        disabled={crmOAuthBusy || crmTouched || finishingTeamSetup}
                      >
                        {crmOAuthBusy ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                            Connecting…
                          </>
                        ) : crmTouched ? (
                          <>
                            Connected
                            <Check className="ml-1 h-4 w-4" />
                          </>
                        ) : (
                          'Connect CRM'
                        )}
                      </Button>
                    </div>
                  </Card>
                  <Card
                    className={cn(
                      'flex flex-col border-0 p-0 transition-all',
                      docTouched && 'bg-primary/5',
                    )}
                  >
                    <CardHeader className="p-4">
                      <FileUp className="mb-2 h-6 w-6 text-primary" />
                      <CardTitle className="text-base">Upload a doc</CardTitle>
                      <CardDescription>Playbook, battlecard, or sales deck — we extract objections and scenarios.</CardDescription>
                    </CardHeader>
                    <div className="mt-auto space-y-2 p-4 pt-0">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                        className="sr-only"
                        onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
                      />
                      {docError ? <p className="text-xs text-destructive">{docError}</p> : null}
                      {docTouched && docFile ? (
                        <p className="text-xs text-primary">Uploaded {docFile.name}</p>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        className="w-full rounded-lg"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={docTouched}
                      >
                        Upload file
                      </Button>
                    </div>
                  </Card>
                  <Card className="flex flex-col border-0 p-0">
                    <CardHeader className="p-4">
                      <ArrowRight className="mb-2 h-6 w-6 text-muted-foreground" />
                      <CardTitle className="text-base">Skip for now</CardTitle>
                      <CardDescription>We&apos;ll ask 2–3 short questions in-app after you land.</CardDescription>
                    </CardHeader>
                    <div className="mt-auto p-4 pt-0">
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full rounded-lg"
                        onClick={onSkipDna}
                        disabled={finishingTeamSetup}
                      >
                        {finishingTeamSetup ? (
                          <>
                            <Loader2 className="mr-2 h-3.5 w-3.5 shrink-0 animate-spin" />
                            Skipping…
                          </>
                        ) : (
                          <>Skip &rarr;</>
                        )}
                      </Button>
                    </div>
                  </Card>
                </div>
                {(crmTouched || docTouched) && (
                  <div className="mt-6 flex justify-center">
                    <Button
                      type="button"
                      size="lg"
                      className="rounded-xl shadow-btn-3d"
                      onClick={() => {
                        setSubmitError(null);
                        void runFinish(false);
                      }}
                      disabled={finishingTeamSetup}
                    >
                      {finishingTeamSetup ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                          Finishing…
                        </>
                      ) : (
                        <>Finish setup &rarr;</>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}
        </>
      </div>
    </div>
  );
}