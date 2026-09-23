'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchReliabilityOverview } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';

export function PlatformOpsReliabilityPage() {
  const query = useOpsQuery({
    queryKey: ['platform-ops', 'reliability', 'overview'],
    queryFn: fetchReliabilityOverview,
  });

  const data = query.data;

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Reliability"
      description="Incidents, integration errors, and platform health signals."
    >
      <OpsQueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={Boolean(data)}
        onRetry={() => void query.refetch()}
        isFetching={query.isFetching}
      >
        {data ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Overall status" value={data.overall_status} />
            <Stat label="Open incidents" value={String(data.open_incidents)} />
            <Stat label="Failed jobs (24h)" value={String(data.failed_jobs_24h)} />
            <Stat label="Integration errors" value={String(data.integration_errors)} />
            <Stat label="Critical audit (7d)" value={String(data.critical_audit_7d)} />
            <Stat label="DB latency (ms)" value={String(data.db_latency_ms)} />
          </div>
        ) : null}
      </OpsQueryState>
    </OpsPageFrame>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-[color:var(--t2)]">{label}</p>
      <p className="mt-2 text-xl font-semibold capitalize text-[color:var(--t1)]">{value}</p>
    </div>
  );
}
