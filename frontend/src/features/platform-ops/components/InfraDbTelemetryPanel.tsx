'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchInfraCostDbTelemetry } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import type { DbClientHit, DbKpi } from '@/features/platform-ops/api/types';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

function money(n: number, digits = 2) {
  return `$${n.toLocaleString(undefined, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function SourcePill({ status }: { status: string }) {
  const live = status === 'live';
  return (
    <span
      className={cn(
        'rounded-md px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide',
        live
          ? 'bg-[color:color-mix(in_oklab,hsl(var(--success))_18%,transparent)] text-[color:hsl(var(--success))]'
          : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
      )}
    >
      {status}
    </span>
  );
}

export function InfraDbTelemetryPanel() {
  const query = useOpsQuery({
    queryKey: ['platform-ops', 'infra-cost', 'db'],
    queryFn: fetchInfraCostDbTelemetry,
    refetchInterval: 20_000,
  });

  const data = query.data;
  const tableBars = (data?.top_tables ?? []).slice(0, 10).map((t) => ({
    name: t.table_name.length > 28 ? `${t.table_name.slice(0, 26)}…` : t.table_name,
    reads: t.reads,
    writes: t.writes,
  }));

  return (
    <OpsQueryState
      isLoading={query.isLoading}
      isError={query.isError}
      error={query.error}
      hasData={Boolean(data)}
      onRetry={() => void query.refetch()}
      isFetching={query.isFetching}
    >
      {data ? (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-[color:var(--t2)]">
            <span>
              Database <span className="font-medium text-[color:var(--t1)]">{data.database_name || '—'}</span>
            </span>
            <SourcePill status={data.status} />
            <span className="text-[color:var(--t3)]">{data.message}</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {data.kpis.map((kpi) => (
              <DbKpiCard key={kpi.key} kpi={kpi} />
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <RateCard label="Reads / sec" value={data.reads_per_sec} />
            <RateCard label="Writes / sec" value={data.writes_per_sec} />
            <RateCard label="Txn hits / sec" value={data.hits_per_sec} />
          </div>

          <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[color:var(--t1)]">Cost per hit</h2>
              <p className="text-[12px] text-[color:var(--t3)]">
                Plan MTD {money(data.plan_mtd_usd)} · {money(data.cost_per_1k_hits_usd, 4)} / 1K hits
              </p>
            </div>
            <p className="text-[28px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
              {money(data.cost_per_hit_usd, 6)}
              <span className="ml-2 text-[13px] font-medium text-[color:var(--t2)]">per txn hit</span>
            </p>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">
              Attribution = Supabase plan MTD ÷ (commits + rollbacks) since stats reset
              {data.stats_reset_at
                ? ` (${new Date(data.stats_reset_at).toLocaleString()})`
                : ''}
              .
            </p>
          </section>

          <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[color:var(--t1)]">Top tables</h2>
              <p className="text-[12px] text-[color:var(--t3)]">Reads vs writes</p>
            </div>
            <div className="mb-4 h-64 w-full">
              {tableBars.length === 0 ? (
                <div className="flex h-full items-center justify-center text-[13px] text-[color:var(--t3)]">
                  No table stats yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tableBars} margin={{ top: 8, right: 8, left: 0, bottom: 40 }}>
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'var(--t3)', fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      interval={0}
                      angle={-28}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis
                      tick={{ fill: 'var(--t3)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={52}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--s1)',
                        border: '1px solid var(--line2)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="reads" name="Reads" fill="var(--blue)" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="writes"
                      name="Writes"
                      fill="color-mix(in oklab, var(--blue) 45%, #94a3b8)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
            <Table containerClassName="rounded-xl border border-[color:var(--line)]">
              <TableHeader>
                <TableRow>
                  <TableHead>Table</TableHead>
                  <TableHead>Reads</TableHead>
                  <TableHead>Writes</TableHead>
                  <TableHead>Live rows</TableHead>
                  <TableHead>Size</TableHead>
                  <TableHead>Est. cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.top_tables.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="max-w-[220px] truncate font-medium">{t.table_name}</TableCell>
                    <TableCell className="tabular-nums">{t.reads.toLocaleString()}</TableCell>
                    <TableCell className="tabular-nums">{t.writes.toLocaleString()}</TableCell>
                    <TableCell className="tabular-nums">{t.live_rows.toLocaleString()}</TableCell>
                    <TableCell>{t.size_label}</TableCell>
                    <TableCell className="tabular-nums">{money(t.est_cost_usd, 4)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>

          <section>
            <h2 className="mb-3 text-sm font-semibold text-[color:var(--t1)]">
              Live connections (who is hitting now)
            </h2>
            <ClientTable rows={data.active_clients} empty="No client backends visible right now." />
          </section>

          <section>
            <h2 className="mb-1 text-sm font-semibold text-[color:var(--t1)]">
              IP clients (sampled)
            </h2>
            <p className="mb-3 text-[12px] text-[color:var(--t3)]">
              Accumulated from live sessions while the API process runs. Pooler may collapse many
              clients behind one IP.
            </p>
            <ClientTable
              rows={data.ip_clients}
              showHits
              empty="No IPs sampled yet — keep this tab open or refresh to accumulate sightings."
            />
          </section>

          {data.assumptions.length > 0 ? (
            <section>
              <h2 className="mb-2 text-sm font-semibold text-[color:var(--t1)]">Assumptions</h2>
              <ul className="space-y-1.5 text-[12px] leading-relaxed text-[color:var(--t3)]">
                {data.assumptions.map((line) => (
                  <li key={line} className="flex gap-2">
                    <span className="mt-1.5 size-1 shrink-0 rounded-full bg-[color:var(--t3)]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </OpsQueryState>
  );
}

function DbKpiCard({ kpi }: { kpi: DbKpi }) {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">{kpi.label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[color:var(--t1)]">{kpi.value}</p>
      <p className="mt-1 text-sm text-[color:var(--t2)]">{kpi.hint}</p>
    </div>
  );
}

function RateCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-[color:var(--t3)]">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums text-[color:var(--t1)]">
        {value.toLocaleString(undefined, { maximumFractionDigits: 2 })}
      </p>
    </div>
  );
}

function ClientTable({
  rows,
  empty,
  showHits = false,
}: {
  rows: DbClientHit[];
  empty: string;
  showHits?: boolean;
}) {
  if (rows.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[color:var(--line2)] px-4 py-6 text-[13px] text-[color:var(--t3)]">
        {empty}
      </p>
    );
  }

  return (
    <Table containerClassName="rounded-xl border border-[color:var(--line)]">
      <TableHeader>
        <TableRow>
          <TableHead>IP</TableHead>
          <TableHead>User</TableHead>
          <TableHead>Application</TableHead>
          <TableHead>State</TableHead>
          {showHits ? <TableHead>Hits</TableHead> : null}
          {showHits ? <TableHead>Est. cost</TableHead> : null}
          <TableHead>Query</TableHead>
          <TableHead>Seen</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="font-mono text-[12px] font-medium">{row.client_ip}</TableCell>
            <TableCell className="text-[color:var(--t2)]">{row.db_user || '—'}</TableCell>
            <TableCell className="max-w-[140px] truncate text-[color:var(--t2)]">
              {row.application_name || '—'}
            </TableCell>
            <TableCell className="capitalize text-[color:var(--t2)]">{row.state || '—'}</TableCell>
            {showHits ? (
              <TableCell className="tabular-nums">{row.hit_count.toLocaleString()}</TableCell>
            ) : null}
            {showHits ? (
              <TableCell className="tabular-nums">{money(row.est_cost_usd, 4)}</TableCell>
            ) : null}
            <TableCell className="max-w-[280px] truncate font-mono text-[11px] text-[color:var(--t3)]">
              {row.query_preview || '—'}
            </TableCell>
            <TableCell className="whitespace-nowrap text-[12px] text-[color:var(--t3)]">
              {row.last_seen ? new Date(row.last_seen).toLocaleString() : '—'}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
