'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/api/authFetch';

/** Shared unread badge for sidebar account menu and settings in-app nav. */
export function useUnreadNotificationCount() {
  const pathname = usePathname();
  const [count, setCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const { data } = await api.get<{ count: number }>('/api/notifications/unread-count');
      if (data && typeof data.count === 'number') setCount(data.count);
    } catch {
      /* silent */
    }
  }, []);

  useEffect(() => {
    void fetchUnreadCount();
    const interval = setInterval(() => void fetchUnreadCount(), 60_000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (pathname === '/notifications') setCount(0);
  }, [pathname]);

  return count;
}
