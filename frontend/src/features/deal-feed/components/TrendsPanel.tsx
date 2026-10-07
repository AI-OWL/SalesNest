'use client';

import { Building2, Globe, Hash } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchTrends } from '@/features/deal-feed/api';
import { hubHref } from '@/features/deal-feed/model';
import { RailPanel, RailRow } from '@/features/deal-feed/components/RailPanel';
import { flockCopy } from '@/lib/wording/flock';

export const TRENDS_WINDOW_HOURS = 48;

/** Live from the server. Counts only Drops on dealers the viewer can read.
 *  Shows nothing until something trends, so the rail never fills with empty panels. */
export function TrendsPanel() {
  const trends = useQuery({
    queryKey: ['flock', 'trends', TRENDS_WINDOW_HOURS],
    queryFn: () => fetchTrends(TRENDS_WINDOW_HOURS),
    staleTime: 60_000,
  });
  const items = (trends.data?.trends ?? []).slice(0, 5);
  const topics = (trends.data?.topics ?? []).slice(0, 5);
  if (!items.length && !topics.length) return null;

  return (
    <RailPanel title={flockCopy.trendsTitle}>
      <ol>
        {items.map((trend) => (
          <RailRow
            key={`${trend.entity_type}:${trend.entity_id}`}
            href={hubHref(trend.entity_type, trend.entity_id)}
            icon={trend.entity_type === 'company' ? <Building2 className="size-3.5" aria-hidden /> : <Globe className="size-3.5" aria-hidden />}
            meta={`${flockCopy.entityTypes[trend.entity_type]} · ${flockCopy.trendingLabel}`}
            title={trend.entity_id}
            sub={flockCopy.mentions(trend.mention_count)}
            capitalize
          />
        ))}
        {topics.map((topic) => (
          <RailRow
            key={topic.hashtag}
            href={hubHref('hashtag', topic.hashtag)}
            icon={<Hash className="size-3.5" aria-hidden />}
            meta={`${flockCopy.hubLabels.hashtag} · ${flockCopy.trendingLabel}`}
            title={`#${topic.hashtag}`}
            sub={flockCopy.mentions(topic.mention_count)}
          />
        ))}
      </ol>
    </RailPanel>
  );
}
