'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { actionReport, adminReports, dismissReport, type ReportStatus } from '@/features/deal-feed/api';
import { formatFloorTime } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

const STATUSES: ReportStatus[] = ['pending', 'actioned', 'reviewed'];

/** salesnest-admin only (route guard + server 403). Removal is a soft delete with who/when kept on the row. */
export function PlatformOpsContentReportsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ReportStatus>('pending');
  const [error, setError] = useState<string | null>(null);
  const reports = useQuery({
    queryKey: ['platform-ops', 'flock-reports', status],
    queryFn: () => adminReports(status),
  });
  const decide = useMutation({
    mutationFn: ({ id, remove }: { id: string; remove: boolean }) => (remove ? actionReport(id) : dismissReport(id)),
    onMutate: () => setError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['platform-ops', 'flock-reports'] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    },
    onError: (err: Error) => setError(err.message),
  });
  const items = reports.data?.reports ?? [];

  return (
    <OpsPageFrame overline="Platform ops" title={flockCopy.reportsTitle} description={flockCopy.reportHint}>
      <div className="mx-5 mt-4 flex gap-2 sm:mx-8" role="tablist">
        {STATUSES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={status === item}
            className={cn(
              'rounded-full border px-3 py-1.5 text-sm',
              status === item
                ? 'border-[color:var(--blue)] text-[color:var(--t1)]'
                : 'border-[color:var(--line)] text-[color:var(--t2)]',
            )}
            onClick={() => setStatus(item)}
          >
            {flockCopy.reportsStatus[item]}
          </button>
        ))}
      </div>
      {error ? (
        <p role="alert" className="mx-5 mt-3 text-sm text-[color:var(--t1)] sm:mx-8">
          {error}
        </p>
      ) : null}
      <OpsQueryState
        isLoading={reports.isLoading}
        isError={reports.isError}
        error={reports.error}
        hasData={items.length > 0}
        isEmpty={reports.isSuccess && items.length === 0}
        emptyMessage={flockCopy.reportsEmpty}
        onRetry={() => void reports.refetch()}
        isFetching={reports.isFetching}
      >
        <ul className="mx-5 my-6 flex flex-col gap-4 sm:mx-8">
          {items.map((report) => {
            const busy = decide.isPending && decide.variables?.id === report.id;
            return (
              <li key={report.id} className="rounded-xl border border-[color:var(--line)] bg-[color:var(--s2)] p-4">
                <p className="text-xs text-[color:var(--t3)]">
                  {flockCopy.reportsTarget[report.target_type]} · {formatFloorTime(report.created_at)} ·{' '}
                  {flockCopy.reportsStatus[report.status]}
                </p>
                <p className="mt-1 text-sm text-[color:var(--t2)]">
                  {flockCopy.reportsBy(report.reporter_name, report.author_name, report.dealership_name)}
                </p>
                <p className="mt-3 text-sm font-medium text-[color:var(--t1)]">{report.reason}</p>
                <blockquote className="mt-3 whitespace-pre-wrap border-l-2 border-[color:var(--line)] pl-3 text-sm text-[color:var(--t2)]">
                  {report.content_removed ? flockCopy.reportsRemoved : report.text}
                </blockquote>
                {report.status === 'pending' ? (
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className="inline-flex items-center rounded-full border border-[color:var(--sn-danger-border)] bg-[color:var(--sn-danger-soft)] px-4 py-1.5 text-sm font-semibold text-[color:var(--t1)] disabled:opacity-60"
                      onClick={() => {
                        if (window.confirm(flockCopy.reportsRemoveConfirm)) decide.mutate({ id: report.id, remove: true });
                      }}
                    >
                      {busy && decide.variables?.remove ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
                      {flockCopy.reportsRemove}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded-full border border-[color:var(--line)] px-4 py-1.5 text-sm text-[color:var(--t1)] disabled:opacity-60"
                      onClick={() => decide.mutate({ id: report.id, remove: false })}
                    >
                      {flockCopy.reportsDismiss}
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </OpsQueryState>
    </OpsPageFrame>
  );
}
