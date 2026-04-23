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
        <p className="text-[10px] font-bold uppercase tracking-[0.18em]" style={{ color: 'var(--lab-sig)' }}>
          Create new
        </p>
        <h2 className="mt-1 font-[family-name:var(--font-display)] text-[17px] font-bold text-foreground">
          How would you like to build?
        </h2>
        <p className="mt-1 max-w-3xl text-[13px] text-muted-foreground">
          Choose a method — AI does the heavy lifting in all three paths.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {/* Featured — Company DNA */}
        <button
          type="button"
          disabled={!dnaAvailable}
          onClick={() => dnaAvailable && onChoosePath('dna')}
          className={cn(
            'group relative flex min-h-[44px] flex-col rounded-[14px] border p-[22px] text-left transition-all duration-200 md:min-h-0',
            'hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
            dnaAvailable
              ? 'cursor-pointer'
              : 'cursor-not-allowed opacity-60 hover:translate-y-0',
          )}
          style={{
            background: dnaAvailable ? 'var(--lab-sig-06)' : 'var(--bg-1)',
            borderColor: dnaAvailable ? 'var(--lab-sig-border)' : 'var(--lab-bdr-1)',
            boxShadow: dnaAvailable ? '0 0 0 1px var(--lab-sig-border), 0 12px 40px -28px rgba(129,140,248,0.45)' : undefined,
          }}
        >
          <span
            className="absolute right-3 top-3 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ background: 'var(--lab-sig)', color: '#fff' }}
          >
            Recommended
          </span>
          <span
            className="mb-3 inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ background: 'var(--lab-sig-10)', color: 'var(--lab-sig)', border: '1px solid var(--lab-sig-border)' }}
          >
            Zero setup
          </span>
          <div
            className="mb-3 flex h-10 w-10 items-center justify-center rounded-full"
            style={{ background: 'var(--lab-sig-10)', color: 'var(--lab-sig)' }}
          >
            <Dna className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">From Company DNA</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            SalesNest already knows your product, buyers, and objections. Generate a complete module from your saved
            company profile — no interview needed.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full px-2 py-0.5" style={{ background: 'var(--lab-sig-10)', color: 'var(--lab-sig)' }}>
              ~60 seconds
            </span>
            <span className="rounded-full border border-[var(--lab-grn-10)] bg-[var(--lab-grn-10)] px-2 py-0.5 text-[var(--lab-grn)]">
              AI-powered
            </span>
          </div>
          <span className="mt-4 text-sm font-bold" style={{ color: 'var(--lab-sig)' }}>
            {dnaAvailable ? 'Generate now →' : 'Set up Company DNA first →'}
          </span>
          {!dnaAvailable ? (
            <Link
              href="/hatch/admin/company-dna"
              className="mt-2 text-[12px] font-semibold text-[var(--pivot)] underline-offset-4 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              Open Company DNA
            </Link>
          ) : null}
        </button>

        {/* AI wizard */}
        <button
          type="button"
          onClick={() => onChoosePath('wizard')}
          className="group flex min-h-[44px] flex-col rounded-[14px] border border-border bg-card p-[22px] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--info-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-inf)] md:min-h-0"
          style={{ background: 'var(--bg-1)' }}
        >
          <span
            className="mb-3 inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ background: 'var(--lab-inf-10)', color: 'var(--lab-inf)', border: '1px solid var(--info-border)' }}
          >
            Guided
          </span>
          <div
            className="mb-3 flex h-10 w-10 items-center justify-center rounded-full"
            style={{ background: 'var(--lab-inf-10)', color: 'var(--lab-inf)' }}
          >
            <Lightbulb className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">AI wizard</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Answer 3 focused questions about your target objection, rep level, and product area. The AI builds a
            complete, structured module from your answers.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full px-2 py-0.5" style={{ background: 'var(--lab-inf-10)', color: 'var(--lab-inf)' }}>
              3 questions
            </span>
            <span className="rounded-full border border-[var(--lab-grn-10)] bg-[var(--lab-grn-10)] px-2 py-0.5 text-[var(--lab-grn)]">
              ~3 minutes
            </span>
          </div>
          <span className="mt-4 text-sm font-bold text-[var(--lab-inf)]">Start wizard →</span>
        </button>

        {/* Upload / manual */}
        <button
          type="button"
          onClick={() => onChoosePath('upload')}
          className="group flex min-h-[44px] flex-col rounded-[14px] border border-border bg-card p-[22px] text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--pivot-border)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pivot)] md:min-h-0 md:max-xl:col-span-2 xl:col-span-1"
          style={{ background: 'var(--bg-1)' }}
        >
          <span
            className="mb-3 inline-flex w-fit rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ background: 'var(--lab-piv-10)', color: 'var(--lab-piv)', border: '1px solid var(--pivot-border)' }}
          >
            Full control
          </span>
          <div
            className="mb-3 flex h-10 w-10 items-center justify-center rounded-full"
            style={{ background: 'var(--lab-piv-10)', color: 'var(--lab-piv)' }}
          >
            <UploadSimple className="h-6 w-6" weight="duotone" aria-hidden />
          </div>
          <h3 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">Upload or build manually</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
            Upload a PDF playbook, paste a script, or build module sections by hand. Best for converting existing sales
            materials into structured training content.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-semibold">
            <span className="rounded-full px-2 py-0.5" style={{ background: 'var(--lab-piv-10)', color: 'var(--lab-piv)' }}>
              PDF / Doc / Text
            </span>
            <span className="rounded-full border border-border bg-muted/50 px-2 py-0.5 text-muted-foreground">Manual</span>
          </div>
          <span className="mt-4 text-sm font-bold text-[var(--lab-piv)]">Upload content →</span>
        </button>
      </div>
    </section>
  );
}
