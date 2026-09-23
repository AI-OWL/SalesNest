'use client';

import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { InfraKpiDetailDrawer } from '@/features/platform-ops/components/InfraKpiDetailDrawer';
import { InfraDbTelemetryPanel } from '@/features/platform-ops/components/InfraDbTelemetryPanel';
import {
  fetchInfraCostKpiDetail,
  fetchInfraCostOverview,
} from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import type { InfraKpi, InfraKpiDetail, InfraKpiKey } from '@/features/platform-ops/api/types';
import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

const CATEGORY_COLORS = [
  'var(--blue)',
  'color-mix(in oklab, var(--blue) 70%, #38bdf8)',
  'color-mix(in oklab, var(--blue) 45%, #94a3b8)',
  'color-mix(in oklab, var(--t2) 55%, var(--blue))',
];

type InfraTab = 'overview' | 'database';

function money(n: number) {
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shortDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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

export function PlatformOpsInfraCostPage() {
  const [tab, setTab] = useState<InfraTab>('overview');
  const [openKey, setOpenKey] = useState<InfraKpiKey | null>(null);
  const [detail, setDetail] = useState<InfraKpiDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const query = useOpsQuery({
    queryKey: ['platform-ops', 'infra-cost', 'overview'],
    queryFn: fetchInfraCostOverview,
    refetchInterval: 60_000,
    enabled: tab === 'overview',
  });

  const data = query.data;

  async function openKpi(key: InfraKpiKey) {
    setOpenKey(key);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const next = await fetchInfraCostKpiDetail(key);
      setDetail(next);
    } catch (err) {
      setDetail(null);
      setDetailError(err instanceof Error ? err.message : 'Failed to load KPI detail');
    } finally {
      setDetailLoading(false);
    }
  }

  function closeDrawer() {
    setOpenKey(null);
    setDetail(null);
    setDetailError(null);
  }

  const daily = (data?.daily_total ?? []).map((p) => ({
    ...p,
    label: shortDate(p.date),
  }));
  const categories = (data?.by_category ?? []).map((item, idx) => ({
    name: item.category,
    value: item.amount_usd,
    share: item.share_pct,
    fill: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
  }));

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Infra cost"
      description={
        tab === 'database'
          ? 'Supabase Postgres reads, writes, storage, cost per hit, and client IPs.'
          : data
            ? `AWS · Supabase · LLM live spend · Updated ${new Date(data.generated_at).toLocaleString()}`
            : 'End-to-end infrastructure spend with live consumption and month-end estimates.'
      }
    >
      <div className="mb-6 flex gap-1 border-b border-[color:var(--line)]">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'database', label: 'Database' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'relative px-4 py-2.5 text-sm font-medium transition',
              tab === item.id
                ? 'text-[color:var(--t1)]'
                : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
            )}
          >
            {item.label}
            {tab === item.id ? (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[color:var(--blue)]" />
            ) : null}
          </button>
        ))}
      </div>

      {tab === 'database' ? (
        <InfraDbTelemetryPanel />
      ) : (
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
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--t2)]">
                <span>Sources:</span>
                <span className="inline-flex items-center gap-1.5">
                  AWS <SourcePill status={data.aws_status} />
                </span>
                <span className="inline-flex items-center gap-1.5">
                  LLM <SourcePill status={data.llm_status} />
                </span>
                <span className="inline-flex items-center gap-1.5">
                  Supabase <SourcePill status={data.supabase_status} />
                </span>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {data.kpis.map((kpi) => (
                  <KpiCard key={kpi.key} kpi={kpi} onOpen={() => void openKpi(kpi.key)} />
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-5">
                <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4 lg:col-span-3">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[color:var(--t1)]">Daily total MTD</h2>
                    <p className="text-[12px] text-[color:var(--t3)]">Combined infra spend</p>
                  </div>
                  <div className="h-64 w-full">
                    {daily.length === 0 ? (
                      <EmptyChart hint="No daily series yet this month." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={daily} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                          <defs>
                            <linearGradient id="infraDailyFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.32} />
                              <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid
                            stroke="var(--line2)"
                            strokeDasharray="3 3"
                            vertical={false}
                          />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: 'var(--t3)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            interval="preserveStartEnd"
                          />
                          <YAxis
                            tick={{ fill: 'var(--t3)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            width={48}
                            tickFormatter={(v: number) => `$${v}`}
                          />
                          <Tooltip
                            contentStyle={{
                              background: 'var(--s1)',
                              border: '1px solid var(--line2)',
                              borderRadius: 8,
                              fontSize: 12,
                            }}
                            formatter={(value: number) => [money(value), 'Spend']}
                          />
                          <Area
                            type="monotone"
                            dataKey="amount_usd"
                            stroke="var(--blue)"
                            strokeWidth={2}
                            fill="url(#infraDailyFill)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4 lg:col-span-2">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[color:var(--t1)]">By category</h2>
                    <p className="text-[12px] text-[color:var(--t3)]">MTD share</p>
                  </div>
                  <div className="h-64 w-full">
                    {categories.length === 0 ? (
                      <EmptyChart hint="No category breakdown." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categories}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={54}
                            outerRadius={86}
                            paddingAngle={2}
                          >
                            {categories.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip
                            contentStyle={{
                              background: 'var(--s1)',
                              border: '1px solid var(--line2)',
                              borderRadius: 8,
                              fontSize: 12,
                            }}
                            formatter={(value: number, name: string) => [money(value), name]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  <ul className="mt-1 space-y-1.5">
                    {data.by_category.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="inline-flex items-center gap-2 text-[color:var(--t2)]">
                          <span
                            className="size-2.5 rounded-full"
                            style={{ background: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] }}
                          />
                          {item.category}
                        </span>
                        <span className="tabular-nums text-[color:var(--t1)]">
                          {money(item.amount_usd)} · {item.share_pct.toFixed(0)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>

              <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4">
                <h2 className="mb-2 text-sm font-semibold text-[color:var(--t1)]">
                  LLM growth estimate
                </h2>
                <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">
                  {data.forecast_narrative}
                </p>
              </section>

              <section>
                <h2 className="mb-3 text-sm font-semibold text-[color:var(--t1)]">
                  Service line items
                </h2>
                <Table containerClassName="rounded-xl border border-[color:var(--line)]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead>Service</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Share</TableHead>
                      <TableHead>Source</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.by_category.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.category}</TableCell>
                        <TableCell className="text-[color:var(--t2)]">{item.service}</TableCell>
                        <TableCell className="tabular-nums">{money(item.amount_usd)}</TableCell>
                        <TableCell className="tabular-nums">{item.share_pct.toFixed(1)}%</TableCell>
                        <TableCell>
                          <SourcePill status={item.source} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>

              {data.by_category.length > 0 ? (
                <section className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 p-4">
                  <h2 className="mb-3 text-sm font-semibold text-[color:var(--t1)]">
                    Category comparison
                  </h2>
                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.by_category.map((item) => ({
                          name: item.category,
                          amount: item.amount_usd,
                        }))}
                        margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          stroke="var(--line2)"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: 'var(--t3)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: 'var(--t3)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={48}
                          tickFormatter={(v: number) => `$${v}`}
                        />
                        <Tooltip
                          contentStyle={{
                            background: 'var(--s1)',
                            border: '1px solid var(--line2)',
                            borderRadius: 8,
                            fontSize: 12,
                          }}
                          formatter={(value: number) => [money(value), 'MTD']}
                        />
                        <Bar dataKey="amount" radius={[6, 6, 0, 0]}>
                          {data.by_category.map((item, idx) => (
                            <Cell
                              key={item.id}
                              fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              ) : null}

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
      )}

      <InfraKpiDetailDrawer
        openKey={openKey}
        detail={detail}
        loading={detailLoading}
        error={detailError}
        onClose={closeDrawer}
      />
    </OpsPageFrame>
  );
}

function KpiCard({ kpi, onOpen }: { kpi: InfraKpi; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4 text-left transition',
        'hover:border-[color:color-mix(in_oklab,var(--blue)_35%,var(--line))] hover:bg-[color:var(--s2)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
        kpi.alert && 'border-[color:var(--danger)]/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">
          {kpi.label}
        </p>
        <SourcePill status={kpi.source} />
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-[color:var(--t1)]">{kpi.value}</p>
      <p className="mt-1 text-sm text-[color:var(--t2)]">{kpi.hint}</p>
      <p className="mt-3 text-[11px] font-medium text-[color:var(--blue)]">View breakdown →</p>
    </button>
  );
}

function EmptyChart({ hint }: { hint: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-[color:var(--line2)] text-[13px] text-[color:var(--t3)]">
      {hint}
    </div>
  );
}
