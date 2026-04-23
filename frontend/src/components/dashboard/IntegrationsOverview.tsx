'use client';

import { useEffect, useMemo, useState } from 'react';
import { Lightbulb, Plug } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useCRMStore } from '@/store/crmStore';
import { ProgramDashboardPanel } from '@/components/dashboard/ProgramDashboardPanel';
import { cn } from '@/lib/utils';

const INTEGRATIONS_HREF = '/settings/integrations';
const ROWS = 3;

function StatusPill({ label, active }: { label: string; active?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums',
        active
          ? 'border-primary/25 bg-primary/10 text-primary'
          : 'border-border bg-muted/40 text-muted-foreground',
      )}
    >
      {label}
    </span>
  );
}

/** Split summary: top integrations + next to add; always three display rows on the left. */
export function IntegrationsOverview() {
  const { getToken } = useAuthStore();
  const { providers, connections, fetchProviders, fetchConnections, loading } = useCRMStore();
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await getToken();
      if (!token || cancelled) return;
      await Promise.all([fetchProviders(token), fetchConnections(token)]);
      if (!cancelled) setBootstrapped(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, fetchProviders, fetchConnections]);

  const { connectedRows, addableNames, connectedCount, addableCount } = useMemo(() => {
    const ok = connections.filter((c) => c.status === 'connected');
    const rows = ok.map((c) => {
      const info = providers.find((p) => p.id === c.provider);
      return { id: c.provider, name: info?.name ?? c.provider, status: c.status };
    });
    const addable = providers.filter((p) => {
      const c = connections.find((x) => x.provider === p.id);
      return !c || c.status !== 'connected';
    });
    const nameSlice = addable.map((p) => p.name).slice(0, ROWS);
    const names = Array.from({ length: ROWS }, (_, i) => nameSlice[i] ?? '');
    return {
      connectedRows: rows,
      addableNames: names,
      connectedCount: ok.length,
      addableCount: addable.length,
    };
  }, [connections, providers]);

  type ConnRow = (typeof connectedRows)[number];

  const connectedSlots = useMemo((): (ConnRow | null)[] => {
    const s = connectedRows.slice(0, ROWS);
    const out: (ConnRow | null)[] = [...s];
    while (out.length < ROWS) out.push(null);
    return out;
  }, [connectedRows]);

  const isLoading = !bootstrapped || loading;

  const footer = (
    <p className="flex gap-2.5 text-xs leading-relaxed text-muted-foreground">
      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/80" aria-hidden />
      <span>
        Sync CRMs so assignments and milestones stay aligned. Use <span className="font-medium text-foreground">Manage</span>{' '}
        to connect another system or request a vendor.
      </span>
    </p>
  );

  return (
    <ProgramDashboardPanel
      href={INTEGRATIONS_HREF}
      eyebrow="Integrations"
      title="CRM & data connections"
      actionLabel="Manage"
      footer={footer}
    >
      <div className="mb-3 flex flex-wrap gap-2">
        <StatusPill label={`${connectedCount} connected`} active />
        <StatusPill label={`${addableCount} available`} />
      </div>

      {isLoading ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-muted/60" />
          ))}
        </div>
      ) : (
        <div className="grid flex-1 gap-4 md:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Live stack</p>
            <ul className="divide-y divide-border/80 rounded-lg border border-border/70 bg-muted/10">
              {connectedSlots.map((row, i) =>
                row ? (
                  <li key={row.id} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-violet-700 ring-1 ring-violet-500/20 dark:text-violet-200">
                      <Plug className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{row.name}</p>
                      <p className="text-[11px] capitalize text-muted-foreground">{row.status}</p>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">Synced</span>
                  </li>
                ) : (
                  <li key={`c-${i}`} className="flex items-center gap-3 px-3 py-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-border bg-background/60 text-muted-foreground">
                      +
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-muted-foreground">Open slot</p>
                      <p className="text-[11px] text-muted-foreground/90">Add another CRM from Manage</p>
                    </div>
                    <span className="text-xs text-muted-foreground">—</span>
                  </li>
                ),
              )}
            </ul>
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Next to add</p>
            <ul className="divide-y divide-border/80 rounded-lg border border-border/70 bg-background/60">
              {addableNames.map((name, i) =>
                name ? (
                  <li key={`${name}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <span className="truncate text-sm font-medium text-foreground">{name}</span>
                    <span className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Ready
                    </span>
                  </li>
                ) : (
                  <li key={`a-${i}`} className="px-3 py-2.5 text-sm text-muted-foreground">
                    —
                  </li>
                ),
              )}
            </ul>
          </div>
        </div>
      )}
    </ProgramDashboardPanel>
  );
}
