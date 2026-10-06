'use client';

import { useEffect, useState } from 'react';
import { getAuthToken } from '@/lib/api/authFetch';
import { API_URL, type MediaItem } from '@/features/deal-feed/api';

export function FloorMedia({ item }: { item: MediaItem }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    void (async () => {
      const token = await getAuthToken();
      const absolute = item.url.startsWith('http') ? item.url : `${API_URL}${item.url}`;
      const response = await fetch(absolute, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) return;
      const blob = await response.blob();
      objectUrl = URL.createObjectURL(blob);
      if (!cancelled) setSrc(objectUrl);
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.url]);

  if (!src) return null;
  if (item.type === 'video') {
    return <video src={src} controls className="mt-3 max-h-72 w-full rounded-lg bg-black" />;
  }
  return <img src={src} alt="" className="mt-3 max-h-72 w-full rounded-lg object-cover" />;
}
