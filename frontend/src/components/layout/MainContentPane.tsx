'use client';

import { useCallback, useEffect, useState } from 'react';
import { PageTransition } from '@/components/layout/PageTransition';
import { NotificationBellButton, NotificationDrawer } from '@/components/layout/NotificationDrawer';
import { api } from '@/lib/api/authFetch';

/**
 * Main column: top bar (notifications) + stable background + route transition.
 */
export function MainContentPane({ children }: { children: React.ReactNode }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (typeof document !== 'undefined' && document.hidden) return;
    const { data } = await api.get<{ count: number }>('/api/notifications/unread-count');
    if (data && typeof data.count === 'number') setUnread(data.count);
  }, []);

  useEffect(() => {
    const kickoff = window.setTimeout(() => {
      void refreshUnread();
    }, 1500);
    const t = setInterval(refreshUnread, 60_000);
    return () => {
      window.clearTimeout(kickoff);
      clearInterval(t);
    };
  }, [refreshUnread]);

  return (
    <main className="sn-main-content flex-1 flex flex-col overflow-hidden bg-background min-w-0 min-h-screen">
      <div className="shrink-0 z-40 flex justify-end items-center gap-2 px-4 py-2 border-b border-border/60 bg-background/90 backdrop-blur-md">
        <NotificationBellButton onOpen={() => setDrawerOpen(true)} count={unread} />
      </div>
      <NotificationDrawer
        open={drawerOpen}
        onClose={() => {
          setDrawerOpen(false);
          refreshUnread();
        }}
        onCountChange={setUnread}
      />
      <div className="flex-1 overflow-y-auto min-h-0">
        <PageTransition>{children}</PageTransition>
      </div>
    </main>
  );
}
