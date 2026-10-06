'use client';

import Link from 'next/link';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { analyticsAccentStroke } from '@/components/analytics/analyticsAccent';
import { ForecastOutlookChart } from '@/components/analytics/ForecastOutlookChart';
import type { NumberBreakdown } from '@/components/analytics/numberBreakdown';

export function AnalyticsNumberBreakdown({
  open,
  onClose,
  panel,
}: {
  open: boolean;
  onClose: () => void;
  panel: NumberBreakdown | null;
}) {
  if (!panel) return null;
  const stroke = analyticsAccentStroke(panel.accent);
  const maxSegment = Math.max(...panel.segments.map((segment) => segment.max ?? segment.value), 1);

  return (
    <OwnerSideDrawer open={open} onClose={onClose} title={panel.title} widthClassName="max-w-lg">
      <div className="space-y-7">
        <div
          className="rounded-xl border border-[color:var(--line2)] px-4 py-4"
          style={{
            background: `linear-gradient(165deg, color-mix(in oklab, ${stroke} 14%, var(--s1)), var(--s1))`,
            boxShadow: `inset 4px 0 0 ${stroke}`,
          }}
        >
          <p className="text-[clamp(1.75rem,3vw,2.35rem)] font-semibold tabular-nums leading-none tracking-[-0.03em] text-[color:var(--t1)]">
            {panel.headline}
          </p>
          {panel.comparison ? (
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{panel.comparison}</p>
          ) : null}
        </div>

        {panel.outlook.some((point) => point.forecast != null) ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Pace from here</h3>
            <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--t2)]">
              Dashed line continues the last few points. The band is how much those points already moved.
            </p>
            <div className="mt-3">
              <ForecastOutlookChart points={panel.outlook} unit={panel.outlookUnit} height={200} />
            </div>
          </section>
        ) : null}

        {panel.segments.length > 0 ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Where it sits</h3>
            <ul className="mt-3 space-y-2.5">
              {panel.segments.map((segment) => (
                <li key={segment.label}>
                  <div className="flex items-baseline justify-between gap-3 text-sn-xs">
                    <span className="font-medium text-[color:var(--t1)]">{segment.label}</span>
                    <span className="tabular-nums text-[color:var(--t2)]">
                      {segment.detail ?? segment.value}
                    </span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[color:var(--s4)]">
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

        {panel.people.length > 0 ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Who this is</h3>
            <ul className="mt-3 divide-y divide-[color:var(--line2)] border-y border-[color:var(--line2)]">
              {panel.people.map((person) => {
                const body = (
                  <>
                    <span className="font-medium text-[color:var(--t1)]">{person.name}</span>
                    <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{person.detail}</span>
                  </>
                );
                if (!person.href) {
                  return (
                    <li key={person.id} className="flex items-baseline justify-between gap-4 py-3 text-sn-sm">
                      {body}
                    </li>
                  );
                }
                return (
                  <li key={person.id}>
                    <Link
                      href={person.href}
                      className="flex items-baseline justify-between gap-4 py-3 text-sn-sm hover:text-[color:var(--blue)]"
                    >
                      {body}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {panel.actions.length > 0 ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Next</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {panel.actions.map((action) => (
                <Link
                  key={action.href + action.label}
                  href={action.href}
                  className="inline-flex rounded-lg px-3 py-1.5 text-sn-sm font-semibold text-white"
                  style={{ background: stroke }}
                >
                  {action.label}
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {panel.bottleneck ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Where it stalls</h3>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">{panel.bottleneck}</p>
          </section>
        ) : null}

        {panel.impact ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">What it means</h3>
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t1)]">{panel.impact}</p>
          </section>
        ) : null}
      </div>
    </OwnerSideDrawer>
  );
}
