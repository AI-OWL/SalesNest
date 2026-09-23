'use client';

import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import { fetchPlatformNotifications } from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';

export function PlatformOpsNotificationsPage() {
  const query = useOpsQuery({
    queryKey: ['platform-ops', 'notifications'],
    queryFn: fetchPlatformNotifications,
  });

  const items = query.data?.items ?? [];

  return (
    <OpsPageFrame
      overline="Platform ops"
      title="Notifications"
      description="Operator alerts and platform announcements."
    >
      <OpsQueryState
        isLoading={query.isLoading}
        isError={query.isError}
        error={query.error}
        hasData={items.length > 0}
        isEmpty={!query.isLoading && items.length === 0}
        emptyMessage="No notifications."
        onRetry={() => void query.refetch()}
        isFetching={query.isFetching}
      >
        <Table containerClassName="rounded-xl border border-[color:var(--line)]">
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Read</TableHead>
              <TableHead>Created</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((n) => (
              <TableRow key={n.id}>
                <TableCell>
                  <div className="font-medium">{n.title}</div>
                  <div className="text-sm text-[color:var(--t2)]">{n.body}</div>
                </TableCell>
                <TableCell className="capitalize">{n.severity}</TableCell>
                <TableCell className="capitalize">{n.status}</TableCell>
                <TableCell className="text-[color:var(--t2)]">
                  {new Date(n.created_at).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </OpsQueryState>
    </OpsPageFrame>
  );
}
