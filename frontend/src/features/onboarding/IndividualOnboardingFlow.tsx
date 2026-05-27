'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ChevronRight,
  Loader2,
  Mail,
  Database,
  MessageSquare,
  User,
  Users,
  Building2,
  Inbox,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useOnboardingStore } from '@/lib/onboardingStore';
import { INDUSTRY_CONTEXTS } from '@/store/industryContextStore';
import { completeIndividualOnboarding, selectOnboardingPath } from '@/lib/onboardingComplete';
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
import { IntegrationCard } from '@/app/onboarding/components/IntegrationCard';
import { HatchNudgeModal } from '@/app/onboarding/components/HatchNudgeModal';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getGoalsForOutreachTypes } from '@/features/onboarding/goalMapping';
import type { CoachHints } from '@/features/onboarding/fetchCoachHints';
import { fetchOnboardingCoachHints } from '@/features/onboarding/fetchCoachHints';
import { buildLocalCoachHints } from '@/features/onboarding/localCoachHints';
import { OnboardingSection } from '@/features/onboarding/OnboardingSection';
import {
  OnboardingCoachInsightsPanel,
  onboardingCoachRailLayout,
} from '@/features/onboarding/OnboardingCoachInsightsPanel';
import type { IndividualRoleType } from '@/types/onboarding';

const OUTREACH_TYPES = [
  'Cold Calls',
  'Cold Emails',
  'LinkedIn Outreach',
  'In-Person',
  'Referrals',
  'Warm Intros',
  'Inbound Leads',
  'Events / Trade Shows',
];

const INTEGRATIONS = [
  {
    id: 'crm',
    name: 'CRM',
    description: 'HubSpot, Salesforce, Follow Up Boss',
    icon: <Database className="h-4 w-4" />,
  },
  {
    id: 'slack',
    name: 'Slack',
    description: 'Channel messages for coaching context',
    icon: <MessageSquare className="h-4 w-4" />,
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Read-only mail from selected labels',
    icon: <Mail className="h-4 w-4" />,
  },
  {
    id: 'google_workspace',
    name: 'Google Workspace',
    description: 'Workspace mail via Gmail API',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    id: 'outlook',
    name: 'Microsoft Outlook',
    description: 'Outlook folders for thread context',
    icon: <Inbox className="h-4 w-4" />,
  },
  {
    id: 'teams',
    name: 'Microsoft Teams',
    description: 'Teams channel messages (allowlisted)',
    icon: <Users className="h-4 w-4" />,
  },
];

const NAV = [
  { id: 'role', label: 'Role' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'outreach', label: 'Channels' },
  { id: 'goals', label: 'Goals' },
  { id: 'context', label: 'Offer' },
  { id: 'tools', label: 'Tools' },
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

export function IndividualOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, convertAnonToReal, registerUser, fetchProfile } = useAuthStore();
  const {
    setPath,
    roleType,
    setRoleType,
    industries,
    setIndustries,
    outreachTypes,
    setOutreachTypes,
    improvementGoals,
    setImprovementGoals,
    individualWhatSelling,
    individualWhoYouSellTo,
    individualCompanyWebsite,
    setIndividualWhatSelling,
    setIndividualWhoYouSellTo,
    setIndividualCompanyWebsite,
    integrations,
    setIntegrations,
  } = useOnboardingStore();

  const [verticalId, setVerticalId] = useState<string>(() => {
    const first = industries[0];
    if (!first) return INDUSTRY_CONTEXTS[0]?.id ?? 'automobile';
    const match = INDUSTRY_CONTEXTS.find((c) => c.label === first || c.id === first);
    if (match) return match.id;
    return 'other';
  });
  const [customVertical, setCustomVertical] = useState(() => {
    const first = industries[0];
    if (!first) return '';
    const match = INDUSTRY_CONTEXTS.find((c) => c.label === first || c.id === first);
    return match ? '' : first;
  });

  const rawLabel = industrySelectionToRawLabel(verticalId, customVertical, INDUSTRY_CONTEXTS);

  const [showManagerNudge, setShowManagerNudge] = useState(false);
  /** Server / merged API result; null until first successful fetch */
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
    setPath('individual');
    if (user && !user.is_anonymous) {
      selectOnboardingPath('individual').catch(() => {});
    }
  }, [setPath, user]);

  const hintPayload = useMemo(
    () => ({
      role_type: roleType,
      industry_context_id: verticalId,
      industry_label: rawLabel.trim(),
      outreach_types: outreachTypes,
      improvement_goals: improvementGoals,
      what_selling: individualWhatSelling,
      who_you_sell_to: individualWhoYouSellTo,
    }),
    [
      roleType,
      verticalId,
      rawLabel,
      outreachTypes,
      improvementGoals,
      individualWhatSelling,
      individualWhoYouSellTo,
    ]
  );
  const debouncedHintPayload = useDebounced(hintPayload, 450);

  const displayHints = useMemo(
    () =>
      remoteHints ??
      buildLocalCoachHints('individual', hintPayload as Record<string, unknown>),
    [remoteHints, hintPayload]
  );

  const coachRefreshing = fetchingRemoteHints && remoteHints !== null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setFetchingRemoteHints(true);
      try {
        const h = await fetchOnboardingCoachHints(
          'individual',
          debouncedHintPayload as Record<string, unknown>
        );
        if (!cancelled) setRemoteHints(h);
      } finally {
        if (!cancelled) setFetchingRemoteHints(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [debouncedHintPayload]);

  const availableGoals = useMemo(() => getGoalsForOutreachTypes(outreachTypes), [outreachTypes]);

  const progressPercent = useMemo(() => {
    let done = 0;
    const total = 6;
    if (roleType) done++;
    if (rawLabel.trim().length >= 2) done++;
    if (outreachTypes.length > 0) done++;
    if (improvementGoals.length > 0) done++;
    if (individualWhatSelling.trim().length >= 2 && individualWhoYouSellTo.trim().length >= 2) done++;
    if (user && !user.is_anonymous) done++;
    return Math.round((done / total) * 100);
  }, [
    roleType,
    rawLabel,
    outreachTypes.length,
    improvementGoals.length,
    individualWhatSelling,
    individualWhoYouSellTo,
    user,
  ]);

  const canFinishProfile =
    !!roleType &&
    rawLabel.trim().length >= 2 &&
    outreachTypes.length > 0 &&
    improvementGoals.length > 0 &&
    individualWhatSelling.trim().length >= 2 &&
    individualWhoYouSellTo.trim().length >= 2;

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

  function handleRoleSelect(role: IndividualRoleType) {
    setRoleType(role);
    if (role === 'manager') {
      setShowManagerNudge(true);
    } else {
      scrollTo('vertical');
    }
  }

  function toggleIntegration(id: string) {
    if (integrations.includes(id)) {
      setIntegrations(integrations.filter((i) => i !== id));
    } else {
      setIntegrations([...integrations, id]);
    }
  }

  const submitOnboarding = useCallback(async () => {
    if (!roleType) return;
    setIndustries([rawLabel.trim()]);
    await completeIndividualOnboarding({
      role_type: roleType,
      industries: [rawLabel.trim()],
      outreach_types: outreachTypes,
      improvement_goals: improvementGoals,
      what_selling: individualWhatSelling,
      who_you_sell_to: individualWhoYouSellTo,
      company_website: individualCompanyWebsite || undefined,
      integrations,
      commitment_accepted: true,
    });
    router.replace('/home');
  }, [
    setIndustries,
    roleType,
    rawLabel,
    outreachTypes,
    improvementGoals,
    individualWhatSelling,
    individualWhoYouSellTo,
    individualCompanyWebsite,
    integrations,
    router,
  ]);

  useEffect(() => {
    if (!canFinishProfile || !user || user.is_anonymous || completedRef.current) return;
    if (manualSignupRef.current) return;
    completedRef.current = true;
    setSubmitLoading(true);
    setSubmitError(null);
    submitOnboarding().catch((err: Error) => {
      completedRef.current = false;
      setSubmitError(err.message || 'Failed to complete onboarding');
      setSubmitLoading(false);
    });
  }, [canFinishProfile, user, submitOnboarding]);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    if (!canFinishProfile || !roleType) {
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
      completedRef.current = true;
      await submitOnboarding();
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
            Nest setup
          </p>
          <h1 className="text-balance text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
            One calm flow.{' '}
            <span className="text-muted-foreground">We capture context once — then tune the whole product.</span>
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground md:text-base">
            Scroll through each block at your pace. There are no page loads — only your profile taking shape.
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
            footnoteVariant="individual"
            variant="stack"
          />
        </div>

        <div className="space-y-8">
            <OnboardingSection
              id="role"
              eyebrow="Step 1"
              title="How do you operate?"
              description="Choose the lane that matches your day-to-day. You can switch to team onboarding if you lead a large org."
            >
              <div className="grid gap-3 md:grid-cols-2">
                <button
                  type="button"
                  onClick={() => handleRoleSelect('individual_rep')}
                  className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-all ${
                    roleType === 'individual_rep'
                      ? 'border-primary bg-primary/10 ring-1 ring-primary/25'
                      : 'border-border bg-card hover:border-primary/35'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <User className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">Individual contributor</p>
                    <p className="text-xs text-muted-foreground">You carry the quota yourself.</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRoleSelect('manager')}
                  className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-all ${
                    roleType === 'manager'
                      ? 'border-primary bg-primary/10 ring-1 ring-primary/25'
                      : 'border-border bg-card hover:border-primary/35'
                  }`}
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Users className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">Sales manager</p>
                    <p className="text-xs text-muted-foreground">You coach sellers and inspect the funnel.</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="vertical"
              eyebrow="Step 2"
              title="Which vertical do you sell into?"
              description="This becomes your locked industry context across Training Hub, Hatch, and lead coaching."
            >
              <IndustryVerticalPicker
                valueId={verticalId}
                customText={customVertical}
                onChangeId={setVerticalId}
                onChangeCustom={setCustomVertical}
              />
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    setIndustries([rawLabel.trim()]);
                    scrollTo('outreach');
                  }}
                  disabled={rawLabel.trim().length < 2}
                >
                  Continue to channels
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="outreach"
              eyebrow="Step 3"
              title="How do you earn conversations?"
              description="Select every motion you rely on weekly — we map skills and drills to these motions."
            >
              <BubbleMultiSelect
                options={OUTREACH_TYPES}
                selected={outreachTypes}
                onChange={setOutreachTypes}
                allowOther
                otherPlaceholder="Add another method…"
              />
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => scrollTo('goals')}
                  disabled={outreachTypes.length === 0}
                >
                  Continue to goals
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="goals"
              eyebrow="Step 4"
              title="What should we improve first?"
              description="Goals react to the channels you picked — pick as many as matter this quarter."
            >
              <BubbleMultiSelect
                options={availableGoals}
                selected={improvementGoals}
                onChange={setImprovementGoals}
              />
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => scrollTo('context')}
                  disabled={improvementGoals.length === 0}
                >
                  Continue to offer
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="context"
              eyebrow="Step 5"
              title="Describe what you sell"
              description="Plain language is perfect — this seeds scenarios, personas, and your company profile."
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="what-selling">What do you sell?</Label>
                  <Input
                    id="what-selling"
                    placeholder="e.g. compliance automation for regional banks"
                    value={individualWhatSelling}
                    onChange={(e) => setIndividualWhatSelling(e.target.value)}
                    className="h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="who-sell-to">Who buys it?</Label>
                  <Input
                    id="who-sell-to"
                    placeholder="e.g. CFO + Head of Risk at Series B fintechs"
                    value={individualWhoYouSellTo}
                    onChange={(e) => setIndividualWhoYouSellTo(e.target.value)}
                    className="h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="company-website" className="text-muted-foreground">
                    Company website <span className="text-xs">(optional)</span>
                  </Label>
                  <Input
                    id="company-website"
                    placeholder="https://"
                    value={individualCompanyWebsite}
                    onChange={(e) => setIndividualCompanyWebsite(e.target.value)}
                    className="h-11"
                  />
                </div>
              </div>
              <div className="mt-6 flex justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => scrollTo('tools')}
                  disabled={
                    individualWhatSelling.trim().length < 2 || individualWhoYouSellTo.trim().length < 2
                  }
                >
                  Continue to tools
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="tools"
              eyebrow="Step 6"
              title="Connect your stack"
              description="Optional — link what you use so coaching can meet you inside real workflows."
            >
              <div className="grid gap-3 sm:grid-cols-2">
                {INTEGRATIONS.map((integration) => (
                  <IntegrationCard
                    key={integration.id}
                    name={integration.name}
                    description={integration.description}
                    icon={integration.icon}
                    connected={integrations.includes(integration.id)}
                    onToggle={() => toggleIntegration(integration.id)}
                  />
                ))}
              </div>
              <p className="mt-4 text-sm text-muted-foreground">
                After you create your account, connect OAuth sources under{' '}
                <span className="font-medium text-foreground">Settings → Integrations</span> (workplace
                section). Add allowlists, then run sync for Company DNA context.
              </p>
              <div className="mt-6 flex justify-end">
                <Button type="button" variant="secondary" onClick={() => scrollTo('account')}>
                  Continue to account
                </Button>
              </div>
            </OnboardingSection>

            <OnboardingSection
              id="account"
              eyebrow="Step 7"
              title="Save your workspace"
              description="Create the account that carries this profile into every SalesNest experience."
            >
              <form onSubmit={handleSignup} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Jordan Lee"
                      required
                      disabled={submitLoading}
                      autoComplete="name"
                      className="bg-[#222226] border-white/[0.07] text-[#F2F2F7] placeholder:text-[#505058] hover:border-white/[0.11] focus:border-[#4F8EF7] focus:ring-[rgba(79,142,247,0.20)] focus:ring-offset-0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Work email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      disabled={submitLoading}
                      autoComplete="email"
                      className="bg-[#222226] border-white/[0.07] text-[#F2F2F7] placeholder:text-[#505058] hover:border-white/[0.11] focus:border-[#4F8EF7] focus:ring-[rgba(79,142,247,0.20)] focus:ring-offset-0"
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
                      autoComplete="new-password"
                      className="bg-[#222226] border-white/[0.07] text-[#F2F2F7] placeholder:text-[#505058] hover:border-white/[0.11] focus:border-[#4F8EF7] focus:ring-[rgba(79,142,247,0.20)] focus:ring-offset-0"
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
                      autoComplete="new-password"
                      className="bg-[#222226] border-white/[0.07] text-[#F2F2F7] placeholder:text-[#505058] hover:border-white/[0.11] focus:border-[#4F8EF7] focus:ring-[rgba(79,142,247,0.20)] focus:ring-offset-0"
                    />
                  </div>
                </div>
                {submitError && (
                  <Alert variant="destructive">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                )}
                <Button
                  type="submit"
                  variant="gradient"
                  size="lg"
                  className="w-full border-0 bg-[#4F8EF7] text-[#FFFFFF] hover:bg-[#3D7DE0] active:bg-[#3269C8]"
                  disabled={submitLoading || !canFinishProfile}
                >
                  {submitLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating workspace…
                    </>
                  ) : (
                    'Create account & enter SalesNest'
                  )}
                </Button>
                <p className="text-center text-xs text-[#8E8E9A]">
                  Already have an account?{' '}
                  <Link href="/auth/login" className="font-medium text-[#4F8EF7] underline underline-offset-4 hover:text-[#3D7DE0]">
                    Sign in
                  </Link>
                </p>
              </form>
            </OnboardingSection>
        </div>
      </div>

      {/* Fixed right rail: stays in view while the form scrolls (lg+). */}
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
            footnoteVariant="individual"
            variant="rail"
          />
        </div>
      </div>

      <HatchNudgeModal
        open={showManagerNudge}
        onClose={() => {
          setShowManagerNudge(false);
          scrollTo('vertical');
        }}
        onSwitchToTeam={() => router.push('/onboarding/team')}
      />
    </>
  );
}
