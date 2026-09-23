'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchGenerationJobs, fetchGenerationOverview } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

export function PlatformOpsGenerationPage() {
  const overviewQuery = useOpsQuery({
    queryKey: ['platform-ops', 'generation', 'overview'],
    queryFn: fetchGenerationOverview,
  });

  const jobsQuery = useOpsQuery({
    queryKey: ['platform-ops', 'generation', 'jobs', { page: 1 }],
    queryFn: () => fetchGenerationJobs(1, 50),
  });

  const overview = overviewQuery.data;
  const items = jobsQuery.data?.items ?? [];
  const hasData = Boolean(overview) || items.length > 0;
  const loading = overviewQuery.isLoading && jobsQuery.isLoading;
  const isError = overviewQuery.isError && jobsQuery.isError;

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Generation jobs"
      description="Module and DNA generation queue health across tenants."
    >
      <OpsQueryState
        isLoading={loading}
        isError={isError}
        error={overviewQuery.error ?? jobsQuery.error}
        hasData={hasData}
        isEmpty={!loading && !hasData}
        onRetry={() => {
          void overviewQuery.refetch();
          void jobsQuery.refetch();
        }}
        isFetching={overviewQuery.isFetching || jobsQuery.isFetching}
      >
        {overview ? (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Queued" value={String(overview.telemetry.queued_count)} />
            <Stat label="Running" value={String(overview.telemetry.running_count)} />
            <Stat label="Failed" value={String(overview.telemetry.failed_count)} />
            <Stat label="Stalled" value={String(overview.telemetry.stalled_count)} />
          </div>
        ) : null}

        <Table containerClassName="rounded-xl border border-[color:var(--line)]">
          <TableHeader>
            <TableRow>
              <TableHead>Job</TableHead>
              <TableHead>Organization</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Progress</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((job) => (
              <TableRow key={job.id}>
                <TableCell className="font-medium">{job.module_title ?? job.id.slice(0, 8)}</TableCell>
                <TableCell>{job.organization_name ?? '—'}</TableCell>
                <TableCell className="capitalize">{job.status}</TableCell>
                <TableCell>{job.progress_pct}%</TableCell>
                <TableCell className="text-[color:var(--t2)]">
                  {new Date(job.created_at).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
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
