'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import type { InfraKpiDetail, InfraKpiKey } from '@/features/platform-ops/api/types';
import { cn } from '@/lib/utils';

function SourceBadge({ source }: { source: string }) {
  const live = source === 'live';
  return (
    <span
      className={cn(
        'inline-flex rounded-md px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide',
        live
          ? 'bg-[color:color-mix(in_oklab,hsl(var(--success))_18%,transparent)] text-[color:hsl(var(--success))]'
          : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
      )}
    >
      {source}
    </span>
  );
}

function money(n: number) {
  return `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function shortDate(iso: string) {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso.slice(5);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function InfraKpiDetailDrawer({
  openKey,
  detail,
  loading,
  error,
  onClose,
}: {
  openKey: InfraKpiKey | null;
  detail: InfraKpiDetail | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}) {
  const series = (detail?.series ?? []).map((p) => ({
    ...p,
    label: shortDate(p.date),
  }));
  const bars = (detail?.line_items ?? []).map((item) => ({
    name: item.service.length > 28 ? `${item.service.slice(0, 26)}…` : item.service,
    amount: item.amount_usd,
    share: item.share_pct,
  }));

  return (
    <OwnerSideDrawer
      open={openKey != null}
      onClose={onClose}
      title={detail?.title ?? (loading ? 'Loading…' : 'Cost detail')}
      subtitle={detail?.subtitle}
      widthClassName="max-w-xl"
    >
      {loading && !detail ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40"
            />
          ))}
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-[color:var(--danger)]/40 bg-[color:color-mix(in_oklab,var(--danger)_8%,transparent)] px-4 py-3 text-sm text-[color:var(--danger)]">
          {error}
        </p>
      ) : null}

      {detail ? (
        <div className="space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t3)]">
                Amount
              </p>
              <p className="mt-1 text-[32px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
                {money(detail.amount_usd)}
              </p>
            </div>
            <SourceBadge source={detail.source} />
          </div>

          <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{detail.why}</p>

          {detail.stats.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {detail.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2.5"
                >
                  <p className="text-[11px] text-[color:var(--t3)]">{stat.label}</p>
                  <p className="mt-0.5 truncate text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {series.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                Daily spend
              </h3>
              <div className="h-44 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="infraDetailFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--blue)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--blue)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" vertical={false} />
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
                      width={42}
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
                      fill="url(#infraDetailFill)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>
          ) : null}

          {bars.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                Breakdown
              </h3>
              <div className="h-52 w-full rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/40 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={bars}
                    layout="vertical"
                    margin={{ top: 4, right: 12, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid stroke="var(--line2)" strokeDasharray="3 3" horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: 'var(--t3)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) => `$${v}`}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={110}
                      tick={{ fill: 'var(--t2)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--s1)',
                        border: '1px solid var(--line2)',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                      formatter={(value: number) => [money(value), 'Amount']}
                    />
                    <Bar dataKey="amount" fill="var(--blue)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1.5">
                {detail.line_items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                        {item.service}
                      </p>
                      <p className="truncate text-[11px] text-[color:var(--t3)]">
                        {item.category}
                        {item.hint ? ` · ${item.hint}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {money(item.amount_usd)}
                      </p>
                      <p className="text-[11px] tabular-nums text-[color:var(--t3)]">
                        {item.share_pct.toFixed(1)}%
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {detail.narrative ? (
            <section className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                Growth estimate
              </h3>
              <p className="rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)]/60 px-4 py-3 text-[13px] leading-relaxed text-[color:var(--t2)]">
                {detail.narrative}
              </p>
            </section>
          ) : null}

          {detail.assumptions.filter(Boolean).length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-[12px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
                Assumptions
              </h3>
              <ul className="space-y-1.5 text-[12px] leading-relaxed text-[color:var(--t3)]">
                {detail.assumptions.filter(Boolean).map((line) => (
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
    </OwnerSideDrawer>
  );
}
