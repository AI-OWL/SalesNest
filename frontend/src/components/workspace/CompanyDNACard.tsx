'use client';

import { useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Target, UserCircle, Users } from 'lucide-react';
import {
  companyDnaQueryKeys,
  companyDnaStaleMs,
  loadCompanyDnaWire,
} from '@/lib/companyDnaQuery';
import { CompanyDnaWalletCard } from '@/components/workspace/CompanyDnaWalletCard';
import { resolveCompanyDnaReadinessStatus } from '@/lib/companyDna/dnaGuidance';
import { resolveOrgDisplayName } from '@/lib/orgNewHireCourseTitle';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

function pillarFillColor(score: number): string {
  if (score <= 0) return 'transparent';
  if (score >= 80) return 'var(--g)';
  return 'var(--a)';
}

function pillarValueColor(score: number): string {
  if (score <= 0) return 'var(--t3)';
  if (score >= 80) return 'var(--g)';
  return 'var(--a)';
}

type PillarScoreKey = 'product' | 'objections' | 'competitors' | 'icp';

const PILLARS: { key: PillarScoreKey; label: string }[] = [
  { key: 'product', label: 'Product' },
  { key: 'objections', label: 'Objections' },
  { key: 'competitors', label: 'Competitors' },
  { key: 'icp', label: 'Buyers' },
];

const PILLAR_ICONS: Record<PillarScoreKey, JSX.Element> = {
  product: <Target className="h-4 w-4" aria-hidden />,
  objections: <MessageSquare className="h-4 w-4" aria-hidden />,
  competitors: <Users className="h-4 w-4" aria-hidden />,
  icp: <UserCircle className="h-4 w-4" aria-hidden />,
};

export type CompanyDNACardProps = {
  /**
   * `column` — workspace hero column (e.g. beside Pulse intelligence).
   * `default` — wide horizontal strip for other surfaces.
   */
  variant?: 'default' | 'column';
};

export function CompanyDNACard({ variant = 'default' }: CompanyDNACardProps) {
  const router = useRouter();
  const column = variant === 'column';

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

  const goToDna = useCallback(() => {
    router.push('/companydna');
  }, [router]);

  const shellClass = cn(
    'w-full cursor-pointer overflow-hidden rounded-[12px] border border-[color:var(--line)] bg-[color:var(--s2)] text-left transition-[border-color] duration-150',
    'hover:border-[color:var(--line2)]',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--blue)]',
    column && 'flex h-full min-h-0 flex-1 flex-col',
  );

  const renderGenerateState = (title: string, detail: string) => (
      <div
        className={cn(
          shellClass,
          'px-5 py-4 sm:px-5',
          column && 'justify-center py-8',
        )}
      >
        <p className="text-[13px] font-semibold text-[color:var(--t1)]">{title}</p>
        {detail ? (
          <>
            <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--t2)]">
              {detail}
            </p>
            <button
              type="button"
              onClick={goToDna}
              className="mt-3 inline-flex items-center rounded-[8px] bg-[color:var(--blue)] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:opacity-90"
            >
              Generate Company DNA
            </button>
          </>
        ) : null}
      </div>
  );

  if (isLoading) {
    return renderGenerateState(
      'Company DNA',
      'Generate Company DNA first so SalesNest can create accurate modules, simulations, and coaching insights.',
    );
  }
  if (isError || !data) {
    return renderGenerateState(
      'Company DNA not generated yet',
      'Generate Company DNA first so SalesNest can create accurate modules, simulations, and coaching insights.',
    );
  }
  const overallFromHealth = Math.min(
    100,
    Math.max(0, Math.round(Number(data.health_scores?.overall) || 0)),
  );
  const dnaGenerated = Boolean(data.dna_built_at) || overallFromHealth > 0;
  if (!dnaGenerated) {
    return renderGenerateState(
      'Company DNA not generated yet',
      'Generate Company DNA first so SalesNest can create accurate modules, simulations, and coaching insights.',
    );
  }

  const hs = data.health_scores;
  const readiness = resolveCompanyDnaReadinessStatus(data);
  const profilePct = useAuthStore.getState().profile?.onboarding_data as
    | { display_dna_pct?: number; gap_report?: { dna_pct?: number } }
    | undefined;
  const onboardingPct = Math.max(
    0,
    Math.round(Number(profilePct?.display_dna_pct) || 0),
    Math.round(Number(profilePct?.gap_report?.dna_pct) || 0),
  );
  const overall = Math.min(100, Math.max(readiness.overallPct, onboardingPct));
  const zeroCount = PILLARS.filter(({ key }) => ((hs[key] as number) ?? 0) === 0).length;
  const showNotice = zeroCount > 0;

  if (column) {
    return (
      <CompanyDnaWalletCard
        compact
        className="h-full min-h-0 w-full flex-1"
        companyName={displayCompanyName}
        healthScores={{ ...hs, overall }}
        readiness={{ ...readiness, overallPct: overall }}
        onViewProfile={goToDna}
      />
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={goToDna}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          goToDna();
        }
      }}
      className={shellClass}
    >
      <div className="flex flex-col md:flex-row md:items-center">
        <div className="flex w-full shrink-0 flex-col border-b border-[color:var(--line)] px-5 py-[14px] md:w-[148px] md:border-b-0 md:border-r md:pr-5">
          <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--blue)]">Company DNA</p>
          <p className="mb-0.5 text-[13px] font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
            {displayCompanyName}
          </p>
          <p className="line-clamp-2 text-[11px] leading-snug text-[color:var(--t3)]">
            {(data.admin_tagline || '').trim() || 'The company knowledge your training is built from'}
          </p>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-row border-b border-[color:var(--line)] md:border-b-0 md:border-r md:px-5">
          {PILLARS.map(({ key, label }, i) => {
            const v = (hs[key] as number) ?? 0;
            const has = v > 0;
            const isLast = i === PILLARS.length - 1;
            return (
              <div
                key={key}
                className={cn(
                  'flex min-w-0 flex-1 flex-col px-3.5 py-[14px] first:pl-0 last:pr-0',
                  !isLast && 'border-r border-[color:var(--line)]',
                )}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <p className="mb-1.5 text-[10px] text-[color:var(--t3)]">{label}</p>
                <div className="mb-1.5 h-0.5 w-full overflow-hidden rounded-[1px] bg-[color:var(--s4)]">
                  {has ? (
                    <div
                      className="h-full rounded-[1px] transition-all"
                      style={{ width: `${Math.min(100, v)}%`, background: pillarFillColor(v) }}
                    />
                  ) : null}
                </div>
                <p
                  className={cn('text-[11px] tabular-nums', has ? 'font-medium' : 'font-normal text-[color:var(--t3)]')}
                  style={has ? { color: pillarValueColor(v) } : undefined}
                >
                  {has ? `${v}%` : 'Not set'}
                </p>
              </div>
            );
          })}
        </div>

        <div className="flex w-full shrink-0 flex-col px-5 py-[14px] text-left md:w-[90px] md:text-right">
          <p
            className="text-[17px] font-medium tabular-nums tracking-[-0.03em]"
            style={{ color: readiness.isProfileReady ? 'var(--g)' : 'var(--a)' }}
          >
            {overall}%
          </p>
          <p className="mt-0.5 text-[10px] text-[color:var(--t3)]">Overall</p>
          <span
            className={cn(
              'mt-1 inline-block rounded px-[7px] py-0.5 text-[10px] font-medium',
              readiness.isProfileReady
                ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                : 'bg-[color:var(--at)] text-[color:var(--a)]',
            )}
          >
            {readiness.badgeLabel}
          </span>
        </div>
      </div>

      {showNotice ? (
        <div
          className="flex flex-col gap-2 border-t border-[color:var(--line)] bg-[rgba(255,159,10,0.04)] px-5 py-[9px] sm:flex-row sm:items-center sm:justify-between"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="flex min-w-0 items-center gap-[7px]">
            <span className="size-[5px] shrink-0 rounded-full bg-[color:var(--a)]" aria-hidden />
            <p className="text-[11px] leading-snug text-[rgba(255,159,10,0.65)]">
              {zeroCount} {zeroCount === 1 ? 'section' : 'sections'} missing — add them so generated training matches how you sell
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-left text-[11px] font-medium text-[color:var(--a)] sm:text-right"
            onClick={(e) => {
              e.stopPropagation();
              router.push('/companydna');
            }}
          >
            View & improve →
          </button>
        </div>
      ) : null}
    </div>
  );
}
