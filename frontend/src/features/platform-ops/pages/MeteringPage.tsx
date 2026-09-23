'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchMeteringOverview, fetchOrgMeteringList } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

export function PlatformOpsMeteringPage() {
  const overviewQuery = useOpsQuery({
    queryKey: ['platform-ops', 'metering', 'overview'],
    queryFn: fetchMeteringOverview,
  });

  const listQuery = useOpsQuery({
    queryKey: ['platform-ops', 'metering', 'orgs', { page: 1, limit: 50 }],
    queryFn: () => fetchOrgMeteringList(1, 50),
  });

  const overview = overviewQuery.data;
  const items = listQuery.data?.items ?? [];
  const hasData = Boolean(overview) || items.length > 0;
  const loading = overviewQuery.isLoading && listQuery.isLoading;
  const isError = overviewQuery.isError && listQuery.isError;
  const error = overviewQuery.error ?? listQuery.error;

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="API costs"
      description="Token spend, quotas, and anomalies by organization."
    >
      <OpsQueryState
        isLoading={loading}
        isError={isError}
        error={error}
        hasData={hasData}
        isEmpty={!loading && !hasData}
        onRetry={() => {
          void overviewQuery.refetch();
          void listQuery.refetch();
        }}
        isFetching={overviewQuery.isFetching || listQuery.isFetching}
      >
        {overview ? (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="MTD spend" value={`$${overview.mtd_cost_usd.toFixed(2)}`} />
            <Stat label="Orgs with usage" value={String(overview.orgs_with_usage)} />
            <Stat label="Near quota" value={String(overview.orgs_near_quota)} />
            <Stat label="Anomalies" value={String(overview.active_anomalies)} />
          </div>
        ) : overviewQuery.isLoading ? (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-[88px] animate-pulse rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40"
              />
            ))}
          </div>
        ) : null}

        {listQuery.isLoading && items.length === 0 ? (
          <div className="h-40 animate-pulse rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/40" />
        ) : (
          <Table containerClassName="rounded-xl border border-[color:var(--line)]">
            <TableHeader>
              <TableRow>
                <TableHead>Organization</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>MTD cost</TableHead>
                <TableHead>Quota</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((org) => (
                <TableRow key={org.organization_id}>
                  <TableCell className="font-medium">{org.organization_name}</TableCell>
                  <TableCell>{org.plan_type}</TableCell>
                  <TableCell>${org.mtd_cost_usd.toFixed(2)}</TableCell>
                  <TableCell className="capitalize">{org.quota.status}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </OpsQueryState>
    </OpsPageFrame>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-[color:var(--t1)]">{value}</p>
    </div>
  );
}
