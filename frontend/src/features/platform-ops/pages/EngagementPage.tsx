'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchEngagementOverview, fetchOrgEngagementList } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

export function PlatformOpsEngagementPage() {
  const overviewQuery = useOpsQuery({
    queryKey: ['platform-ops', 'engagement', 'overview'],
    queryFn: fetchEngagementOverview,
  });

  const listQuery = useOpsQuery({
    queryKey: ['platform-ops', 'engagement', 'orgs', { page: 1, limit: 50 }],
    queryFn: () => fetchOrgEngagementList(1, 50),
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
      title="Client health"
      description="Engagement signals and at-risk organizations across the portfolio."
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
            <Stat label="Organizations" value={String(overview.total_orgs)} />
            <Stat label="Healthy" value={String(overview.healthy_orgs)} />
            <Stat label="At risk" value={String(overview.at_risk_orgs)} />
            <Stat label="Avg health score" value={`${overview.avg_health_score.toFixed(0)}`} />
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
                <TableHead>Industry</TableHead>
                <TableHead>Health score</TableHead>
                <TableHead>Risk</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((org) => (
                <TableRow key={org.organization_id}>
                  <TableCell className="font-medium">{org.organization_name}</TableCell>
                  <TableCell>{org.industry ?? '—'}</TableCell>
                  <TableCell>{org.health_score}</TableCell>
                  <TableCell className="capitalize">{org.risk_level.replace(/_/g, ' ')}</TableCell>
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
