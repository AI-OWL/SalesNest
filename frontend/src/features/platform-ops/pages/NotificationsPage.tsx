'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { OpsPageFrame } from '@/features/platform-ops/components/OpsPageFrame';
import { OpsQueryState } from '@/features/platform-ops/components/OpsQueryState';
import {
  fetchPlatformNotifications,
  markPlatformNotificationRead,
} from '@/features/platform-ops/api/services';
import { useOpsQuery } from '@/features/platform-ops/hooks/useOpsQuery';
import { ActivityNoticeCard, formatActivityAgo } from '@/components/ui/activity-notice-card';
import { severityActivityVisual } from '@/lib/notifications/activityVisual';
import { dismissOpsNotification, readDismissedOpsNotifications } from '@/lib/notifications/opsDismiss';

const PAGE_SIZE = 6;

export function PlatformOpsNotificationsPage() {
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [hidden, setHidden] = useState<Set<string>>(() => readDismissedOpsNotifications());
  const query = useOpsQuery({
    queryKey: ['platform-ops', 'notifications'],
    queryFn: () => fetchPlatformNotifications(100),
  });

  const items = useMemo(
    () => (query.data?.items ?? []).filter((item) => !hidden.has(item.id)),
    [hidden, query.data?.items],
  );
  const pageItems = items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  useEffect(() => {
    const last = Math.max(1, Math.ceil(items.length / PAGE_SIZE) || 1);
    if (page > last) setPage(last);
  }, [items.length, page]);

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
        hasData={query.data != null}
        isEmpty={false}
        emptyMessage="No notifications."
        onRetry={() => void query.refetch()}
        isFetching={query.isFetching}
      >
        <ActivityNoticeCard
          hideHeader
          className="min-h-[22rem]"
          pageSize={PAGE_SIZE}
          page={page}
          totalItems={items.length}
          onPageChange={setPage}
          serverPaged
          emptyTitle="All clear"
          emptySubtitle="No platform alerts right now."
          onDelete={async (id) => {
            await markPlatformNotificationRead(id);
            dismissOpsNotification(id);
            setHidden((current) => new Set(current).add(id));
          }}
          items={pageItems.map((item) => {
            const visual = severityActivityVisual(item.severity);
            return {
              id: item.id,
              title: item.title,
              subtitle: item.body,
              meta: formatActivityAgo(item.created_at),
              tone: visual.tone,
              icon: visual.icon,
              unread: item.status === 'unread',
              onSelect: () => {
                if (item.status === 'unread') void markPlatformNotificationRead(item.id);
                if (item.href) router.push(item.href);
              },
            };
          })}
        />
      </OpsQueryState>
    </OpsPageFrame>
  );
}
