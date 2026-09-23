'use client';

import Link from 'next/link';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
} from 'recharts';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import { fetchCommandCenterDetail } from '@/features/platform-ops/api/services';
import { commandCenterDetailQueryKey } from '@/features/platform-ops/api/queryDefaults';
import { useCommandCenterStore } from '@/features/platform-ops/command-center/store';
import { cn } from '@/lib/utils';

export function DetailDrawer() {
  const detailKey = useCommandCenterStore((s) => s.detailKey);
  const range = useCommandCenterStore((s) => s.range);
  const closeDetail = useCommandCenterStore((s) => s.closeDetail);

  // Fast path: numbers first (no LLM wait).
  const query = useOpsQuery({
    queryKey: commandCenterDetailQueryKey(detailKey ?? '', range),
    queryFn: () => fetchCommandCenterDetail(detailKey!, range, { withLlm: false }),
    enabled: Boolean(detailKey),
  });

  // Enrich with LLM after the drawer is already showing real values.
  const insightQuery = useOpsQuery({
    queryKey: [...commandCenterDetailQueryKey(detailKey ?? '', range), 'llm'] as const,
    queryFn: () => fetchCommandCenterDetail(detailKey!, range, { withLlm: true }),
    enabled: Boolean(detailKey) && Boolean(query.data),
  });

  const detail = insightQuery.data?.llm_insight ? insightQuery.data : query.data;
  const insightPending =
    Boolean(query.data) && insightQuery.isFetching && !insightQuery.data?.used_llm;

  return (
    <OwnerSideDrawer
      open={detailKey != null}
      onClose={closeDetail}
      title={detail?.title ?? (query.isLoading ? 'Loading…' : 'Detail')}
      subtitle={detail?.subtitle}
      widthClassName="max-w-xl"
    >
      {query.isLoading && !detail ? (
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/50"
            />
          ))}
        </div>
      ) : null}

      {query.isError ? (
        <p className="rounded-xl border border-[color:var(--r)]/35 bg-[color:color-mix(in_oklab,var(--r)_8%,transparent)] px-4 py-3 text-sm text-[color:var(--r)]">
          {query.error.message || 'Could not load this breakdown.'}
        </p>
      ) : null}

      {detail ? (
        <div className="space-y-6">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--t2)]">
              Current value
            </p>
            <p className="mt-1 text-[34px] font-semibold tabular-nums tracking-[-0.03em] text-[color:var(--t1)]">
              {detail.primary_value}
            </p>
            {detail.trend_pct != null ? (
              <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                Trend {detail.trend_direction} · {detail.trend_pct.toFixed(0)}% vs prior period
              </p>
            ) : null}
          </div>

          <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{detail.why}</p>

          {detail.stats.length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {detail.stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s2)]/60 px-3 py-2.5"
                >
                  <p className="text-[11px] text-[color:var(--t2)]">{stat.label}</p>
                  <p className="mt-0.5 truncate text-[14px] font-semibold tabular-nums text-[color:var(--t1)]">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {detail.forecast_value ? (
            <div className="rounded-xl border border-[color:color-mix(in_oklab,var(--blue)_28%,var(--line))] bg-[color:color-mix(in_oklab,var(--blue)_6%,transparent)] px-4 py-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">
                {detail.forecast_label ?? 'Forecast'}
              </p>
              <p className="mt-1 text-[22px] font-semibold tabular-nums text-[color:var(--t1)]">
                {detail.forecast_value}
              </p>
              {detail.forecast_hint ? (
                <p className="mt-1 text-[12px] text-[color:var(--t2)]">{detail.forecast_hint}</p>
              ) : null}
            </div>
          ) : null}

          {detail.series.length > 1 ? (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                Trend
              </p>
              <div className="h-28 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={detail.series}>
                    <Area
                      type="monotone"
                      dataKey="value"
                      stroke="var(--blue)"
                      fill="color-mix(in oklab, var(--blue) 22%, transparent)"
                      strokeWidth={1.75}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}

          {detail.rows.length > 0 ? (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                Breakdown
              </p>
              <ul className="divide-y divide-[color:var(--line)] rounded-xl border border-[color:var(--line)]">
                {detail.rows.map((row) => {
                  const inner = (
                    <div className="flex items-start justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[color:var(--t1)]">
                          {row.label}
                        </p>
                        {row.share_pct != null ? (
                          <p className="text-[11px] text-[color:var(--t2)]">{row.share_pct}% of total</p>
                        ) : null}
                      </div>
                      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {row.value}
                      </span>
                    </div>
                  );
                  return (
                    <li key={`${row.label}-${row.value}`}>
                      {row.href ? (
                        <Link
                          href={row.href}
                          onClick={closeDetail}
                          className="block hover:bg-[color:var(--s2)]/70"
                        >
                          {inner}
                        </Link>
                      ) : (
                        inner
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          {insightPending ? (
            <div className="h-20 animate-pulse rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40" />
          ) : null}

          {detail.llm_insight ? (
            <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/50 px-4 py-3">
              <div className="mb-1.5 flex items-center gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t2)]">
                  AI brief
                </p>
                <span
                  className={cn(
                    'rounded-md px-1.5 py-0.5 text-[10px] font-medium uppercase',
                    detail.used_llm
                      ? 'bg-[color:var(--blue)]/10 text-[color:var(--blue)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                  )}
                >
                  {detail.used_llm ? 'LLM' : 'Rules'}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-[color:var(--t1)]">
                {detail.llm_insight}
              </p>
            </div>
          ) : null}

          {detail.source_href ? (
            <Link
              href={detail.source_href}
              onClick={closeDetail}
              className="inline-flex text-[13px] font-medium text-[color:var(--blue)] hover:underline"
            >
              Open full report →
            </Link>
          ) : null}
        </div>
      ) : null}
    </OwnerSideDrawer>
  );
}
