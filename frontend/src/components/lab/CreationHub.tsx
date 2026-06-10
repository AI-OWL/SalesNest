'use client';

import Link from 'next/link';
import { Dna, Lightbulb, UploadSimple } from '@phosphor-icons/react';
import { cn } from '@/lib/utils';
import type { LabModalEntry } from '@/components/lab/LabHeader';

type CreationHubProps = {
  dnaAvailable: boolean;
  onChoosePath: (entry: LabModalEntry) => void;
};

export function CreationHub({ dnaAvailable, onChoosePath }: CreationHubProps) {
  return (
    <section className="space-y-4">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Create new</p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-[17px] font-bold text-foreground">
          How would you like to build?
        </h2>
        <p className="mt-1 max-w-3xl text-[13px] text-muted-foreground">
          Choose a method — Hatch does the heavy lifting in all three paths.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <button
          type="button"
          disabled={!dnaAvailable}
          onClick={() => dnaAvailable && onChoosePath('dna')}
          className={cn(
            'group relative flex min-h-[44px] flex-col rounded-xl border p-5 text-left transition-all duration-200 md:min-h-0',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            dnaAvailable
              ? 'border-primary/25 bg-primary/[0.04] shadow-[var(--shd-xs)] hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-[var(--shd-sm)]'
              : 'cursor-not-allowed border-border bg-muted/20 opacity-60',
          )}
        >
          <span className="absolute right-3 top-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
            Recommended
          </span>
          <span className="mb-3 inline-flex w-fit rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
            Zero setup
          </span>
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Dna className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">From Company DNA</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            SalesNest already knows your product, buyers, and objections. Generate a complete module from your saved
            company profile — no interview needed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-muted-foreground">~60 seconds</span>
            <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-foreground/80">Hatch-assisted</span>
          </div>
          <span className="mt-4 text-sm font-semibold text-primary">{dnaAvailable ? 'Generate now →' : 'Set up Company DNA first →'}</span>
          {!dnaAvailable ? (
            <Link
              href="/hatch/admin/company-dna"
              className="mt-2 text-[12px] font-semibold text-primary underline-offset-4 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              Open Company DNA
            </Link>
          ) : null}
        </button>

        <button
          type="button"
          onClick={() => onChoosePath('wizard')}
          className="group flex min-h-[44px] flex-col rounded-xl border border-border bg-card p-5 text-left shadow-[var(--shd-xs)] transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/25 hover:shadow-[var(--shd-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:min-h-0"
        >
          <span className="mb-3 inline-flex w-fit rounded-full border border-violet-500/20 bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-200">
            Guided
          </span>
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-violet-500/10 text-violet-700 dark:text-violet-200">
            <Lightbulb className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">Hatch</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Answer 3 focused questions about your target objection, rep level, and product area. Hatch builds a
            complete, structured module from your answers.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full border border-violet-500/15 bg-violet-500/10 px-2 py-0.5 text-violet-800 dark:text-violet-200">
              3 questions
            </span>
            <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-muted-foreground">~3 minutes</span>
          </div>
          <span className="mt-4 text-sm font-semibold text-violet-700 dark:text-violet-200">Start wizard →</span>
        </button>

        <button
          type="button"
          onClick={() => onChoosePath('upload')}
          className="group flex min-h-[44px] flex-col rounded-xl border border-border bg-card p-5 text-left shadow-[var(--shd-xs)] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/30 hover:shadow-[var(--shd-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:min-h-0 md:max-xl:col-span-2 xl:col-span-1"
        >
          <span className="mb-3 inline-flex w-fit rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-900 dark:text-amber-100">
            Full control
          </span>
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-800 dark:text-amber-100">
            <UploadSimple className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">Upload or build manually</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Upload a PDF playbook, paste a script, or build module sections by hand. Best for converting existing sales
            materials into structured training content.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 text-amber-950 dark:text-amber-50">
              PDF / Doc / Text
            </span>
            <span className="rounded-full border border-border bg-muted/60 px-2 py-0.5 text-muted-foreground">Manual</span>
          </div>
          <span className="mt-4 text-sm font-semibold text-amber-900 dark:text-amber-100">Upload content →</span>
        </button>
      </div>
    </section>
  );
}
