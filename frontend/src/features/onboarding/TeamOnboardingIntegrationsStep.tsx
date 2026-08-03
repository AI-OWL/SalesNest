'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileUp,
  Globe,
  Loader2,
  PlugZap,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { onbPrimaryCta, onbSecondaryCta } from '@/app/onboarding/onboardingBlockTheme';
import { isValidCompanyWebsiteUrl } from '@/features/onboarding/company-dna-create/dnaCreateUrl';

const CRM_BADGES = ['HubSpot', 'Salesforce', 'Pipedrive', 'Zoho'] as const;

export interface TeamOnboardingIntegrationsStepProps {
  companyWebsite: string;
  crmTouched: boolean;
  crmOAuthBusy: boolean;
  onConnectCrm: () => void;
  docTouched: boolean;
  docFile: File | null;
  docError: string | null;
  onPickFile: (f: File | null) => void;
  onSkipIntegrations: () => void;
  onEditWebsite: () => void;
  onContinueToReview: () => void;
  returnToFinalReview?: boolean;
  finishingTeamSetup?: boolean;
  backLabel?: string;
  onBack: () => void;
}

function IntegrationCard({
  icon,
  title,
  description,
  active,
  highlight,
  footer,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  active?: boolean;
  highlight?: boolean;
  footer: React.ReactNode;
}) {
  return (
    <article
      className={cn(
        'flex min-h-[220px] flex-col rounded-2xl border bg-[color:var(--s1)] p-5 shadow-[var(--onb-card-shadow)] transition-[border-color,box-shadow,background-color] sm:min-h-[240px] sm:p-6',
        active
          ? 'border-[color:color-mix(in_oklab,var(--onb-blue)_42%,var(--line)_58%)] bg-[color:color-mix(in_oklab,var(--s2)_88%,var(--onb-blue-soft)_12%)]'
          : 'border-[color:var(--line)]',
        highlight && 'ring-2 ring-[color:var(--onb-blue)]/45 ring-offset-2 ring-offset-[color:var(--bg)]',
      )}
    >
      <div className="shrink-0">{icon}</div>
      <h2 className="mt-3 text-[15px] font-semibold tracking-[-0.02em] text-black dark:text-[color:var(--t1)]">
        {title}
      </h2>
      <p className="mt-1.5 flex-1 text-[13px] leading-relaxed text-[color:var(--t2)]">{description}</p>
      <div className="mt-4 shrink-0 space-y-2">{footer}</div>
    </article>
  );
}

export function TeamOnboardingIntegrationsStep({
  companyWebsite,
  crmTouched,
  crmOAuthBusy,
  onConnectCrm,
  docTouched,
  docFile,
  docError,
  onPickFile,
  onSkipIntegrations,
  onEditWebsite,
  onContinueToReview,
  returnToFinalReview,
  finishingTeamSetup = false,
  backLabel = 'Back',
  onBack,
}: TeamOnboardingIntegrationsStepProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadCardRef = useRef<HTMLDivElement>(null);
  const [highlightUpload, setHighlightUpload] = useState(false);

  const site = companyWebsite.trim();
  const hasWebsite = isValidCompanyWebsiteUrl(site);

  useEffect(() => {
    if (!highlightUpload) return;
    uploadCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    const t = window.setTimeout(() => setHighlightUpload(false), 2400);
    return () => window.clearTimeout(t);
  }, [highlightUpload]);

  const focusUploadPath = () => {
    setHighlightUpload(true);
    fileInputRef.current?.click();
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col text-left">
      <button
        type="button"
        className="mb-4 inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
        onClick={onBack}
        disabled={finishingTeamSetup}
      >
        <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {backLabel}
      </button>

      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-black dark:text-[color:var(--t1)]">
        AI training data
      </p>
      <h1 className="mt-1.5 text-[1.65rem] font-semibold leading-tight tracking-[-0.03em] text-black dark:text-[color:var(--t1)] sm:text-[1.85rem]">
        Feed our open feedback loop
      </h1>
      <p className="mt-2 max-w-2xl text-[14px] leading-relaxed text-[color:var(--t2)] sm:text-[15px]">
        Connect CRM, upload call recordings, meeting notes, or &quot;perfect call&quot; examples. This real-world signal
        keeps Company DNA and generated courses grounded , skip anything now and add it later from settings.
      </p>

      <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <IntegrationCard
          icon={<PlugZap className="h-6 w-6 text-[color:var(--onb-blue)]" aria-hidden />}
          title="Connect CRM"
          description="Deal history, notes, and win/loss patterns sharpen scenario realism and coaching prompts."
          active={crmTouched}
          footer={
            <>
              <div className="flex flex-wrap gap-1.5">
                {CRM_BADGES.map((l) => (
                  <span
                    key={l}
                    className="rounded-md border border-[color:var(--line)] bg-[color:var(--s3)] px-2 py-0.5 text-[10px] font-medium text-[color:var(--t2)]"
                  >
                    {l}
                  </span>
                ))}
              </div>
              {crmTouched ? (
                <p className="flex items-center gap-1 text-[12px] font-medium text-[color:var(--t2)]">
                  <Check className="h-3.5 w-3.5 text-[color:var(--onb-blue)]" aria-hidden />
                  Connected
                </p>
              ) : null}
              <button
                type="button"
                className={cn(onbPrimaryCta, 'h-11 w-full')}
                onClick={onConnectCrm}
                disabled={crmOAuthBusy || crmTouched || finishingTeamSetup}
              >
                {crmOAuthBusy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" aria-hidden />
                    Connecting…
                  </>
                ) : crmTouched ? (
                  <>
                    Connected
                    <Check className="ml-1.5 h-4 w-4" aria-hidden />
                  </>
                ) : (
                  'Connect CRM'
                )}
              </button>
              {!crmTouched ? (
                <button
                  type="button"
                  className="w-full text-left text-[12px] font-medium text-[color:var(--onb-blue)] underline-offset-2 hover:underline"
                  onClick={focusUploadPath}
                  disabled={finishingTeamSetup || crmOAuthBusy}
                >
                  We don&apos;t use a CRM , upload recordings or a doc instead
                </button>
              ) : null}
            </>
          }
        />

        <div ref={uploadCardRef}>
          <IntegrationCard
            icon={<FileUp className="h-6 w-6 text-[color:var(--t2)]" aria-hidden />}
            title="Upload recordings & playbooks"
            description="Call recordings, meeting transcripts, perfect-call examples, battlecards, or decks , we index them for DNA and course generation."
            active={docTouched}
            highlight={highlightUpload}
            footer={
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  className="sr-only"
                  onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
                />
                {docError ? <p className="text-[12px] text-red-400">{docError}</p> : null}
                {docTouched && docFile ? (
                  <p className="truncate text-[12px] text-[color:var(--t2)]">Uploaded: {docFile.name}</p>
                ) : null}
                <button
                  type="button"
                  className={cn(onbSecondaryCta, 'h-11 w-full')}
                  onClick={() => fileInputRef.current?.click()}
                  disabled={finishingTeamSetup}
                >
                  <Upload className="mr-2 h-4 w-4 shrink-0" aria-hidden />
                  {docTouched ? 'Replace file' : 'Upload file'}
                </button>
              </>
            }
          />
        </div>

        <IntegrationCard
          icon={<Globe className="h-6 w-6 text-[color:var(--t2)]" aria-hidden />}
          title="Website enrichment"
          description={
            hasWebsite
              ? 'We use your company website from setup to prefill product and buyer context , same as a lightweight integration.'
              : 'Add your website on the company step to pull public context into DNA.'
          }
          active={hasWebsite}
          footer={
            <>
              {hasWebsite ? (
                <p className="truncate text-[12px] text-[color:var(--t2)]" title={site}>
                  {site}
                </p>
              ) : (
                <p className="text-[12px] text-[color:var(--t3)]">No website on file yet</p>
              )}
              <button
                type="button"
                className={cn(onbSecondaryCta, 'h-11 w-full')}
                onClick={onEditWebsite}
                disabled={finishingTeamSetup}
              >
                {hasWebsite ? 'Edit website' : 'Add website in company profile'}
              </button>
            </>
          }
        />

        <IntegrationCard
          icon={<ArrowRight className="h-6 w-6 text-[color:var(--t3)]" aria-hidden />}
          title="Skip for now"
          description="Continue to final review , add CRM, recordings, and docs anytime. DNA generation works with what you&apos;ve already shared."
          footer={
            <button
              type="button"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl text-[13px] font-semibold text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
              onClick={onSkipIntegrations}
              disabled={finishingTeamSetup || crmOAuthBusy}
            >
              Skip for now →
            </button>
          }
        />
      </div>

      <div className="mt-8 flex justify-center pb-2">
        <button
          type="button"
          className={cn(onbPrimaryCta, 'h-12 min-w-[min(100%,280px)] px-8')}
          onClick={onContinueToReview}
          disabled={finishingTeamSetup || crmOAuthBusy}
        >
          {returnToFinalReview ? 'Save and return to review' : 'Continue to final review →'}
        </button>
      </div>
    </div>
  );
}
