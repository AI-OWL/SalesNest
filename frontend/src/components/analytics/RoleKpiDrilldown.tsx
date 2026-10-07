'use client';

import Link from 'next/link';

import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import type { RoleKpiPanelModel } from '@/lib/wording/kpiMath';

export function RoleKpiDrilldown({
  open,
  onClose,
  panel,
}: {
  open: boolean;
  onClose: () => void;
  panel: RoleKpiPanelModel | null;
}) {
  if (!panel) return null;

  return (
    <OwnerSideDrawer open={open} onClose={onClose} title={panel.title} widthClassName="max-w-md">
      <div className="space-y-8">
        <div>
          <p className="text-[clamp(1.75rem,3vw,2.25rem)] font-semibold tabular-nums leading-none tracking-[-0.03em] text-[color:var(--t1)]">
            {panel.headline}
          </p>
          {panel.comparison ? (
            <p className="mt-2 text-sn-sm leading-relaxed text-[color:var(--t2)]">{panel.comparison}</p>
          ) : null}
        </div>

        {panel.people.length > 0 ? (
          <section>
            <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">Who this is</h3>
            <ul className="mt-3 divide-y divide-[color:var(--line2)] border-y border-[color:var(--line2)]">
              {panel.people.map((person) => (
                <li key={person.id}>
                  <Link
                    href={person.href}
                    className="flex items-baseline justify-between gap-4 py-3 text-sn-sm hover:text-[color:var(--blue)]"
                  >
                    <span className="font-medium text-[color:var(--t1)]">{person.name}</span>
                    <span className="shrink-0 tabular-nums text-[color:var(--t2)]">{person.detail}</span>
                  </Link>
                </li>
              ))}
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
                  className="inline-flex rounded-lg border border-[color:var(--line2)] px-3 py-1.5 text-sn-sm font-medium text-[color:var(--t1)] hover:border-[color:var(--blue)] hover:text-[color:var(--blue)]"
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
