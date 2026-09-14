'use client';

import { ArrowRight, Loader2, Mail, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import {
  bandLabel,
  type BranchCatalogCard,
  type BranchHighlight,
  type PriorityBand,
} from './priority';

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
  ];

  return (
    <OwnerSideDrawer
      open
      onClose={onClose}
      title={d.name}
      subtitle={place || 'Location not set'}
      widthClassName="max-w-xl"
    >
      <div className="space-y-6">
        <p className={cn('text-[13px] font-medium', statusTextClass(band))}>
          {bandLabel(band)}
          {reasons[0] ? (
            <span className="font-normal text-[color:var(--t2)]"> · {reasons[0]}</span>
          ) : null}
        </p>

        <div>
          <p className="text-[11px] text-[color:var(--t3)]">Manager</p>
          <p className="mt-0.5 text-[15px] font-semibold text-[color:var(--t1)]">
            {managerName || 'Not assigned'}
          </p>
          {managerEmail ? (
            <a
              href={`mailto:${managerEmail}`}
              className="mt-1 inline-flex max-w-full items-center gap-1.5 text-[13px] text-[color:var(--blue)] hover:underline"
            >
              <Mail className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{managerEmail}</span>
            </a>
          ) : (
            <p className="mt-1 text-[13px] text-[color:var(--t3)]">No email on file</p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {snapshot.map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 dark:bg-[color:var(--s3)]"
            >
              <p className="text-[11px] text-[color:var(--t3)]">{stat.label}</p>
              <p
                className={cn(
                  'mt-0.5 text-[20px] font-semibold tabular-nums text-[color:var(--t1)]',
                  metricValueClass(stat.tone),
                )}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
            {whyHeading(band)}
          </p>
          <ul className="mt-2.5 space-y-1.5">
            {insightItems.map((item) => (
              <li
                key={`${item.label}-${item.detail}`}
                className="flex gap-2.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5 dark:bg-[color:var(--s3)]"
              >
                <span
                  className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', highlightAccentClass(item.tone))}
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{item.label}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">{item.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 border-t border-[color:var(--line2)] pt-4">
          <button
            type="button"
            disabled={continuing}
            onClick={onContinue}
            className={cn(
              SETTINGS_PRIMARY_BUTTON,
              'flex h-10 w-full items-center justify-center gap-2 text-[13px]',
            )}
          >
            {continuing ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <ArrowRight className="size-4" aria-hidden />
            )}
            Continue in this branch
          </button>
          {!managerEmail && !card.invitePendingEmail ? (
            <button
              type="button"
              onClick={onSetup}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[color:var(--line2)] text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <Settings2 className="size-3.5" aria-hidden />
              Set up or invite admin
            </button>
          ) : !card.dealership.dna_complete ? (
            <button
              type="button"
              onClick={onSetup}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[color:var(--line2)] text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <Settings2 className="size-3.5" aria-hidden />
              Finish store DNA
            </button>
          ) : null}
        </div>
      </div>
    </OwnerSideDrawer>
  );
}
