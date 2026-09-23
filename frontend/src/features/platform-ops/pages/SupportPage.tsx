'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchSupportOverview, fetchSupportTickets } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

export function PlatformOpsSupportPage() {
  const overviewQuery = useOpsQuery({
    queryKey: ['platform-ops', 'support', 'overview'],
    queryFn: fetchSupportOverview,
  });

  const ticketsQuery = useOpsQuery({
    queryKey: ['platform-ops', 'support', 'tickets', { page: 1 }],
    queryFn: () => fetchSupportTickets(1, 50),
  });

  const overview = overviewQuery.data;
  const items = ticketsQuery.data?.items ?? [];
  const hasData = Boolean(overview) || items.length > 0;
  const loading = overviewQuery.isLoading && ticketsQuery.isLoading;
  const isError = overviewQuery.isError && ticketsQuery.isError;
  const error = overviewQuery.error ?? ticketsQuery.error;

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Support"
      description="Open tickets, SLA breaches, and customer issues."
    >
      <OpsQueryState
        isLoading={loading}
        isError={isError}
        error={error}
        hasData={hasData}
        isEmpty={!loading && !hasData}
        onRetry={() => {
          void overviewQuery.refetch();
          void ticketsQuery.refetch();
        }}
        isFetching={overviewQuery.isFetching || ticketsQuery.isFetching}
      >
        {overview ? (
          <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Open" value={String(overview.open_tickets)} />
            <Stat
              label="Urgent"
              value={String(overview.by_priority?.urgent ?? overview.by_priority?.high ?? 0)}
            />
            <Stat label="SLA breached" value={String(overview.sla_breached)} />
            <Stat
              label="Avg first response (h)"
              value={
                overview.avg_first_response_hours != null
                  ? overview.avg_first_response_hours.toFixed(1)
                  : '—'
              }
            />
          </div>
        ) : null}

        <Table containerClassName="rounded-xl border border-[color:var(--line)]">
          <TableHeader>
            <TableRow>
              <TableHead>Subject</TableHead>
              <TableHead>Organization</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Opened</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((ticket) => (
              <TableRow key={ticket.ticket_id}>
                <TableCell className="font-medium">{ticket.subject}</TableCell>
                <TableCell>{ticket.organization_name ?? '—'}</TableCell>
                <TableCell className="capitalize">{ticket.status.replace(/_/g, ' ')}</TableCell>
                <TableCell className="capitalize">{ticket.priority}</TableCell>
                <TableCell className="text-[color:var(--t2)]">
                  {new Date(ticket.created_at).toLocaleString()}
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
