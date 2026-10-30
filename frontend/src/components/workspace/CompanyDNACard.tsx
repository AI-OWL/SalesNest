'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Building2 } from 'lucide-react';

import { ProfileStrengthGuidedModal } from '@/components/company-dna/ProfileStrengthGuidedModal';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { COMPANY_DNA_CARD_CHROME, COMPANY_DNA_CARD_LINK, CompanyDnaWalletCard } from '@/components/workspace/CompanyDnaWalletCard';
import { CompanyDnaDetailSheet } from '@/components/workspace/CompanyDnaDetailSheet';
import {
  resolveCompanyDnaWorkspaceDisplayStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';
import type { CompanyDnaWire, ProfileStrengthDimension } from '@/types/companyDna';

export function CompanyDNACard() {
  const qc = useQueryClient();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [focusPillar, setFocusPillar] = useState<WorkspaceDnaPillarKey | null>(null);
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [guidedFocus, setGuidedFocus] = useState<ProfileStrengthDimension | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: companyDnaQueryKeys.workspace,
    queryFn: loadCompanyDnaWire,
    staleTime: companyDnaStaleMs,
  });

  const profile = useAuthStore((s) => s.profile);
  const displayCompanyName = useMemo(
    () =>
      resolveOrgDisplayName({
        organizationName: data?.company_name,
        companyDnaName: data?.company_name,
        profile,
        preferDnaName: true,
        fallback: 'Your workspace',
      }),
    [data?.company_name, profile],
  );

  const openDetails = useCallback((pillar?: WorkspaceDnaPillarKey) => {
    setFocusPillar(pillar ?? null);
    setDetailsOpen(true);
  }, []);

  const openGuidedForArea = useCallback((pillar: WorkspaceDnaPillarKey) => {
    setDetailsOpen(false);
    setGuidedFocus(pillar);
    // Let the sheet close before mounting the guided modal above it.
    window.setTimeout(() => setGuidedOpen(true), 180);
  }, []);

  const handleGuidedUpdated = useCallback(
    (next: CompanyDnaWire) => {
      qc.setQueryData(companyDnaQueryKeys.workspace, next);
    },
    [qc],
  );

  const overallFromHealth = Math.min(100, Math.max(0, Math.round(Number(data?.health_scores?.overall) || 0)));
  const dnaGenerated = Boolean(data?.dna_built_at) || overallFromHealth > 0;

  if (isLoading || isError || !data || !dnaGenerated) {
    return (
      <section
        aria-label="Company Information"
        className={cn('flex h-full min-h-0 w-full flex-1 flex-col p-6', COMPANY_DNA_CARD_CHROME)}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_20%,transparent)]">
            <Building2 className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Company Information
            </p>
            <h3 className="text-base font-semibold tracking-tight text-[color:var(--t1)]">
              Your company profile
            </h3>
          </div>
        </div>
        <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t2)]">
          {isLoading
            ? 'Loading your company profile…'
            : 'Add your product, buyers, objections, competitors, and pricing so training sounds like your business.'}
        </p>
        <div className="mt-auto pt-5">
          {isLoading ? (
            <button type="button" className={COMPANY_DNA_CARD_LINK} disabled>
              Loading…
            </button>
          ) : (
            <Link href="/companydna" className={COMPANY_DNA_CARD_LINK}>
              Generate Company Information
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>
      </section>
    );
  }

  const readiness = resolveCompanyDnaWorkspaceDisplayStatus(data);

  return (
    <>
      <CompanyDnaWalletCard
        className="h-full min-h-0 w-full flex-1"
        companyName={displayCompanyName}
        healthScores={{ ...data.health_scores, overall: readiness.overallPct }}
        readiness={readiness}
        onOpenDetails={openDetails}
      />
      <CompanyDnaDetailSheet
        open={detailsOpen}
        onOpenChange={(open) => {
          setDetailsOpen(open);
          if (!open) setFocusPillar(null);
        }}
        dna={data}
        companyName={displayCompanyName}
        readiness={readiness}
        focusPillar={focusPillar}
        onImproveArea={openGuidedForArea}
      />
      {guidedOpen ? (
        <ProfileStrengthGuidedModal
          open={guidedOpen}
          dna={data}
          focusDimension={guidedFocus}
          onClose={() => {
            setGuidedOpen(false);
            setGuidedFocus(null);
            void qc.invalidateQueries({ queryKey: companyDnaQueryKeys.workspace });
          }}
          onUpdated={(next) => handleGuidedUpdated(next)}
        />
      ) : null}
    </>
  );
}
