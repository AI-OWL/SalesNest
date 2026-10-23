'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Dna } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { ProfileStrengthGuidedModal } from '@/components/company-dna/ProfileStrengthGuidedModal';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { CompanyDnaWalletCard } from '@/components/workspace/CompanyDnaWalletCard';
import { CompanyDnaDetailSheet } from '@/components/workspace/CompanyDnaDetailSheet';
import {
  resolveCompanyDnaWorkspaceDisplayStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { useAuthStore } from '@/store/authStore';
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
      <Card className="h-full min-h-0 w-full flex-1 gap-0 border-border py-0 shadow-[0_1px_2px_rgba(15,23,42,0.06)] ring-1 ring-border">
        <CardHeader className="gap-3 space-y-0 p-6 pb-4">
          <CardTitle className="flex items-center gap-2 text-base font-semibold tracking-tight">
            <span className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Dna className="size-4" aria-hidden />
            </span>
            Company Information
          </CardTitle>
          <CardDescription className="text-sm leading-relaxed">
            {isLoading
              ? 'Loading your company profile…'
              : 'Add your company details so training sounds like your business.'}
          </CardDescription>
          <div className="mt-1 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Company Information</span>
              <span className="tabular-nums text-muted-foreground">
                <span className="font-medium text-foreground">0</span> of 5
              </span>
            </div>
            <Progress value={0} className="h-1.5" aria-label="0 of 5 areas complete" />
          </div>
        </CardHeader>
        <CardContent className="px-6 pb-0">
          <Separator />
          <p className="py-5 text-xs leading-relaxed text-muted-foreground">
            Cover product, buyers, objections, competitors, and pricing — then training and coaching
            use your real context.
          </p>
          <Separator />
        </CardContent>
        <CardFooter className="border-t-0 bg-transparent p-6 pt-4">
          {isLoading ? (
            <Button className="w-full gap-2" disabled>
              Loading…
            </Button>
          ) : (
            <Button asChild className="w-full gap-2">
              <Link href="/companydna">
                Generate Company Information
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          )}
        </CardFooter>
      </Card>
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
