'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Sparkles, GraduationCap, X, Users, BarChart3 } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { completeTeamOnboarding, selectOnboardingPath } from '@/lib/onboardingComplete';
import {
  onboardingShellRowClass,
  ONBOARDING_COACH_RAIL_INNER_PAD_X,
} from '@/app/onboarding/onboardingShellClasses';
import { OnboardingProgressBar } from '@/app/onboarding/components/OnboardingProgressBar';
import { OnboardingProgressSticky } from '@/app/onboarding/components/OnboardingProgressSticky';
import {
  IndustryVerticalPicker,
  industrySelectionToRawLabel,
} from '@/app/onboarding/components/IndustryVerticalPicker';
import { BubbleMultiSelect } from '@/app/onboarding/components/BubbleMultiSelect';
import { CrmPlatformSelector } from '@/app/onboarding/components/CrmPlatformSelector';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import type { CoachHints } from '@/features/onboarding/fetchCoachHints';
import { fetchOnboardingCoachHints } from '@/features/onboarding/fetchCoachHints';
import { buildLocalCoachHints } from '@/features/onboarding/localCoachHints';
import { OnboardingSection } from '@/features/onboarding/OnboardingSection';
import {
  OnboardingCoachInsightsPanel,
  onboardingCoachRailLayout,
} from '@/features/onboarding/OnboardingCoachInsightsPanel';

const LEAD_METHODS = [
  'Inbound Marketing',
  'Walk-in Leads',
  'Outbound Prospecting',
  'Referrals',
  'LinkedIn',
  'Events',
  'Partners',
  'Cold Email',
  'Cold Calls',
];

const NAV = [
  { id: 'company', label: 'Company' },
  { id: 'offer', label: 'Offer' },
  { id: 'leads', label: 'Leads' },
  { id: 'crm', label: 'CRM' },
  { id: 'hatch', label: 'Hatch' },
  { id: 'prefs', label: 'Team' },
  { id: 'account', label: 'Account' },
] as const;

function useDebounced<T>(value: T, delay: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

export function TeamOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, convertAnonToReal, registerUser, fetchProfile } = useAuthStore();
  const {
    setPath,
    organizationName,
    setOrganizationName,
    teamCompanyWebsite,
    setTeamCompanyWebsite,
    industry,
    setIndustry,
    whatSelling,
    setWhatSelling,
    teamSize,
    setTeamSize,
    leadAcquisitionMethods,
    setLeadAcquisitionMethods,
    setConnectionMethod,
    teamComparisonEnabled,
    setTeamComparisonEnabled,
    setHatchEnabled,
  } = useOnboardingStore();

  const [verticalId, setVerticalId] = useState<string>(() => {
    if (!industry) return INDUSTRY_CONTEXTS[0]?.id ?? 'automobile';
    const match = INDUSTRY_CONTEXTS.find((c) => c.label === industry || c.id === industry);
    if (match) return match.id;
    return 'other';
  });
  const [customVertical, setCustomVertical] = useState(() => {
    if (!industry) return '';
    const match = INDUSTRY_CONTEXTS.find((c) => c.label === industry || c.id === industry);
    return match ? '' : industry;
  });

  const rawLabel = industrySelectionToRawLabel(verticalId, customVertical, INDUSTRY_CONTEXTS);

  const [selectedCrm, setSelectedCrm] = useState<string | null>(null);
  const [crmStepDone, setCrmStepDone] = useState(false);
  const [hatchChoice, setHatchChoice] = useState<'unset' | 'on' | 'off'>('unset');
  const [prefsAck, setPrefsAck] = useState(false);
  const [remoteHints, setRemoteHints] = useState<CoachHints | null>(null);
  const [fetchingRemoteHints, setFetchingRemoteHints] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const completedRef = useRef(false);
  const manualSignupRef = useRef(false);

  useEffect(() => {
    setPath('team');
    if (user && !user.is_anonymous) {
      selectOnboardingPath('team').catch(() => {});
    }
  }, [setPath, user]);

  const hintPayload = useMemo(
    () => ({
      organization_name: organizationName,
      company_website: teamCompanyWebsite.trim() || undefined,
      industry_context_id: verticalId,
      industry_label: rawLabel.trim(),
      what_selling: whatSelling,
      team_size: teamSize,
      lead_acquisition_methods: leadAcquisitionMethods,
      hatch_enabled: hatchChoice === 'on',
    }),
    [
      organizationName,
      teamCompanyWebsite,
      verticalId,
      rawLabel,
      whatSelling,
      teamSize,
      leadAcquisitionMethods,
      hatchChoice,
    ]
  );
  const debouncedHintPayload = useDebounced(hintPayload, 450);

  const displayHints = useMemo(
    () =>
      remoteHints ?? buildLocalCoachHints('team', hintPayload as Record<string, unknown>),
    [remoteHints, hintPayload]
  );

  const coachRefreshing = fetchingRemoteHints && remoteHints !== null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setFetchingRemoteHints(true);
      try {
        const h = await fetchOnboardingCoachHints('team', debouncedHintPayload as Record<string, unknown>);
        if (!cancelled) setRemoteHints(h);
      } finally {
        if (!cancelled) setFetchingRemoteHints(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedHintPayload]);

  const progressPercent = useMemo(() => {
    const total = 7;
    let done = 0;
    if (organizationName.trim().length >= 2 && rawLabel.trim().length >= 2) done++;
    if (whatSelling.trim().length >= 3 && teamSize !== null && teamSize >= 1) done++;
    if (leadAcquisitionMethods.length > 0) done++;
    if (crmStepDone) done++;
    if (hatchChoice !== 'unset') done++;
    if (prefsAck) done++;
    if (user && !user.is_anonymous) done++;
    return Math.min(100, Math.round((done / total) * 100));
  }, [
    organizationName,
    rawLabel,
    whatSelling,
    teamSize,
    leadAcquisitionMethods.length,
    crmStepDone,
    hatchChoice,
    prefsAck,
    user,
  ]);

  const canFinishProfile =
    organizationName.trim().length >= 2 &&
    rawLabel.trim().length >= 2 &&
    whatSelling.trim().length >= 3 &&
    teamSize !== null &&
    teamSize >= 1 &&
    leadAcquisitionMethods.length > 0 &&
    crmStepDone &&
    hatchChoice !== 'unset' &&
    prefsAck;

  const scrollTo = useCallback((id: string) => {
    document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  useEffect(() => {
    const s = searchParams.get('section');
    if (s) {
      const t = requestAnimationFrame(() => scrollTo(s));
      return () => cancelAnimationFrame(t);
    }
  }, [searchParams, scrollTo]);

  function applyCrmContinue() {
    if (selectedCrm) {
      setConnectionMethod('crm');
    } else {
      setConnectionMethod('manual');
    }
    setCrmStepDone(true);
    scrollTo('hatch');
  }

  function applyCrmSkip() {
    setConnectionMethod('manual');
    setSelectedCrm(null);
    setCrmStepDone(true);
    scrollTo('hatch');
  }

  const submitTeam = useCallback(async () => {
    const site = teamCompanyWebsite.trim();
    await completeTeamOnboarding({
      organization_name: organizationName,
      industry: rawLabel.trim(),
      what_selling: whatSelling,
      team_size: teamSize!,
      lead_acquisition_methods: leadAcquisitionMethods,
      connection_method: selectedCrm ? 'crm' : 'manual',
      team_comparison_enabled: teamComparisonEnabled,
      hatch_enabled: hatchChoice === 'on',
      ...(site ? { company_website: site } : {}),
    });
    router.replace(hatchChoice === 'on' ? '/hatch/admin' : '/home');
  }, [
    organizationName,
    rawLabel,
    whatSelling,
    teamSize,
    leadAcquisitionMethods,
    selectedCrm,
    teamCompanyWebsite,
    teamComparisonEnabled,
    hatchChoice,
    router,
  ]);

  useEffect(() => {
    if (!canFinishProfile || !user || user.is_anonymous || completedRef.current) return;
    if (manualSignupRef.current) return;
    completedRef.current = true;
    setSubmitLoading(true);
    setSubmitError(null);
    submitTeam().catch((err: Error) => {
      completedRef.current = false;
      setSubmitError(err.message || 'Failed to complete onboarding');
      setSubmitLoading(false);
    });
  }, [canFinishProfile, user, submitTeam]);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    if (!canFinishProfile) {
      setSubmitError('Complete the sections above first.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Passwords do not match');
      return;
    }
    if (password.length < 6) {
      setSubmitError('Password must be at least 6 characters');
      return;
    }

    manualSignupRef.current = true;
    setSubmitLoading(true);
    try {
      const hasAnonSession = user?.is_anonymous === true;
      const { error: authError } = hasAnonSession
        ? await convertAnonToReal(email, password, fullName)
        : await registerUser(email, password, fullName);
      if (authError) {
        manualSignupRef.current = false;
        setSubmitError(authError.message || 'Failed to create account');
        setSubmitLoading(false);
        return;
      }
      await fetchProfile();
      setIndustry(rawLabel.trim());
      completedRef.current = true;
      await submitTeam();
    } catch (err: unknown) {
      manualSignupRef.current = false;
      completedRef.current = false;
      const message = err instanceof Error ? err.message : 'Something went wrong';
      setSubmitError(message);
      setSubmitLoading(false);
    }
  }

  return (
    <>
      <OnboardingProgressSticky>
        <OnboardingProgressBar percent={progressPercent} />
      </OnboardingProgressSticky>
      <div
        className={cn(
          'relative pb-8 pt-6 md:pb-10 md:pt-8',
          onboardingShellRowClass()
        )}
      >
        <div className="mb-8 space-y-3 text-center md:text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-muted-foreground">
            Team workspace
          </p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            Align your revenue team in one pass.{' '}
            <span className="text-muted-foreground">No hopping between screens.</span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Company DNA, lead motion, CRM, and Hatch — captured once, applied everywhere after login.
          </p>
        </div>

        <div className="mb-6 flex flex-wrap items-center justify-center gap-2 md:justify-start">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => scrollTo(item.id)}
              className="rounded-full border border-border/80 bg-background/60 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mb-8 lg:hidden">
          <OnboardingCoachInsightsPanel
            hints={displayHints}
            hintsLoading={coachRefreshing}
            footnoteVariant="team"
            variant="stack"
          />
        </div>

        <div className="space-y-8">
            <OnboardingSection
              id="company"
              eyebrow="Company"
              title="Who are you building pipeline for?"
              description="Legal name plus the vertical we should optimize every scenario against."
            >
              <div className="space-y-4">
                <div>
                  <Label htmlFor="org-name">Company name</Label>
                  <Input
                    id="org-name"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Acme Revenue Labs"
                    className="mt-1.5 h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="team-company-website" className="text-muted-foreground">
                    Company Website <span className="text-xs">(optional)</span>
                  </Label>
                  <Input
                    id="team-company-website"
                    inputMode="url"
                    autoComplete="url"
                    value={teamCompanyWebsite}
                    onChange={(e) => setTeamCompanyWebsite(e.target.value)}
                    placeholder="https://yourcompany.com"
                    className="h-11"
                  />
                </div>
                <IndustryVerticalPicker
                  valueId={verticalId}
                  customText={customVertical}
                  onChangeId={setVerticalId}
                  onChangeCustom={setCustomVertical}
                />
              </div>
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setIndustry(rawLabel.trim());
                    scrollTo('offer');
                  }}
                  disabled={organizationName.trim().length < 2 || rawLabel.trim().length < 2}
                >
                  Continue
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="offer"
              eyebrow="Offer"
              title="What does the team sell?"
              description="Product clarity keeps scenarios tight and Hatch courses relevant."
            >
              <div className="space-y-4">
                <div>
                  <Label htmlFor="what-selling">Product or service</Label>
                  <Input
                    id="what-selling"
                    value={whatSelling}
                    onChange={(e) => setWhatSelling(e.target.value)}
                    placeholder="e.g. Embedded payments for mid-market retailers"
                    className="mt-1.5 h-11"
                  />
                </div>
                <div>
                  <Label htmlFor="team-size">Team size</Label>
                  <Input
                    id="team-size"
                    type="number"
                    min={1}
                    value={teamSize ?? ''}
                    onChange={(e) => setTeamSize(parseInt(e.target.value, 10) || 0)}
                    placeholder="Number of quota-carrying reps"
                    className="mt-1.5 h-11"
                  />
                  <p className="mt-1 text-xs text-muted-foreground">Include AEs and SDRs who run outreach.</p>
                </div>
              </div>
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => scrollTo('leads')}
                  disabled={whatSelling.trim().length < 3 || !teamSize || teamSize < 1}
                >
                  Continue
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="leads"
              eyebrow="Pipeline"
              title="How does this team acquire leads?"
              description="We mirror these motions inside Training Hub drills and lead coaching."
            >
              <BubbleMultiSelect
                options={LEAD_METHODS}
                selected={leadAcquisitionMethods}
                onChange={setLeadAcquisitionMethods}
              />
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => scrollTo('crm')}
                  disabled={leadAcquisitionMethods.length === 0}
                >
                  Continue
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="crm"
              eyebrow="Systems"
              title="Connect CRM now?"
              description="Optional — connect later without redoing this flow. Selecting a vendor flags your intent so we can prioritize integrations."
            >
              <CrmPlatformSelector selected={selectedCrm} onSelect={setSelectedCrm} />
              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
                <Button type="button" variant="ghost" onClick={applyCrmSkip}>
                  Skip for now
                </Button>
                <Button type="button" onClick={applyCrmContinue}>
                  Save & continue
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="hatch"
              eyebrow="Programs"
              title="Enable Hatch for structured onboarding?"
              description="Hatch sequences AI-led courses for new hires — ideal for fast-moving B2B teams."
            >
              <div className="grid gap-4 md:grid-cols-2">
                <Card
                  className={`cursor-pointer border-2 p-5 transition-all ${
                    hatchChoice === 'on'
                      ? 'border-primary bg-primary/5 shadow-md'
                      : 'border-border hover:border-primary/40'
                  }`}
                  onClick={() => {
                    setHatchChoice('on');
                    setHatchEnabled(true);
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <GraduationCap className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base">Enable Hatch</CardTitle>
                  </div>
                  <CardDescription className="mt-3 text-sm leading-relaxed">
                    AI coaching paths, lesson generation, and readiness tracking for every cohort.
                  </CardDescription>
                  <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                    <li className="flex gap-2">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
                      Auto-generated curricula
                    </li>
                    <li className="flex gap-2">
                      <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      Manager visibility into progress
                    </li>
                    <li className="flex gap-2">
                      <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      Skill benchmarks tied to your vertical
                    </li>
                  </ul>
                </Card>
                <Card
                  className={`cursor-pointer border-2 p-5 transition-all ${
                    hatchChoice === 'off'
                      ? 'border-primary bg-primary/5 shadow-md'
                      : 'border-border hover:border-primary/40'
                  }`}
                  onClick={() => {
                    setHatchChoice('off');
                    setHatchEnabled(false);
                  }}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                      <X className="h-5 w-5" />
                    </div>
                    <CardTitle className="text-base">Not yet</CardTitle>
                  </div>
                  <CardDescription className="mt-3 text-sm leading-relaxed">
                    Stay focused on core training and leaderboards. You can enable Hatch anytime from settings.
                  </CardDescription>
                </Card>
              </div>
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={hatchChoice === 'unset'}
                  onClick={() => scrollTo('prefs')}
                >
                  Continue
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="prefs"
              eyebrow="Governance"
              title="Team experience defaults"
              description="Fine-grain controls stay editable later — this just sets the baseline."
            >
              <div className="rounded-2xl border border-border/80 bg-muted/10 p-4">
                <div className="flex items-start gap-3">
                  <Checkbox
                    id="comparison"
                    checked={teamComparisonEnabled}
                    onCheckedChange={(checked) => setTeamComparisonEnabled(checked === true)}
                  />
                  <div>
                    <label htmlFor="comparison" className="text-sm font-medium text-foreground">
                      Enable anonymized peer comparison
                    </label>
                    <p className="text-xs text-muted-foreground">
                      Reps see how they stack on skills without exposing deal-level data.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setPrefsAck(true);
                    scrollTo('account');
                  }}
                >
                  Continue to account
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="account"
              eyebrow="Security"
              title="Create the admin account"
              description="This user provisions seats, integrations, and Hatch programs."
            >
              {submitError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      required
                      disabled={submitLoading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      disabled={submitLoading}
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="password">Password</Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={6}
                      disabled={submitLoading}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirm password</Label>
                    <Input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={6}
                      disabled={submitLoading}
                    />
                  </div>
                </div>
                <Button
                  type="submit"
                  variant="gradient"
                  size="lg"
                  className="w-full"
                  disabled={submitLoading || !canFinishProfile}
                >
                  {submitLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating workspace…
                    </>
                  ) : (
                    'Create team workspace'
                  )}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Already have an account?{' '}
                  <Link href="/auth/login" className="font-medium text-primary underline underline-offset-4">
                    Sign in
                  </Link>
                </p>
              </form>
            </OnboardingSection>
        </div>
      </div>

      <div
        className={cn(
          'hidden lg:flex',
          onboardingCoachRailLayout.top,
          onboardingCoachRailLayout.height,
          'fixed right-0 z-[35] w-[min(400px,33vw)] xl:w-[420px]',
          'flex-col bg-background/90 shadow-[-12px_0_32px_-20px_rgba(0,0,0,0.35)]',
          'backdrop-blur-md supports-[backdrop-filter]:bg-background/85'
        )}
        aria-label="Live coaching insights"
      >
        <div
          className={cn(
            'min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-contain py-6 xl:py-8',
            'pb-[max(1.5rem,env(safe-area-inset-bottom))]',
            ONBOARDING_COACH_RAIL_INNER_PAD_X
          )}
        >
          <OnboardingCoachInsightsPanel
            hints={displayHints}
            hintsLoading={coachRefreshing}
            footnoteVariant="team"
            variant="rail"
          />
        </div>
      </div>
    </>
  );
}
