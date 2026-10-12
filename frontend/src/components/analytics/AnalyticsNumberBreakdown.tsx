'use client';

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { analyticsAccentStroke } from '@/components/analytics/analyticsAccent';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';

const EYEBROW = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]';

export function AnalyticsNumberBreakdown({
  open,
  onClose,
  panel,
}: {
  open: boolean;
  onClose: () => void;
  panel: NumberBreakdown | null;
}) {
  const stroke = panel ? analyticsAccentStroke(panel.accent) : 'var(--t1)';
  const maxSegment = panel ? Math.max(...panel.segments.map((segment) => segment.max ?? segment.value), 1) : 1;
  const hasOutlook = panel?.outlook.some((point) => point.forecast != null) ?? false;

  return (
    <Dialog open={open && panel != null} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent placement="right" className="bg-[color:var(--s1)]">
        {panel ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="shrink-0 border-b border-[color:var(--line2)] px-6 pb-5 pt-6 pr-14">
              <p className={EYEBROW}>Metric breakdown</p>
              <DialogHeader className="mt-2 gap-1.5">
                <DialogTitle className="text-left text-xl font-semibold leading-6 text-[color:var(--t1)]">
                  {panel.title}
                </DialogTitle>
                {panel.comparison ? (
                  <DialogDescription className="text-left text-sn-sm leading-5 text-[color:var(--t2)]">
                    {panel.comparison}
                  </DialogDescription>
                ) : null}
              </DialogHeader>
              <div className="mt-5 rounded-xl bg-[color:var(--s2)] px-4 py-3.5">
                <p className="text-3xl font-bold tabular-nums leading-tight tracking-[-0.02em] text-[color:var(--t1)]">
                  {panel.headline}
                </p>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {hasOutlook ? (
                <section>
                  <p className={EYEBROW}>Trend</p>
                  <p className="mt-1 text-sn-xs leading-5 text-[color:var(--t3)]">
                    The dashed line continues your recent points. The band shows how much they already moved.
                  </p>
                  <div className="mt-3 rounded-xl border border-[color:var(--line2)] px-2 py-3">
                    <ForecastOutlookChart points={panel.outlook} unit={panel.outlookUnit} height={190} />
                  </div>
                </section>
              ) : null}

              {panel.segments.length > 0 ? (
                <section>
                  <p className={EYEBROW}>Breakdown</p>
                  <ul className="mt-3 space-y-2.5">
                    {panel.segments.map((segment) => (
                      <li
                        key={segment.label}
                        className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/45 px-3.5 py-3"
                      >
                        <div className="flex items-baseline justify-between gap-3 text-sn-sm">
                          <span className="font-semibold text-[color:var(--t1)]">{segment.label}</span>
                          <span className="font-bold tabular-nums text-[color:var(--t1)]">
                            {segment.detail ?? segment.value}
                          </span>
                        </div>
                        <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.round((segment.value / (segment.max ?? maxSegment)) * 100))}%`,
                              background: segment.color ?? stroke,
                            }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {panel.people.length > 1 ? (
                <section>
                  <p className={EYEBROW}>Details</p>
                  <ul className="mt-3 space-y-2">
                    {panel.people.map((person) => {
                      const body = (
                        <>
                          <span className="min-w-0 truncate font-medium text-[color:var(--t1)]">{person.name}</span>
                          <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{person.detail}</span>
                        </>
                      );
                      const rowClass =
                        'flex items-center justify-between gap-4 rounded-lg border border-[color:var(--line2)] px-3 py-2.5 text-sn-sm';
                      return (
                        <li key={person.id}>
                          {person.href ? (
                            <Link href={person.href} className={`${rowClass} hover:bg-[color:var(--s2)]`}>
                              {body}
                            </Link>
                          ) : (
                            <div className={rowClass}>{body}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null}

              {panel.bottleneck ? (
                <section>
                  <p className={EYEBROW}>Where it stalls</p>
                  <p className="mt-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-3 text-sn-sm leading-5 text-[color:var(--t1)]">
                    {panel.bottleneck}
                  </p>
                </section>
              ) : null}

              {panel.impact ? (
                <section>
                  <p className={EYEBROW}>What it means</p>
                  <p className="mt-2 rounded-xl border border-[color:var(--line2)] px-3.5 py-3 text-sn-sm leading-5 text-[color:var(--t1)]">
                    {panel.impact}
                  </p>
                </section>
              ) : null}
            </div>

            {panel.actions.length > 0 ? (
              <div className="flex shrink-0 flex-wrap gap-2 border-t border-[color:var(--line2)] px-6 py-4">
                {panel.actions.map((action) => (
                  <Link
                    key={action.href + action.label}
                    href={action.href}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[color:var(--t1)] px-3.5 py-2 text-sn-sm font-semibold text-[color:var(--s1)] hover:opacity-90"
                  >
                    {action.label}
                    <ArrowRight className="size-3.5" aria-hidden />
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
