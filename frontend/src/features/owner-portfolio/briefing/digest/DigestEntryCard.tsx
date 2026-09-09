'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen,
  ChevronDown,
  DollarSign,
  UserMinus,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { KpiSparkline } from '@/components/ui/kpi-sparkline';
import type { BriefingEntry, DigestAction } from '../api';
import {
  formatExactDate,
  formatMetricValue,
  formatRelativeTime,
  topicMeta,
} from '../shared';

function TopicIcon({ topic }: { topic: string }) {
  const meta = topicMeta(topic);
  const Icon =
    topic === 'revenue'
      ? DollarSign
      : topic === 'training'
        ? BookOpen
        : topic === 'turnover'
          ? UserMinus
          : Users;
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)]',
        meta.iconBg,
        meta.iconFg,
      )}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

export function DigestEntryCard({
  entry,
  onAct,
  pending,
}: {
  entry: BriefingEntry;
  onAct: (action: DigestAction) => void;
  pending?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const unread = entry.read_status === 'unread';
  const primary = entry.suggested_actions.find((a) => a.action_type === 'primary');
  const metric = entry.supporting_metric;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn(
        'relative rounded-[6px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
        unread && 'bg-[color:var(--s1)]',
      )}
    >
      {unread ? (
        <span
          className="absolute left-0 top-4 bottom-4 w-1 rounded-r-full bg-[color:var(--blue)]"
          aria-hidden
        />
      ) : null}

      <div className="flex gap-3 px-4 py-4 sm:px-5">
        <TopicIcon topic={entry.topic_category} />

        <div className="min-w-0 flex-1">
          <button
            type="button"
            className="w-full text-left"
            onClick={() => {
              setExpanded((v) => !v);
              if (unread) onAct('mark_read');
            }}
            aria-expanded={expanded}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3
                className={cn(
                  'text-[14px] leading-snug text-[color:var(--t1)]',
                  unread ? 'font-bold' : 'font-semibold',
                )}
              >
                {entry.headline}
              </h3>
              <time
                className="shrink-0 text-[11px] text-[color:var(--t3)]"
                dateTime={entry.timestamp}
                title={formatExactDate(entry.timestamp)}
              >
                {formatRelativeTime(entry.timestamp)}
              </time>
            </div>
            <p className="mt-1 text-[13px] leading-snug text-[color:var(--t2)]">
              {entry.detail_line}
            </p>

            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-baseline gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] px-2.5 py-1">
                <span className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[color:var(--t3)]">
                  {metric.label}
                </span>
                <span className="text-[13px] font-bold tabular-nums text-[color:var(--t1)]">
                  {formatMetricValue(metric.value, metric.format)}
                </span>
              </div>
              {metric.sparkline && metric.sparkline.length >= 2 ? (
                <div className="h-7 w-24 text-[color:var(--blue)]">
                  <KpiSparkline values={metric.sparkline} className="h-7" />
                </div>
              ) : null}
              <ChevronDown
                className={cn(
                  'ml-auto size-4 text-[color:var(--t3)] transition-transform',
                  expanded && 'rotate-180',
                )}
                aria-hidden
              />
            </div>
          </button>

          <AnimatePresence initial={false}>
            {expanded ? (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-2 border-t border-[color:var(--line2)] pt-3">
                  <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
                    <span className="font-semibold text-[color:var(--t1)]">
                      Why you&apos;re seeing this:{' '}
                    </span>
                    {entry.trigger_explanation}
                  </p>
                  {entry.source_object_ref ? (
                    <dl className="grid gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s2)] p-3 text-[12px]">
                      {Object.entries(entry.source_object_ref).map(([k, v]) => (
                        <div key={k} className="flex flex-wrap gap-x-2">
                          <dt className="font-semibold text-[color:var(--t3)]">{k}</dt>
                          <dd className="text-[color:var(--t2)]">
                            {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {primary ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => onAct('primary')}
                className="inline-flex items-center rounded-[6px] bg-[color:var(--blue)] px-3 py-1.5 text-[12px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {primary.label}
              </button>
            ) : null}
            <button
              type="button"
              disabled={pending}
              onClick={() => onAct('snooze')}
              className="rounded-[6px] border border-[color:var(--line2)] bg-transparent px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)] disabled:opacity-60"
            >
              Snooze 7 days
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onAct('mark_reviewed')}
              className="rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t2)] hover:text-[color:var(--t1)] disabled:opacity-60"
            >
              Mark Reviewed
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onAct('dismiss')}
              className="rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium text-[color:var(--t3)] hover:text-[color:var(--t2)] disabled:opacity-60"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
