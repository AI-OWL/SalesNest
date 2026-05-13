'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowUpRight, ChevronLeft, Link2, Plug2, Sparkles } from 'lucide-react';

import { StatCard } from '@/components/ui/stat-card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { DocumentsDnaUploadCard } from '@/components/company-dna/DocumentsDnaUploadCard';
import type { SectionScoreRow } from '@/components/company-dna/dnaReadinessScores';
import { overallReadiness, scoreToStrength, type StrengthLabel } from '@/components/company-dna/dnaReadinessScores';

type CompanyDnaDashboardOverviewProps = {
  /** Admin context line (e.g. Hatch admin vs setup wizard) */
  contextEyebrow: string;
  /** Short reassurance under CRM / admin mode */
  contextSubtitle: string;
  companyName: string;
  companyDescription: string;
  workspaceHref: string;
  crmHref: string;
  sectionRows: SectionScoreRow[];
  activeCardIndex: number;
  onJumpToSection: (index: number) => void;
  websiteUrlPresent: boolean;
  hasUploadedDocument: boolean;
  suggestionsReadyFraction: string;
  lastUpdatedHint: string;
  disabledUploads?: boolean;
  onDocumentExtracted?: () => void;
  enrichComplete?: boolean;
  enrichmentDelta?: number;
};

function strengthCopy(s: StrengthLabel): string {
  if (s === 'strong') return 'Strong';
  if (s === 'building') return 'Building';
  return 'Missing';
}

function StrengthBadge({ strength }: { strength: StrengthLabel }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide',
        strength === 'strong' &&
          'bg-primary/15 text-primary ring-1 ring-inset ring-primary/25',
        strength === 'building' && 'bg-muted text-muted-foreground',
        strength === 'missing' && 'bg-muted/40 text-muted-foreground',
      )}
    >
      {strengthCopy(strength)}
    </span>
  );
}

function ReadinessMiniTile({
  label,
  score,
  active,
  onSelect,
}: {
  label: string;
  score: number;
  active: boolean;
  onSelect: () => void;
}) {
  const strength = scoreToStrength(score);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex w-full flex-col rounded-xl border p-3 text-left shadow-sm transition-all sm:p-4',
        active
          ? 'border-primary/50 bg-primary/[0.06] ring-1 ring-primary/20'
          : 'border-border/80 bg-card/80 hover:bg-muted/25',
      )}
    >
      <span
        className={cn(
          'text-[9px] font-bold uppercase tracking-[0.14em]',
          active ? 'text-primary' : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          'mt-1.5 tabular-nums text-2xl font-bold tracking-tight sm:text-3xl',
          active ? 'text-primary' : 'text-foreground',
        )}
      >
        {score}%
      </span>
      <span className="mt-2">
        <StrengthBadge strength={strength} />
      </span>
      <Progress
        value={score}
        animated={false}
        className={cn('mt-3 h-[3px]', active ? 'opacity-100' : 'opacity-70')}
      />
    </button>
  );
}

export function CompanyDnaDashboardOverview({
  contextEyebrow,
  contextSubtitle,
  companyName,
  companyDescription,
  workspaceHref,
  crmHref,
  sectionRows,
  activeCardIndex,
  onJumpToSection,
  websiteUrlPresent,
  hasUploadedDocument,
  suggestionsReadyFraction,
  lastUpdatedHint,
  disabledUploads,
  onDocumentExtracted,
  enrichComplete,
  enrichmentDelta,
}: CompanyDnaDashboardOverviewProps) {
  const product = sectionRows.find((r) => r.key === 'product');
  const icp = sectionRows.find((r) => r.key === 'icp');
  const method = sectionRows.find((r) => r.key === 'method');
  const objections = sectionRows.find((r) => r.key === 'objections');

  const readiness = overallReadiness(sectionRows);
  const readinessStrength = scoreToStrength(readiness);
  const trend = typeof enrichmentDelta === 'number' ? enrichmentDelta : 8;

  const tiles: { label: string; score: number; cardIdx: number }[] = [
    { label: 'Overall', score: readiness, cardIdx: 0 },
    { label: 'Product', score: product?.score ?? 0, cardIdx: 1 },
    { label: 'Objections', score: objections?.score ?? 0, cardIdx: 4 },
    { label: 'Buyer', score: icp?.score ?? 0, cardIdx: 2 },
    { label: 'Motion', score: method?.score ?? 0, cardIdx: 3 },
  ];

  return (
    <div className="w-full space-y-8 pb-10 pt-4">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-4">
          <Button variant="ghost" size="sm" className="-ml-2 h-9 gap-1 px-2 text-muted-foreground" asChild>
            <Link href={workspaceHref}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Workspace
            </Link>
          </Button>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
            {contextEyebrow}
          </p>
          <p className="max-w-xl text-sm text-muted-foreground">{contextSubtitle}</p>
        </div>
      </div>

      <header className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
              Company DNA
            </p>
            <StrengthBadge strength={readinessStrength} />
            {enrichComplete ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                <Sparkles className="h-3 w-3" aria-hidden />
                Enriched
              </span>
            ) : null}
          </div>
          <h1 className="text-balance text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {companyName.trim() ? companyName : 'Your workspace'}
          </h1>
          <p className="max-w-2xl text-pretty text-sm leading-relaxed text-muted-foreground line-clamp-4 sm:text-base">
            {companyDescription.trim()
              ? companyDescription
              : 'Teach the platform your product story, buyer, and objections so practice and coaching stay on‑message.'}
          </p>

          <div className="max-w-xl space-y-2 pt-2">
            <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
              <span>Readiness</span>
              <span className="tabular-nums text-foreground">{readiness}%</span>
            </div>
            <Progress value={readiness} animated className="h-2" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{suggestionsReadyFraction}</span>
              <span className="tabular-nums">{lastUpdatedHint}</span>
            </div>
          </div>
        </div>

        <div className="flex w-full shrink-0 flex-col gap-2 sm:flex-row lg:w-auto lg:flex-col">
          <Button
            type="button"
            size="lg"
            className="h-11 rounded-xl px-6 shadow-sm"
            onClick={() =>
              typeof document !== 'undefined' &&
              document.getElementById('dna-knowledge-sources')?.scrollIntoView({ behavior: 'smooth' })
            }
          >
            Add source
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-11 rounded-xl border-border/90 bg-transparent"
            onClick={() =>
              typeof document !== 'undefined' &&
              document.getElementById('dna-confirm-row')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
            }
          >
            Review & confirm
          </Button>
        </div>
      </header>

      <section aria-label="Section readiness">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          {tiles.map((t) => (
            <ReadinessMiniTile
              key={t.label}
              label={t.label}
              score={t.score}
              active={activeCardIndex === t.cardIdx}
              onSelect={() => onJumpToSection(t.cardIdx)}
            />
          ))}
        </div>
      </section>

      <section aria-label="DNA momentum snapshot" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Profile depth"
          value={readiness}
          change={trend}
          changeDescription="after enrichment signals"
          icon={<ArrowUpRight className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden />}
        />
        <StatCard
          title="Product clarity"
          value={Math.min(100, product?.score ?? 0)}
          change={(product?.score ?? 0) >= 60 ? 12 : -4}
          changeDescription="vs. empty playbook"
          icon={
            (product?.score ?? 0) >= 60 ? (
              <ArrowUpRight className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden />
            ) : (
              <ArrowDownRight className="h-4 w-4 text-red-600 dark:text-red-400" aria-hidden />
            )
          }
        />
        <StatCard
          title="Buyer & ICP lift"
          value={Math.min(100, icp?.score ?? 0)}
          change={6}
          changeDescription="this week"
          icon={<ArrowUpRight className="h-4 w-4 text-green-600 dark:text-green-400" aria-hidden />}
        />
      </section>

      <section
        id="dna-knowledge-sources"
        className="rounded-2xl border border-border/80 bg-gradient-to-b from-card/90 to-muted/15 p-5 shadow-sm sm:p-6 md:p-8"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
              Knowledge sources
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              Teach Company DNA from three places
            </h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Anchor on your site, deepen with documents, and optionally pull deal context when you&apos;re ready.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 rounded-xl"
            onClick={() =>
              typeof document !== 'undefined' &&
              document.getElementById('dna-knowledge-sources')?.scrollIntoView({ behavior: 'smooth' })
            }
          >
            Browse sources
          </Button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <article className="flex flex-col rounded-xl border border-border/70 bg-background/60 p-4 shadow-sm backdrop-blur-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-primary">
                <Link2 className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground tabular-nums">
                {websiteUrlPresent ? '1 URL' : '0 URLs'}
              </span>
            </div>
            <h3 className="mt-4 font-semibold text-foreground">Website</h3>
            <p className="mt-1.5 flex-1 text-sm leading-snug text-muted-foreground">
              We ingest your public site during enrichment — keep your URL accurate in the snapshot.
            </p>
            <button
              type="button"
              className="mt-4 text-left text-sm font-semibold text-primary underline-offset-4 hover:underline"
              onClick={() => onJumpToSection(0)}
            >
              Edit snapshot
            </button>
          </article>

          <article className="flex flex-col rounded-xl border border-border/70 bg-background/60 p-0 shadow-sm backdrop-blur-sm md:min-h-[280px]">
            {!hasUploadedDocument ? (
              <div className="flex h-full min-h-[260px] flex-col p-1">
                <DocumentsDnaUploadCard
                  disabled={disabledUploads}
                  onExtracted={onDocumentExtracted}
                  className="border-0 bg-transparent shadow-none max-w-none"
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-primary">
                    <Sparkles className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                    Extracted
                  </span>
                </div>
                <h3 className="mt-4 font-semibold text-foreground">Documents</h3>
                <p className="mt-1.5 flex-1 text-sm text-muted-foreground">
                  A playbook or one-pager is already feeding your DNA. Replace or add anytime from Optional add‑ons below.
                </p>
                <button
                  type="button"
                  className="mt-4 text-left text-sm font-semibold text-primary underline-offset-4 hover:underline"
                  onClick={() =>
                    typeof document !== 'undefined' &&
                    document.getElementById('dna-optional-addons')?.scrollIntoView({ behavior: 'smooth' })
                  }
                >
                  Manage uploads
                </button>
              </div>
            )}
          </article>

          <article className="flex flex-col rounded-xl border border-border/70 bg-background/60 p-4 shadow-sm backdrop-blur-sm sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/12 text-primary">
                <Plug2 className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground tabular-nums">
                Pipeline
              </span>
            </div>
            <h3 className="mt-4 font-semibold text-foreground">CRM</h3>
            <p className="mt-1.5 flex-1 text-sm leading-snug text-muted-foreground">
              Connect Salesforce or HubSpot to mine objections from real deals — optional whenever you&apos;re ready.
            </p>
            <Button variant="link" className="mt-4 h-auto justify-start px-0 text-sm font-semibold text-primary" asChild>
              <Link href={crmHref}>Open CRM enrichment</Link>
            </Button>
          </article>
        </div>
      </section>
    </div>
  );
}
