'use client';

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Loader2,
  Mail,
  MapPin,
  Settings2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import {
  bandLabel,
  formatUsd,
  type BranchCatalogCard,
  type BranchHighlight,
  type PriorityBand,
} from './priority';

function statusDotClass(band: PriorityBand) {
  if (band === 'critical') return 'bg-[color:var(--r)]';
  if (band === 'watch') return 'bg-[color:var(--a)]';
  if (band === 'new') return 'bg-[color:var(--blue)]';
  return 'bg-[color:var(--g)]';
}

function statusTextClass(band: PriorityBand) {
  if (band === 'critical') return 'text-[color:var(--r)]';
  if (band === 'watch') return 'text-[color:var(--a)]';
  if (band === 'new') return 'text-[color:var(--blue)]';
  return 'text-[color:var(--g)]';
}

function metricValueClass(tone: 'default' | 'good' | 'warn' | 'bad') {
  if (tone === 'good') return 'text-[color:var(--g)]';
  if (tone === 'warn') return 'text-[color:var(--a)]';
  if (tone === 'bad') return 'text-[color:var(--r)]';
  return 'text-[color:var(--t1)]';
}

function highlightAccentClass(tone: BranchHighlight['tone']) {
  if (tone === 'bad') return 'bg-[color:var(--r)]';
  if (tone === 'warn') return 'bg-[color:var(--a)]';
  if (tone === 'good') return 'bg-[color:var(--g)]';
  return 'bg-[color:var(--blue)]';
}

function whyHeading(band: PriorityBand): string {
  if (band === 'healthy') return 'What is going well';
  if (band === 'new') return 'What to do next';
  return 'Why this needs attention';
}

function pctTone(pct: number | null | undefined): 'default' | 'good' | 'warn' | 'bad' {
  if (pct == null) return 'default';
  if (pct >= 70) return 'good';
  if (pct >= 40) return 'warn';
  return 'bad';
}

export function BranchInsightPanel({
  card,
  continuing,
  onClose,
  onContinue,
  onSetup,
}: {
  card: BranchCatalogCard;
  continuing: boolean;
  onClose: () => void;
  onContinue: () => void;
  onSetup: () => void;
}) {
  const { dealership: d, metrics, band, reasons, highlights, managerName, managerEmail } = card;
  const place = [d.brand, d.location_city, d.location_region].filter(Boolean).join(', ');
  const dnaPct = metrics?.dna_completion_pct;
  const modulesPct = metrics?.module_completion_pct;
  const insightItems =
    highlights?.length > 0
      ? highlights
      : (card.analysis ?? []).map((line) => ({
          label: line.split('.')[0] || 'Note',
          detail: line.includes('.') ? line.slice(line.indexOf('.') + 1).trim() : line,
          tone: 'info' as const,
        }));

  const snapshot = [
    {
      label: 'Active hires',
      value: String(metrics?.active_new_hires ?? 0),
      tone: 'default' as const,
    },
    {
      label: 'Company DNA',
      value: dnaPct != null ? `${Math.round(dnaPct)}%` : 'N/A',
      tone: pctTone(dnaPct),
    },
    {
      label: 'Modules',
      value: modulesPct != null ? `${Math.round(modulesPct)}%` : 'N/A',
      tone: pctTone(modulesPct),
    },
    {
      label: 'Est. rev. saved',
      value: card.revenueSavedUsd != null ? formatUsd(card.revenueSavedUsd) : 'N/A',
      tone:
        card.revenueSavedUsd != null && card.revenueSavedUsd > 0
          ? ('good' as const)
          : ('default' as const),
    },
  ];

  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-40"
      initial={false}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
    >
      <button
        type="button"
        aria-label="Close insight"
        className="sn-branch-insight-backdrop pointer-events-auto absolute inset-0 lg:left-[var(--sn-branch-rail-width,248px)]"
        onClick={onClose}
      />
      <motion.aside
        initial={{ x: 24 }}
        animate={{ x: 0 }}
        exit={{ x: 24 }}
        transition={{ duration: 0.2, ease: [0.25, 0.1, 0.25, 1] }}
        className={cn(
          'pointer-events-auto absolute inset-y-0 right-0 z-50 flex w-full max-w-[420px] flex-col',
          'border-l border-[color:var(--line2)] bg-[color:var(--s2)]',
          'shadow-[-8px_0_32px_rgba(0,0,0,0.35)]',
        )}
      >
        {/* Header */}
        <header className="px-6 pb-5 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t1)]/55">
                Branch insight
              </p>
              <h2 className="mt-2 truncate text-[22px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
                {d.name}
              </h2>
              <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-[color:var(--t1)]/70">
                <MapPin className="size-3.5 shrink-0 opacity-60" aria-hidden />
                <span className="truncate">{place || 'Location not set'}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[color:var(--t1)]/55 hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>

          {/* Status line — no filled banner */}
          <div className="mt-4 flex items-center gap-2">
            <span className={cn('size-2 shrink-0 rounded-full', statusDotClass(band))} />
            <p className={cn('text-[14px] font-medium', statusTextClass(band))}>
              {bandLabel(band)}
              {reasons[0] ? (
                <span className="font-normal text-[color:var(--t1)]/65">
                  {' '}
                  · {reasons[0]}
                </span>
              ) : null}
            </p>
          </div>

          {/* Manager — inline, no card */}
          <div className="mt-5 border-t border-[color:var(--line2)] pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t1)]/50">
              Manager
            </p>
            <p className="mt-2 text-[16px] font-semibold text-[color:var(--t1)]">
              {managerName || 'Not assigned'}
            </p>
            {managerEmail ? (
              <a
                href={`mailto:${managerEmail}`}
                className="mt-1 inline-flex max-w-full items-center gap-1.5 text-[14px] text-[color:var(--blue)] hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                <Mail className="size-3.5 shrink-0 opacity-80" aria-hidden />
                <span className="truncate">{managerEmail}</span>
              </a>
            ) : (
              <p className="mt-1 text-[14px] text-[color:var(--t1)]/55">No email on file</p>
            )}
          </div>
        </header>

        <div className="sn-v3-scrollbar min-h-0 flex-1 overflow-y-auto px-6 pb-6">
          {/* Snapshot — open metric strip, no tiles */}
          <section>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t1)]/50">
              Snapshot
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-5">
              {snapshot.map((m) => (
                <div key={m.label}>
                  <dt className="text-[13px] text-[color:var(--t1)]/60">{m.label}</dt>
                  <dd
                    className={cn(
                      'mt-1 text-[26px] font-semibold tabular-nums tracking-[-0.03em] leading-none',
                      metricValueClass(m.tone),
                    )}
                  >
                    {m.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Highlights — open list, left accent only */}
          <section className="mt-8 border-t border-[color:var(--line2)] pt-6">
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t1)]/50">
              {whyHeading(band)}
            </h3>
            <ul className="mt-4 space-y-0">
              {insightItems.map((item, i) => (
                <li
                  key={`${item.label}-${item.detail}`}
                  className={cn(
                    'flex gap-3 py-3.5',
                    i < insightItems.length - 1 && 'border-b border-[color:var(--line2)]',
                  )}
                >
                  <span
                    className={cn(
                      'mt-2 size-1.5 shrink-0 rounded-full',
                      highlightAccentClass(item.tone),
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                      {item.label}
                    </p>
                    <p className="mt-1 text-[14px] leading-relaxed text-[color:var(--t1)]/70">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <footer className="space-y-2 border-t border-[color:var(--line2)] px-6 py-4">
          <button
            type="button"
            disabled={continuing}
            onClick={onContinue}
            className={cn(
              SETTINGS_PRIMARY_BUTTON,
              'flex h-11 w-full items-center justify-center gap-2 text-[15px]',
            )}
          >
            {continuing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowRight className="size-4" aria-hidden />
            )}
            Continue in this branch
          </button>
          <button
            type="button"
            onClick={onSetup}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[14px] font-medium text-[color:var(--t1)]/75 hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          >
            <Settings2 className="size-3.5" aria-hidden />
            Set up or invite admin
          </button>
        </footer>
      </motion.aside>
    </motion.div>
  );
}
