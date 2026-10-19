'use client';

import Link from 'next/link';
import { ArrowDown, ArrowRight, ArrowUp, Minus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export type MetricBreakdownRow = {
  label: string;
  value: string;
  /** 0–100, draws a quiet bar behind the row when set. */
  share?: number;
  href?: string;
};

/** Plain-language explanation shown when a number is clicked. */
export type MetricExplain = {
  /** One sentence: what this number is. */
  meaning: string;
  /** One or two sentences: how it is counted. */
  calculation?: string;
  /** Previous-period value, already formatted. */
  previous?: string | null;
  periodLabel?: string;
  breakdownTitle?: string;
  breakdown?: MetricBreakdownRow[];
  /** Shown when breakdown is empty. */
  emptyBreakdown?: string;
  action?: { label: string; href: string };
};

export type MetricTrendTone = 'up' | 'down' | 'neutral';

export function MetricDetailPanel({
  open,
  onOpenChange,
  title,
  value,
  deltaDisplay,
  tone = 'neutral',
  explain,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  value: string;
  deltaDisplay?: string;
  tone?: MetricTrendTone;
  explain: MetricExplain;
}) {
  const rows = explain.breakdown ?? [];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        <div className="flex min-h-full flex-col">
          <div className="border-b border-[color:var(--line2)] px-6 pb-6 pt-6 pr-14">
            <DialogHeader className="space-y-1 text-left">
              <DialogTitle className="text-sn-base font-medium text-[color:var(--t2)]">{title}</DialogTitle>
              <DialogDescription className="sr-only">{explain.meaning}</DialogDescription>
            </DialogHeader>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span className="text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[color:var(--t1)]">
                {value}
              </span>
              {deltaDisplay ? <TrendBadge tone={tone} label={deltaDisplay} /> : null}
            </div>
            {explain.previous != null ? (
              <p className="mt-3 text-sn-sm text-[color:var(--t3)]">
                {explain.periodLabel ?? 'Previous period'}:{' '}
                <span className="font-medium tabular-nums text-[color:var(--t2)]">{explain.previous}</span>
              </p>
            ) : null}
          </div>

          <div className="flex flex-1 flex-col gap-7 px-6 py-6">
            <section className="space-y-2">
              <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">What this means</h3>
              <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{explain.meaning}</p>
            </section>

            {explain.calculation ? (
              <section className="space-y-2">
                <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">How it’s counted</h3>
                <p className="text-sn-sm leading-relaxed text-[color:var(--t2)]">{explain.calculation}</p>
              </section>
            ) : null}

            {rows.length || explain.emptyBreakdown ? (
              <section className="space-y-3">
                <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">
                  {explain.breakdownTitle ?? 'Breakdown'}
                </h3>
                {rows.length ? (
                  <ul className="overflow-hidden rounded-xl border border-[color:var(--line)]">
                    {rows.map((row, i) => (
                      <li key={`${row.label}-${i}`} className="border-b border-[color:var(--line)] last:border-b-0">
                        <BreakdownRow row={row} onNavigate={() => onOpenChange(false)} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-5 text-center text-sn-sm text-[color:var(--t3)]">
                    {explain.emptyBreakdown}
                  </p>
                )}
              </section>
            ) : null}
          </div>

          {explain.action ? (
            <div className="sticky bottom-0 border-t border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-4">
              <Link
                href={explain.action.href}
                onClick={() => onOpenChange(false)}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--blue)] px-4 py-3 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90"
              >
                {explain.action.label}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BreakdownRow({ row, onNavigate }: { row: MetricBreakdownRow; onNavigate: () => void }) {
  const body = (
    <span className="relative flex items-center justify-between gap-4 px-4 py-3">
      {row.share != null ? (
        <span
          className="absolute inset-y-0 left-0 bg-[color:color-mix(in_oklab,var(--blue)_9%,transparent)]"
          style={{ width: `${Math.min(100, Math.max(0, row.share))}%` }}
          aria-hidden
        />
      ) : null}
      <span className="relative min-w-0 truncate text-sn-sm text-[color:var(--t1)]">{row.label}</span>
      <span className="relative shrink-0 text-sn-sm font-medium tabular-nums text-[color:var(--t1)]">{row.value}</span>
    </span>
  );
  if (!row.href) return body;
  return (
    <Link href={row.href} onClick={onNavigate} className="block transition-colors hover:bg-[color:var(--s3)]/60">
      {body}
    </Link>
  );
}

export function TrendBadge({ tone, label, className }: { tone: MetricTrendTone; label: string; className?: string }) {
  const Icon = tone === 'up' ? ArrowUp : tone === 'down' ? ArrowDown : Minus;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-sn-xs font-semibold tabular-nums',
        tone === 'up' && 'bg-[color:var(--gt)] text-[color:var(--g)]',
        tone === 'down' && 'bg-[color:var(--rt)] text-[color:var(--r)]',
        tone === 'neutral' && 'bg-[color:var(--s4)] text-[color:var(--t2)]',
        className,
      )}
    >
      <Icon className="size-3" strokeWidth={2.75} aria-hidden />
      {label}
    </span>
  );
}
