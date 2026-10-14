'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Dna } from 'lucide-react';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { CompanyDnaWalletCard } from '@/components/workspace/CompanyDnaWalletCard';
import { CompanyDnaDetailSheet } from '@/components/workspace/CompanyDnaDetailSheet';
import { resolveCompanyDnaWorkspaceDisplayStatus } from '@/lib/companyDna/dnaGuidance';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { useAuthStore } from '@/store/authStore';

export function CompanyDNACard() {
  const [detailsOpen, setDetailsOpen] = useState(false);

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

  const overallFromHealth = Math.min(100, Math.max(0, Math.round(Number(data?.health_scores?.overall) || 0)));
  const dnaGenerated = Boolean(data?.dna_built_at) || overallFromHealth > 0;

  if (isLoading || isError || !data || !dnaGenerated) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col justify-center rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-6 py-8">
        <span className="flex size-9 items-center justify-center rounded-xl bg-[color:var(--s3)] text-[color:var(--t2)]">
          <Dna className="size-4" aria-hidden />
        </span>
        <p className="mt-4 text-sn-base font-semibold text-[color:var(--t1)]">
          {isLoading ? 'Company Information' : 'Company Information not generated yet'}
        </p>
        <p className="mt-1.5 max-w-[42ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
          Add your company details so training sounds like your business.
        </p>
        <Link
          href="/companydna"
          className="mt-5 inline-flex w-fit items-center rounded-xl bg-[color:var(--blue)] px-4 py-2.5 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90"
        >
          Generate Company Information
        </Link>
      </div>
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
        onOpenDetails={() => setDetailsOpen(true)}
      />
      <CompanyDnaDetailSheet
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        dna={data}
        companyName={displayCompanyName}
        readiness={readiness}
      />
    </>
  );
}
