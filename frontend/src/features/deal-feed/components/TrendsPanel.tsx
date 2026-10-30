'use client';

import { Building2, Globe, Hash, Newspaper, TrendingUp } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchTrends } from '@/features/deal-feed/api';
import { happeningTopics, hubHref, newsHref, newsLensHref, trendingTerms } from '@/features/deal-feed/model';
import { useRailNews } from '@/features/deal-feed/components/NewsRailPanel';
import { PanelState, RailPanel, RailRow } from '@/features/deal-feed/components/RailPanel';
import { flockCopy } from '@/lib/wording/flock';

export const TRENDS_WINDOW_HOURS = 48;
const HAPPENING_ROWS = 5;
const MAX_TAG_ROWS = 2;
const INDUSTRY_STORIES = 24;

/** X-style "What's happening": names trending across the industry's news (not headlines; those
 *  live in Today's News), with any company, domain, or #topic the floor is tagging on top. */
export function TrendsPanel() {
  const trends = useQuery({
    queryKey: ['flock', 'trends', TRENDS_WINDOW_HOURS],
    queryFn: () => fetchTrends(TRENDS_WINDOW_HOURS),
    staleTime: 60_000,
  });
  const industry = useRailNews('industry', true, INDUSTRY_STORIES);
  const today = useRailNews('all');

  const tagRows = [
    ...(trends.data?.trends ?? []).map((trend) => ({ kind: 'entity' as const, trend })),
    ...(trends.data?.topics ?? []).map((topic) => ({ kind: 'topic' as const, topic })),
  ].slice(0, MAX_TAG_ROWS);
  const stories = industry.data?.items ?? [];
  const subject = industry.data?.subject ?? '';
  const shown = new Set((today.data?.items ?? []).map((item) => `${item.kind}:${item.id}`));
  const room = HAPPENING_ROWS - tagRows.length;
  const terms = trendingTerms(stories, subject, room).map((t) => ({ ...t, key: `term:${t.term}` }));
  const topics = [
    ...terms,
    ...happeningTopics(stories, shown, room)
      .map((t) => ({ term: t.label, count: t.count, lead: t.lead, sources: t.sources, key: `topic:${t.label}` }))
      .filter((t) => !terms.some((term) => term.term.toLowerCase() === t.term.toLowerCase())),
  ].slice(0, room);
  const hasRows = tagRows.length > 0 || topics.length > 0;
  const loading = industry.isLoading && !hasRows;
  const failed = industry.isError && !hasRows;

  return (
    <RailPanel title={flockCopy.happeningTitle} busy={loading} moreHref={newsLensHref('industry')}>
      <PanelState
        loading={loading}
        failed={failed}
        empty={!loading && !failed && !hasRows}
        emptyText={industry.data?.configured === false ? flockCopy.news.notConfigured : flockCopy.happeningEmpty}
        emptyIcon={<Newspaper className="size-4" aria-hidden />}
        onRetry={() => void industry.refetch()}
      />
      {hasRows ? (
        <ol>
          {tagRows.map((row) =>
            row.kind === 'entity' ? (
              <RailRow
                key={`${row.trend.entity_type}:${row.trend.entity_id}`}
                href={hubHref(row.trend.entity_type, row.trend.entity_id)}
                icon={
                  row.trend.entity_type === 'company' ? (
                    <Building2 className="size-3.5" aria-hidden />
                  ) : (
                    <Globe className="size-3.5" aria-hidden />
                  )
                }
                meta={`${flockCopy.entityTypes[row.trend.entity_type]} · ${flockCopy.trendingLabel}`}
                title={row.trend.entity_id}
                sub={flockCopy.mentions(row.trend.mention_count)}
                capitalize
              />
            ) : (
              <RailRow
                key={row.topic.hashtag}
                href={hubHref('hashtag', row.topic.hashtag)}
                icon={<Hash className="size-3.5" aria-hidden />}
                meta={`${flockCopy.hubLabels.hashtag} · ${flockCopy.trendingLabel}`}
                title={`#${row.topic.hashtag}`}
                sub={flockCopy.mentions(row.topic.mention_count)}
              />
            ),
          )}
          {topics.map((topic) => (
            <RailRow
              key={topic.key}
              href={newsHref(topic.lead.kind, topic.lead.id)}
              icon={<TrendingUp className="size-3.5" aria-hidden />}
              meta={flockCopy.trendingIn(subject)}
              title={topic.term}
              sub={flockCopy.topicStories(topic.count, topic.sources.slice(0, 2).join(', '))}
            />
          ))}
        </ol>
      ) : null}
    </RailPanel>
  );
}
