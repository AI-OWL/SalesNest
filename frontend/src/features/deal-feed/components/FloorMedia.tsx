'use client';

import { useEffect, useState } from 'react';
import { getAuthToken } from '@/lib/api/authFetch';
import { API_URL, type MediaItem } from '@/features/deal-feed/api';
import { mediaLayout, sortMedia } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

type MediaState = { status: 'loading' } | { status: 'ready'; src: string } | { status: 'error' };

export function FloorMedia({ item, fill = false }: { item: MediaItem; fill?: boolean }) {
  const [state, setState] = useState<MediaState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    setState({ status: 'loading' });
    void (async () => {
      try {
        const token = await getAuthToken();
        const absolute = item.url.startsWith('http') ? item.url : `${API_URL}${item.url}`;
        const response = await fetch(absolute, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!response.ok) throw new Error(String(response.status));
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setState({ status: 'ready', src: objectUrl });
      } catch {
        if (!cancelled) setState({ status: 'error' });
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.url]);

  const frame = cn(
    'w-full rounded-lg bg-[color:var(--s3)]',
    fill ? 'aspect-square object-cover' : 'max-h-96 object-contain',
  );

  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1">
      {state.status === 'ready' ? (
        item.type === 'video' ? (
          <video src={state.src} controls preload="metadata" className={cn(frame, 'bg-black')} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- signed media URL
          <img src={state.src} alt={item.caption ?? ''} loading="lazy" className={frame} />
        )
      ) : (
        <div
          className={cn(frame, 'flex aspect-video items-center justify-center text-sm text-[color:var(--t3)]')}
          aria-busy={state.status === 'loading'}
        >
          {state.status === 'error' ? flockCopy.loadError : null}
        </div>
      )}
      {item.caption ? (
        <figcaption className="whitespace-pre-wrap text-sm text-[color:var(--t2)]">{item.caption}</figcaption>
      ) : null}
    </figure>
  );
}

export function FloorMediaGrid({ media }: { media: readonly MediaItem[] }) {
  if (!media.length) return null;
  const items = sortMedia(media);
  const layout = mediaLayout(items.length);

  if (layout === 'strip') {
    return (
      <div
        className="-mx-1 flex snap-x snap-mandatory gap-2 overflow-x-auto px-1 pb-2"
        aria-label={flockCopy.moreMedia(items.length)}
      >
        {items.map((item) => (
          <div key={item.url} className="w-[70%] shrink-0 snap-start sm:w-[45%]">
            <FloorMedia item={item} fill />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={cn('grid gap-2', layout === 'single' ? 'grid-cols-1' : 'grid-cols-2')}>
      {items.map((item) => (
        <FloorMedia key={item.url} item={item} fill={layout !== 'single'} />
      ))}
    </div>
  );
}
