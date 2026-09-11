'use client';

import { FormEvent, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useRouter } from 'next/navigation';
import { Building2, Check, Copy, Layers, Loader2, Mail, Plus, Sparkles, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { OnboardingTopProgress } from '@/app/onboarding/components/OnboardingTopProgress';
import {
  onbCardShell,
  onbFieldHelp,
  onbFieldLabel,
  onbStepPrimaryBtn,
} from '@/app/onboarding/onboardingBlockTheme';
import { OnboardingCardFooter } from '@/features/onboarding/onboardingStepChrome';
import { useOnboardingShellTheme } from '@/hooks/useOnboardingShellTheme';
import {
  commitOwnerOnboarding,
  selectDealership,
  type OwnerStoreAssignment,
} from '@/features/owner-portfolio/api';
import { writeActiveUnitId } from '@/lib/auth/roles';
import { useAuthStore } from '@/store/authStore';
import { markOnboardingCompleteClientProfile } from '@/lib/onboardingDnaReview';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { SimplifiedTeamOnboardingFlow } from '@/features/onboarding/SimplifiedTeamOnboardingFlow';

type DnaMode = 'self' | 'invite' | 'later';
type Step = 'stores' | 'assign' | 'shared' | 'dna';

type DraftStore = {
  key: string;
  name: string;
  mode: DnaMode;
  email: string;
};

const MODE_COPY: Record<
  DnaMode,
  { title: string; hint: string; icon: typeof Sparkles }
> = {
  self: {
    title: 'I’ll do it now',
    hint: 'You’ll upload documents and build Company DNA next.',
    icon: Sparkles,
  },
  invite: {
    title: 'Invite a manager',
    hint: 'They get an email and finish DNA when they sign in.',
    icon: Mail,
  },
  later: {
    title: 'Decide later',
    hint: 'The store is saved. You can finish DNA anytime.',
    icon: Building2,
  },
};

const stepEase = { duration: 0.32, ease: [0.22, 1, 0.36, 1] as const };

function isValidEmail(value: string) {
  const v = value.trim();
  return v.includes('@') && v.includes('.') && v.length >= 5;
}

export function OwnerOnboardingFlow() {
  const router = useRouter();
  const { style: onbThemeStyle, colorSchemeClass } = useOnboardingShellTheme();
  const [step, setStep] = useState<Step>('stores');
  const [stores, setStores] = useState<DraftStore[]>([
    { key: '1', name: '', mode: 'self', email: '' },
  ]);
  const [sharedChoice, setSharedChoice] = useState<'shared' | 'separate'>('shared');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dnaUnitIds, setDnaUnitIds] = useState<string[]>([]);
  const [dnaCopyShared, setDnaCopyShared] = useState(false);
  const committedRef = useRef(false);

  const named = stores.filter((s) => s.name.trim().length >= 2);
  const single = named.length <= 1;
  const selfStores = named.filter((s) => s.mode === 'self');
  const inviteInvalid = named.some((s) => s.mode === 'invite' && !isValidEmail(s.email));

  const stepIndex = step === 'stores' ? 1 : step === 'assign' ? 2 : 3;
  const totalSteps = selfStores.length >= 2 || step === 'shared' ? 3 : 2;

  const title = useMemo(() => {
    if (step === 'stores') {
      return named.length <= 1 && stores.length === 1 ? 'What’s your store called?' : 'Add your stores';
    }
    if (step === 'assign') {
      return single ? 'Who should set up Company DNA?' : 'Who sets up DNA for each store?';
    }
    return 'Use one setup for all stores?';
  }, [step, single, named.length, stores.length]);

  const subtitle = useMemo(() => {
    if (step === 'stores') {
      return stores.length === 1
        ? 'Just the name for now. You can add more stores here or later from Settings.'
        : 'Each store gets its own Company DNA. A name is enough to create it.';
    }
    if (step === 'assign') {
      return single
        ? 'You can build it yourself, send it to a manager, or skip for now. Skipping will not block you.'
        : 'Pick one option per store. Decide later is fine. You can still use your portfolio.';
    }
    return 'We copy the finished DNA onto each store as its own record. You can customize one later without changing the others.';
  }, [step, single, stores.length]);

  const nextHint = useMemo(() => {
    if (selfStores.length === 0) {
      const invited = named.filter((s) => s.mode === 'invite').length;
      if (invited) return 'Next: we send invites and take you to your portfolio.';
      return 'Next: you land in your portfolio. DNA can wait.';
    }
    if (selfStores.length === 1) {
      return `Next: upload documents for ${selfStores[0].name.trim()}.`;
    }
    if (step !== 'shared') {
      return `Next: choose one DNA setup for ${selfStores.length} stores, or a separate one each.`;
    }
    return sharedChoice === 'shared'
      ? `Next: one upload, then we copy DNA to ${selfStores.length} stores.`
      : `Next: upload documents for ${selfStores[0].name.trim()}, then the remaining stores.`;
  }, [named, selfStores, step, sharedChoice]);

  function goToDna(unitIds: string[], copyShared: boolean) {
    setDnaUnitIds(unitIds);
    setDnaCopyShared(copyShared);
    setStep('dna');
  }

  async function commit(copyShared: boolean) {
    setBusy(true);
    setError(null);
    if (committedRef.current && dnaUnitIds.length) {
      setBusy(false);
      goToDna(dnaUnitIds, copyShared);
      return;
    }
    const payload: OwnerStoreAssignment[] = named.map((s) => ({
      name: s.name.trim(),
      dna_setup_mode: s.mode,
      manager_email: s.mode === 'invite' ? s.email.trim().toLowerCase() : undefined,
    }));
    const res = await commitOwnerOnboarding(payload);
    if (res.error || !res.data) {
      setBusy(false);
      setError(res.error ?? 'Could not save stores. Check the names and try again.');
      return;
    }
    markOnboardingCompleteClientProfile();
    void useAuthStore.getState().fetchProfile({ force: true });
    const selfIds = res.data.self_unit_ids ?? [];
    if (selfIds[0]) {
      await selectDealership(selfIds[0]);
      writeActiveUnitId(selfIds[0]);
    }
    committedRef.current = true;
    setBusy(false);
    if (selfIds.length === 0) {
      router.replace('/owner');
      return;
    }
    goToDna(selfIds, copyShared);
  }

  function goAssign(e?: FormEvent) {
    e?.preventDefault();
    if (named.length < 1) return;
    setError(null);
    setStep('assign');
  }

  function goForwardFromAssign() {
    if (inviteInvalid) {
      setError('Add a valid email for each store you’re inviting a manager to.');
      return;
    }
    setError(null);
    if (selfStores.length >= 2) setStep('shared');
    else void commit(false);
  }

  function updateStore(key: string, patch: Partial<DraftStore>) {
    setStores((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function goOwnerBack() {
    setError(null);
    setStep(selfStores.length >= 2 ? 'shared' : 'assign');
  }

  if (step === 'dna' && dnaUnitIds.length) {
    return (
      <motion.div
        className="fixed inset-0 z-[1]"
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        transition={stepEase}
      >
        <SimplifiedTeamOnboardingFlow
          ownerUnitIds={dnaUnitIds}
          ownerCopyShared={dnaCopyShared}
          onOwnerBack={goOwnerBack}
        />
      </motion.div>
    );
  }

  return (
    <div
      className={cn(
        'fixed inset-0 z-[1] flex flex-col overflow-hidden bg-[color:var(--bg)] text-[color:var(--t1)]',
        colorSchemeClass,
      )}
      style={onbThemeStyle}
    >
      <div className="fixed left-0 right-0 top-0 z-[3] bg-[color:var(--bg)] px-4 sm:pl-6 sm:pr-28">
        <OnboardingTopProgress
          fullWidthBar
          currentStep={stepIndex}
          totalSteps={totalSteps}
          label={step === 'stores' ? 'Stores' : step === 'assign' ? 'DNA owner' : 'Shared DNA'}
          onBack={
            step === 'stores'
              ? undefined
              : () => {
                  setError(null);
                  setStep(step === 'shared' ? 'assign' : 'stores');
                }
          }
        />
      </div>

      <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-1 flex-col overflow-y-auto px-4 pb-10 pt-16 sm:px-6 sm:pt-[4.5rem]">
        <header className="mb-6 space-y-2 text-center sm:mb-8">
          <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-[color:var(--onb-blue)]">
            Owner setup
          </p>
          <h1 className="hyphens-none text-balance text-2xl font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.75rem]">
            {title}
          </h1>
          <p className="hyphens-none mx-auto max-w-md text-pretty text-[14px] leading-relaxed text-[color:var(--t2)] sm:text-[15px]">
            {subtitle}
          </p>
        </header>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={stepEase}
            className={cn(onbCardShell, 'overflow-hidden')}
          >
          {step === 'stores' ? (
            <form onSubmit={goAssign}>
              <div className="space-y-4 px-5 py-5 sm:px-8 sm:py-6">
                <div className="space-y-1">
                  <p className={onbFieldLabel}>{stores.length === 1 ? 'Store name' : 'Store names'}</p>
                  <p className={onbFieldHelp}>
                    Use the name your team already uses: city, brand, or rooftop is fine.
                  </p>
                </div>
                <div className="flex flex-col gap-3">
                  {stores.map((s, i) => (
                    <div key={s.key} className="flex items-center gap-2">
                      <span className="hidden w-6 shrink-0 text-center text-[13px] font-medium text-[color:var(--t3)] sm:block">
                        {i + 1}
                      </span>
                      <Input
                        autoFocus={i === 0}
                        value={s.name}
                        onChange={(e) => updateStore(s.key, { name: e.target.value })}
                        placeholder={i === 0 ? 'Example: Downtown Kia' : `Store ${i + 1} name`}
                        className="h-12 text-[16px]"
                        aria-label={`Store ${i + 1} name`}
                      />
                      {stores.length > 1 ? (
                        <button
                          type="button"
                          className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                          onClick={() => setStores((prev) => prev.filter((row) => row.key !== s.key))}
                          aria-label={`Remove ${s.name.trim() || `store ${i + 1}`}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 text-[14px] font-medium text-[color:var(--onb-blue)] hover:underline"
                  onClick={() =>
                    setStores((prev) => [
                      ...prev,
                      { key: String(Date.now()), name: '', mode: 'self', email: '' },
                    ])
                  }
                >
                  <Plus className="size-4" />
                  Add another store
                </button>
              </div>
              <OnboardingCardFooter>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-[13px] text-[color:var(--t2)]">
                    {named.length === 0
                      ? 'Enter at least one name to continue.'
                      : named.length === 1
                        ? 'One store. A short setup.'
                        : `${named.length} stores ready.`}
                  </p>
                  <Button type="submit" disabled={named.length < 1} className={onbStepPrimaryBtn}>
                    Continue
                  </Button>
                </div>
              </OnboardingCardFooter>
            </form>
          ) : null}

          {step === 'assign' ? (
            <>
              <div className="space-y-5 px-5 py-5 sm:px-8 sm:py-6">
                {named.map((s) => (
                  <div key={s.key} className="space-y-3">
                    {!single ? (
                      <p className="text-[15px] font-semibold text-[color:var(--t1)]">{s.name.trim()}</p>
                    ) : null}
                    <div className="grid gap-2" role="radiogroup" aria-label={`DNA setup for ${s.name.trim()}`}>
                      {(Object.keys(MODE_COPY) as DnaMode[]).map((mode) => {
                        const meta = MODE_COPY[mode];
                        const Icon = meta.icon;
                        const selected = s.mode === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => updateStore(s.key, { mode })}
                            className={cn(
                              'flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                              selected
                                ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                                : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 hover:border-[color:var(--line)] hover:bg-[color:var(--s2)]',
                            )}
                          >
                            <span
                              className={cn(
                                'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
                                selected
                                  ? 'bg-[color:var(--onb-blue)] text-white'
                                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                              )}
                            >
                              <Icon className="size-4" aria-hidden />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[14px] font-semibold text-[color:var(--t1)]">
                                {meta.title}
                              </span>
                              <span className="mt-0.5 block text-[13px] leading-snug text-[color:var(--t2)]">
                                {meta.hint}
                              </span>
                            </span>
                            {selected ? (
                              <Check className="mt-1 size-4 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    {s.mode === 'invite' ? (
                      <div className="space-y-1.5 pl-1">
                        <label className="text-[13px] font-medium text-[color:var(--t1)]" htmlFor={`invite-${s.key}`}>
                          Manager email
                        </label>
                        <Input
                          id={`invite-${s.key}`}
                          type="email"
                          autoComplete="email"
                          value={s.email}
                          onChange={(e) => updateStore(s.key, { email: e.target.value })}
                          placeholder="manager@dealership.com"
                          className="h-11"
                        />
                        {s.email.trim() && !isValidEmail(s.email) ? (
                          <p className="text-[12px] text-red-400">Enter a full email address.</p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              <OnboardingCardFooter>
                <div className="flex flex-col gap-3">
                  <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{nextHint}</p>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 text-[color:var(--t2)]"
                      onClick={() => {
                        setError(null);
                        setStep('stores');
                      }}
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      disabled={busy || inviteInvalid}
                      className={onbStepPrimaryBtn}
                      onClick={goForwardFromAssign}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : 'Continue'}
                    </Button>
                  </div>
                </div>
              </OnboardingCardFooter>
            </>
          ) : null}

          {step === 'shared' ? (
            <>
              <div className="space-y-2 px-5 py-5 sm:px-8 sm:py-6">
                <p className={onbFieldHelp}>
                  Stores you’ll set up now:{' '}
                  <span className="font-medium text-[color:var(--t1)]">
                    {selfStores.map((s) => s.name.trim()).join(', ')}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => setSharedChoice('shared')}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border px-4 py-4 text-left transition-colors',
                    sharedChoice === 'shared'
                      ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 hover:bg-[color:var(--s2)]',
                  )}
                >
                  <Copy className="mt-0.5 size-5 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
                  <span>
                    <span className="block text-[15px] font-semibold text-[color:var(--t1)]">
                      One shared wizard
                    </span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-[color:var(--t2)]">
                      Upload once. We copy that DNA onto each store as its own editable copy.
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSharedChoice('separate')}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-xl border px-4 py-4 text-left transition-colors',
                    sharedChoice === 'separate'
                      ? 'border-[color:var(--onb-blue)] bg-[color:var(--onb-blue-soft)]'
                      : 'border-[color:var(--line2)] bg-[color:var(--s2)]/40 hover:bg-[color:var(--s2)]',
                  )}
                >
                  <Layers className="mt-0.5 size-5 shrink-0 text-[color:var(--onb-blue)]" aria-hidden />
                  <span>
                    <span className="block text-[15px] font-semibold text-[color:var(--t1)]">
                      Separate wizard per store
                    </span>
                    <span className="mt-1 block text-[13px] leading-relaxed text-[color:var(--t2)]">
                      Best if stores sell different brands or have very different playbooks.
                    </span>
                  </span>
                </button>
              </div>
              <OnboardingCardFooter>
                <div className="flex flex-col gap-3">
                  <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{nextHint}</p>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-11 text-[color:var(--t2)]"
                      onClick={() => setStep('assign')}
                    >
                      Back
                    </Button>
                    <Button
                      type="button"
                      disabled={busy}
                      className={onbStepPrimaryBtn}
                      onClick={() => void commit(sharedChoice === 'shared')}
                    >
                      {busy ? <Loader2 className="size-4 animate-spin" /> : 'Start DNA setup'}
                    </Button>
                  </div>
                </div>
              </OnboardingCardFooter>
            </>
          ) : null}
          </motion.div>
        </AnimatePresence>

        {error ? (
          <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-center text-[14px] text-red-400" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
