'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KpiSparkline } from '@/components/ui/kpi-sparkline';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { ownerPanelFriendlyText } from '@/features/owner-portfolio/ownerPanelShort';
import { cn } from '@/lib/utils';
import type { BriefingEntry, DigestAction } from '../api';
import {
  BTN_GHOST,
  BTN_OUTLINE,
  BTN_PRIMARY,
  formatExactDate,
  formatMetricValue,
  formatRelativeTime,
  topicMeta,
} from '../shared';

function humanizeKey(key: string): string {
  return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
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
  const topic = topicMeta(entry.topic_category);
  const TopicIcon = topic.icon;
  const sourceEntries = entry.source_object_ref
    ? Object.entries(entry.source_object_ref).filter(
        ([, v]) => v !== null && v !== undefined && v !== '',
      )
    : [];

  return (
    <article
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'group relative px-5 py-5 transition-colors sm:px-6',
        !unread && 'hover:border-[color:rgba(255,255,255,0.12)]',
      )}
    >
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
            topic.iconShell,
          )}
          aria-hidden
        >
          <TopicIcon className="size-4" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sn-sm text-[color:var(--t2)]">
            <span className="font-semibold text-[color:var(--t1)]">{entry.store_name}</span>
            <span className="text-[color:var(--t3)]" aria-hidden>·</span>
            <span>{topic.label}</span>
            <time
              className="ml-auto shrink-0 tabular-nums"
              dateTime={entry.timestamp}
              title={formatExactDate(entry.timestamp)}
            >
              {formatRelativeTime(entry.timestamp)}
            </time>
          </div>

          <h3
            className={cn(
              'mt-1.5 text-sn-base leading-snug tracking-[-0.015em] text-[color:var(--t1)]',
              unread ? 'font-semibold' : 'font-medium',
            )}
          >
            {ownerPanelFriendlyText(entry.headline)}
          </h3>
          <p className="mt-1 max-w-3xl text-sn-sm leading-relaxed text-[color:var(--t1)]/75">
            {ownerPanelFriendlyText(entry.detail_line)}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sn-sm">
            <p className="text-[color:var(--t2)]">
              {metric.label}
              <span className="mx-1.5 text-[color:var(--t3)]">·</span>
              <span className="font-semibold tabular-nums text-[color:var(--t1)]">
                {formatMetricValue(metric.value, metric.format)}
              </span>
            </p>
            {metric.sparkline && metric.sparkline.length >= 2 ? (
              <div className="h-5 w-16 text-[color:var(--t2)] opacity-80">
                <KpiSparkline values={metric.sparkline} className="h-5" />
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="mt-3 inline-flex items-center gap-1 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            onClick={() => {
              setExpanded((v) => !v);
              if (unread) onAct('mark_read');
            }}
            aria-expanded={expanded}
          >
            Why this surfaced
            <ChevronDown
              className={cn('size-3.5 transition-transform', expanded && 'rotate-180')}
              aria-hidden
            />
          </button>

          <AnimatePresence initial={false}>
            {expanded ? (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="overflow-hidden"
              >
                <div className="mt-2 space-y-2">
                  <p className="text-sn-sm leading-relaxed text-[color:var(--t1)]/85">
                    {entry.trigger_explanation}
                  </p>
                  {sourceEntries.length > 0 ? (
                    <dl className="grid gap-1 text-sn-sm">
                      {sourceEntries.map(([k, v]) => (
                        <div key={k} className="flex flex-wrap gap-x-2">
                          <dt className="text-[color:var(--t2)]">{humanizeKey(k)}</dt>
                          <dd className="text-[color:var(--t1)]/85">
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

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {primary ? (
              <Button
                type="button"
                size="sm"
                disabled={pending}
                onClick={() => onAct('primary')}
                className={BTN_PRIMARY}
              >
                {primary.label}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => onAct('snooze')}
              className={BTN_OUTLINE}
            >
              Snooze 7d
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => onAct('mark_reviewed')}
              className={BTN_GHOST}
            >
              Reviewed
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => onAct('dismiss')}
              className={BTN_GHOST}
            >
              Dismiss
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}
