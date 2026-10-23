'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  countDnaSourceKinds,
  companyDnaPillarHref,
  DNA_BUILDING_OVERALL_PCT,
  DNA_MIN_SOURCE_COUNT,
  DNA_PILLAR_WEIGHT_PCT,
  DNA_READY_OVERALL_PCT,
  type CompanyDnaReadinessStatus,
  type WorkspaceDnaPillarKey,
} from '@/lib/companyDna/dnaGuidance';
import { buildProfileStrengthGaps } from '@/lib/profileStrength/buildProfileStrengthGaps';
import { cn } from '@/lib/utils';
import type { CompanyDnaWire } from '@/types/companyDna';

type AreaReport = {
  key: WorkspaceDnaPillarKey;
  label: string;
  measures: string;
  score: number;
  weight: number;
  points: number;
  have: string[];
  missing: string[];
};

const AREA_ORDER: WorkspaceDnaPillarKey[] = ['product', 'icp', 'objections', 'competitors', 'pricing'];

function nonEmpty(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function buildAreaReports(dna: CompanyDnaWire): AreaReport[] {
  const hs = dna.health_scores;
  const sources = countDnaSourceKinds(dna.source_files ?? []);
  const valueProps = (dna.value_propositions ?? []).filter(nonEmpty);
  const objections = dna.objections ?? [];
  const competitors = dna.competitors ?? [];
  const icp = dna.icp ?? ({} as CompanyDnaWire['icp']);
  const pains = (icp.pain_points ?? []).filter(nonEmpty);
  const goals = (icp.goals ?? []).filter(nonEmpty);

  const reports: Record<WorkspaceDnaPillarKey, Omit<AreaReport, 'key' | 'score' | 'weight' | 'points'>> = {
    product: {
      label: 'Product',
      measures: 'What you sell, who you are, and the sources we learned it from.',
      have: [
        nonEmpty(dna.product_description) ? 'Product description' : '',
        valueProps.length ? plural(valueProps.length, 'value proposition') : '',
        sources.total ? plural(sources.total, 'source') : '',
      ].filter(Boolean),
      missing: [
        nonEmpty(dna.product_description) ? '' : 'Describe your product',
        valueProps.length ? '' : 'Add your key value propositions',
        sources.urls ? '' : 'Add your website as a source',
      ].filter(Boolean),
    },
    icp: {
      label: 'Buyers',
      measures: 'Who you sell to, their role, their pains, and their goals.',
      have: [
        nonEmpty(icp.description) ? 'Buyer description' : '',
        nonEmpty(icp.buyer_role) ? `Buyer role: ${icp.buyer_role}` : '',
        pains.length ? plural(pains.length, 'pain point') : '',
        goals.length ? plural(goals.length, 'goal') : '',
      ].filter(Boolean),
      missing: [
        nonEmpty(icp.description) ? '' : 'Describe your ideal buyer',
        nonEmpty(icp.buyer_role) ? '' : 'Add the buyer’s role',
        pains.length >= 2 ? '' : 'List at least 2 pain points',
        goals.length || nonEmpty(icp.company_size) ? '' : 'Add buyer goals or company size',
      ].filter(Boolean),
    },
    objections: {
      label: 'Objections',
      measures: 'Pushback reps hear and how to answer it. Each one adds about 22 points.',
      have: objections.length ? [plural(objections.length, 'objection')] : [],
      missing:
        objections.length >= 5
          ? []
          : [`Add ${plural(5 - objections.length, 'more objection')} to reach 100`],
    },
    competitors: {
      label: 'Competitors',
      measures: 'Who you compete with and how you win against them.',
      have: competitors.length
        ? [
            plural(competitors.length, 'competitor'),
            `${competitors.filter((c) => nonEmpty(c.our_differentiator)).length} with a clear differentiator`,
          ]
        : [],
      missing: competitors.length
        ? competitors
            .filter((c) => !nonEmpty(c.our_differentiator))
            .slice(0, 3)
            .map((c) => `Explain how you beat ${c.name || 'this competitor'}`)
        : ['Add your main competitors'],
    },
    pricing: {
      label: 'Pricing',
      measures: 'Packages, price ranges, and terms. Full marks once it’s written down.',
      have: nonEmpty(dna.pricing_context) ? ['Pricing context added'] : [],
      missing: nonEmpty(dna.pricing_context) ? [] : ['Describe your packages and pricing'],
    },
  };

  return AREA_ORDER.map((key) => {
    const score = Math.min(100, Math.max(0, Math.round(Number(hs?.[key]) || 0)));
    const weight = DNA_PILLAR_WEIGHT_PCT[key];
    return {
      key,
      ...reports[key],
      score,
      weight,
      points: Math.round((score * weight) / 10) / 10,
    };
  });
}

function scoreMeaning(readiness: CompanyDnaReadinessStatus): string {
  const pct = readiness.overallPct;
  if (readiness.isProfileReady) {
    return 'Your profile has enough detail for SalesNest to write training, practice calls, and coaching that sound like your company.';
  }
  if (readiness.phase === 'needs_sources') {
    return `Your score counts, but you also need a website and at least ${DNA_MIN_SOURCE_COUNT} sources before the profile is marked Ready.`;
  }
  if (pct >= DNA_BUILDING_OVERALL_PCT) {
    return `Good start. Training will work, but it will sound more generic until you reach ${DNA_READY_OVERALL_PCT}.`;
  }
  return 'SalesNest is missing key context, so generated training will be generic. Fill the empty areas first.';
}

export type CompanyDnaDetailSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dna: CompanyDnaWire;
  companyName: string;
  readiness: CompanyDnaReadinessStatus;
  /** When set, scroll to and highlight that area’s breakdown. */
  focusPillar?: WorkspaceDnaPillarKey | null;
  /** Opens guided Q&A so the user can add missing information for an area. */
  onImproveArea?: (pillar: WorkspaceDnaPillarKey) => void;
};

export function CompanyDnaDetailSheet({
  open,
  onOpenChange,
  dna,
  companyName,
  readiness,
  focusPillar = null,
  onImproveArea,
}: CompanyDnaDetailSheetProps) {
  const overall = readiness.overallPct;
  const areas = buildAreaReports(dna);
  const gaps = buildProfileStrengthGaps(dna);
  const toGoal = Math.max(0, DNA_READY_OVERALL_PCT - overall);
  const focusRef = useRef<HTMLLIElement | null>(null);
  const focused = focusPillar ? areas.find((a) => a.key === focusPillar) : null;
  const focusedGap = focusPillar ? gaps.gaps.find((g) => g.dimension === focusPillar) : null;
  const potentialGain =
    focusedGap?.potential_gain ??
    (focused ? Math.round(((100 - focused.score) * focused.weight) / 100) : 0);
  const missingItems =
    focusedGap?.missing?.length ? focusedGap.missing : focused?.missing ?? [];

  useEffect(() => {
    if (!open || !focusPillar) return;
    const id = window.setTimeout(() => {
      focusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(id);
  }, [open, focusPillar]);

  const improveArea = (key: WorkspaceDnaPillarKey) => {
    if (onImproveArea) {
      onImproveArea(key);
      return;
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        <div className="flex min-h-full flex-col">
          <div className="border-b border-[color:var(--line2)] px-6 pb-6 pt-6 pr-14">
            <DialogHeader className="space-y-1 text-left">
              <p className="text-sn-xs font-medium uppercase tracking-[0.08em] text-[color:var(--t3)]">
                {focused ? `${focused.label} breakdown` : 'Company Information report'}
              </p>
              <DialogTitle className="text-sn-xl font-semibold tracking-[-0.02em] text-[color:var(--t1)]">
                {focused ? focused.label : companyName}
              </DialogTitle>
              <DialogDescription className="sr-only">
                {focused
                  ? `What to add for ${focused.label} and how it updates your overall score.`
                  : 'What your profile score means and how each area adds up to it.'}
              </DialogDescription>
            </DialogHeader>

            <div className="mt-6 flex items-end justify-between gap-4">
              <p className="flex items-baseline gap-1.5">
                <span className="text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                  {focused ? focused.score : overall}
                </span>
                <span className="text-sn-base text-[color:var(--t3)]">
                  {focused ? '/ 100 in this area' : '/ 100'}
                </span>
              </p>
              <DnaStatusBadge readiness={readiness} />
            </div>
            <ScoreBar value={focused ? focused.score : overall} className="mt-4" />
            {focused ? (
              <p className="mt-3 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                Worth <span className="font-medium text-[color:var(--t1)]">{focused.weight}%</span> of
                overall · currently adds{' '}
                <span className="font-medium tabular-nums text-[color:var(--t1)]">{focused.points}</span>
                {potentialGain > 0 ? (
                  <>
                    {' '}
                    · finishing this area can add about{' '}
                    <span className="font-medium tabular-nums text-[color:var(--t1)]">
                      +{potentialGain}
                    </span>{' '}
                    to your {overall}% profile
                  </>
                ) : null}
                .
              </p>
            ) : null}
          </div>

          <div className="flex flex-1 flex-col gap-8 px-6 py-6">
            {focused ? (
              <section aria-labelledby="dna-focus-missing" className="space-y-3">
                <div>
                  <h3 id="dna-focus-missing" className="text-sn-base font-semibold text-[color:var(--t1)]">
                    What to add
                  </h3>
                  <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                    {focused.measures} After you save, Company Information re-rates this area and
                    updates the overall percentage using the weights below.
                  </p>
                </div>
                {focused.have.length ? <ItemList title="Already in your profile" items={focused.have} /> : null}
                {missingItems.length ? (
                  <ItemList title="Still needed" items={missingItems} />
                ) : (
                  <p className="text-sn-sm text-[color:var(--t2)]">
                    This area looks complete. Open the full report if you want to refine other sections.
                  </p>
                )}
              </section>
            ) : (
              <section aria-labelledby="dna-score-meaning" className="space-y-3">
                <h3 id="dna-score-meaning" className="text-sn-base font-semibold text-[color:var(--t1)]">
                  What does {overall} mean?
                </h3>
                <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  This is how complete your company profile is, out of 100. SalesNest uses this profile to write
                  your training, practice calls, and coaching.
                </p>
                <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{scoreMeaning(readiness)}</p>
                {!readiness.isProfileReady && toGoal > 0 ? (
                  <p className="text-sn-sm font-medium text-[color:var(--t1)]">
                    {toGoal} points to go to reach {DNA_READY_OVERALL_PCT}.
                  </p>
                ) : null}
                <ScoreScale overall={overall} />
              </section>
            )}

            <section aria-labelledby="dna-score-math" className="space-y-3">
              <div>
                <h3 id="dna-score-math" className="text-sn-base font-semibold text-[color:var(--t1)]">
                  How the score adds up
                </h3>
                <p className="mt-1 text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  Each area is scored out of 100, then weighted. Product, buyers, and objections matter most.
                </p>
              </div>
              <div className="overflow-hidden rounded-xl border border-[color:var(--line)]">
                <table className="w-full text-sn-sm">
                  <thead className="bg-[color:var(--s2)] text-left text-sn-xs text-[color:var(--t3)]">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Area</th>
                      <th className="px-4 py-2.5 text-right font-medium">Score</th>
                      <th className="px-4 py-2.5 text-right font-medium">Weight</th>
                      <th className="px-4 py-2.5 text-right font-medium">Adds</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--line)] tabular-nums">
                    {areas.map((a) => (
                      <tr
                        key={a.key}
                        className={cn(
                          focusPillar === a.key &&
                            'bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s1))]',
                        )}
                      >
                        <td className="px-4 py-2.5 text-[color:var(--t1)]">{a.label}</td>
                        <td className="px-4 py-2.5 text-right text-[color:var(--t2)]">{a.score}</td>
                        <td className="px-4 py-2.5 text-right text-[color:var(--t3)]">{a.weight}%</td>
                        <td className="px-4 py-2.5 text-right font-medium text-[color:var(--t1)]">{a.points}</td>
                      </tr>
                    ))}
                    <tr className="bg-[color:var(--s2)]">
                      <td className="px-4 py-2.5 font-semibold text-[color:var(--t1)]" colSpan={3}>
                        Overall
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[color:var(--t1)]">{overall}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section aria-labelledby="dna-areas" className="space-y-3">
              <h3 id="dna-areas" className="text-sn-base font-semibold text-[color:var(--t1)]">
                {focused ? 'All areas' : 'Area by area'}
              </h3>
              <ul className="space-y-3">
                {areas.map((a) => {
                  const isFocus = focusPillar === a.key;
                  return (
                    <li
                      key={a.key}
                      ref={isFocus ? focusRef : undefined}
                      id={`dna-area-${a.key}`}
                      className={cn(
                        'scroll-mt-4 rounded-xl border bg-[color:var(--s2)] px-5 py-5',
                        isFocus
                          ? 'border-[color:var(--blue)]/50 ring-1 ring-[color:var(--blue)]/25'
                          : 'border-[color:var(--line)]',
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="text-sn-md font-semibold text-[color:var(--t1)]">{a.label}</p>
                        <p className="text-sn-sm tabular-nums text-[color:var(--t3)]">
                          <span className="text-sn-lg font-semibold text-[color:var(--t1)]">{a.score}</span> / 100
                        </p>
                      </div>
                      <ScoreBar value={a.score} thin className="mt-3" />
                      <p className="mt-3 text-sn-base leading-relaxed text-[color:var(--t2)]">{a.measures}</p>

                      {a.have.length ? <ItemList title="In your profile" items={a.have} /> : null}
                      {a.missing.length ? <ItemList title="Still missing" items={a.missing} muted /> : null}

                      {a.score < 100 ? (
                        onImproveArea ? (
                          <button
                            type="button"
                            onClick={() => improveArea(a.key)}
                            className="mt-3 inline-flex items-center gap-1 text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
                          >
                            Add {a.label.toLowerCase()} details
                            <ArrowRight className="size-3.5" aria-hidden />
                          </button>
                        ) : (
                          <Link
                            href={companyDnaPillarHref(a.key)}
                            onClick={() => onOpenChange(false)}
                            className="mt-3 inline-flex items-center gap-1 text-sn-sm font-medium text-[color:var(--blue)] hover:underline"
                          >
                            Improve {a.label.toLowerCase()}
                            <ArrowRight className="size-3.5" aria-hidden />
                          </Link>
                        )
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          <div className="sticky bottom-0 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4">
            {focused && focused.score < 100 && onImproveArea ? (
              <button
                type="button"
                onClick={() => improveArea(focused.key)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/45"
              >
                Add {focused.label.toLowerCase()} information
                <ArrowRight className="size-4" aria-hidden />
              </button>
            ) : (
              <Link
                href="/companydna"
                onClick={() => onOpenChange(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/45"
              >
                Open full company profile
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ItemList({ title, items, muted }: { title: string; items: string[]; muted?: boolean }) {
  return (
    <div className="mt-4">
      <p className="text-sn-xs font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">{title}</p>
      <ul className="mt-2 space-y-1.5">
        {items.map((item) => (
          <li
            key={item}
            className={cn(
              'text-sn-base leading-snug',
              muted ? 'text-[color:var(--t3)]' : 'text-[color:var(--t1)]',
            )}
          >
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DnaStatusBadge({ readiness }: { readiness: CompanyDnaReadinessStatus }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1 text-sn-xs font-medium text-[color:var(--t2)]',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          readiness.badgeTone === 'ready'
            ? 'bg-[color:var(--g)]'
            : readiness.badgeTone === 'building'
              ? 'bg-[color:var(--blue)]'
              : 'bg-[color:var(--a)]',
        )}
        aria-hidden
      />
      {readiness.badgeLabel}
    </span>
  );
}

export function ScoreBar({ value, thin = false, className }: { value: number; thin?: boolean; className?: string }) {
  return (
    <div
      className={cn('overflow-hidden rounded-full bg-[color:var(--s4)]', thin ? 'h-1.5' : 'h-2', className)}
      role="presentation"
    >
      <div
        className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-300 ease-out"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function ScoreScale({ overall }: { overall: number }) {
  const bands = [
    { label: 'Needs context', range: `0–${DNA_BUILDING_OVERALL_PCT - 1}`, active: overall < DNA_BUILDING_OVERALL_PCT },
    {
      label: 'Building',
      range: `${DNA_BUILDING_OVERALL_PCT}–${DNA_READY_OVERALL_PCT - 1}`,
      active: overall >= DNA_BUILDING_OVERALL_PCT && overall < DNA_READY_OVERALL_PCT,
    },
    { label: 'Ready', range: `${DNA_READY_OVERALL_PCT}+`, active: overall >= DNA_READY_OVERALL_PCT },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 pt-1">
      {bands.map((b) => (
        <div
          key={b.label}
          className={cn(
            'rounded-lg border px-3 py-2.5',
            b.active
              ? 'border-[color:var(--blue)]/40 bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]'
              : 'border-[color:var(--line)] bg-[color:var(--s2)]',
          )}
        >
          <p className={cn('text-sn-xs font-semibold', b.active ? 'text-[color:var(--t1)]' : 'text-[color:var(--t2)]')}>
            {b.label}
          </p>
          <p className="mt-0.5 text-sn-xs tabular-nums text-[color:var(--t3)]">{b.range}</p>
        </div>
      ))}
    </div>
  );
}
