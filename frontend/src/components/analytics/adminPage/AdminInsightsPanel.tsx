'use client';

import type { LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  A_EASE,
  A_ITEM,
  A_META,
  A_NUM,
  ToneChip,
  TONE,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import {
  ADMIN_DENSE_PANEL,
  ADMIN_DENSE_PANEL_TITLE,
  ADMIN_MICRO_LABEL,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import type { AdminSectionInsight } from '@/lib/analytics/adminSectionInsights';
import { cn } from '@/lib/utils';

const STATUS_LABEL: Record<AnalyticsTone, string> = {
  green: 'On track',
  amber: 'Action needed',
  red: 'Urgent',
  info: 'Insight',
  neutral: 'Briefing',
};

/** Collapse API/builder copy into a short, glanceable action. */
function shortenAction(raw: string, max = 56): string {
  let s = raw
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const colon = s.indexOf(':');
  if (colon > 0 && colon < 40) {
    const head = s.slice(0, colon).trim();
    const tail = s
      .slice(colon + 1)
      .split(/[.;—–]/)[0]
      ?.trim();
    if (tail && tail.length <= 32) {
      s = `${head}: ${tail}`;
    } else if (tail) {
      s = `${head}: ${tail.slice(0, 32).replace(/\s+\S*$/, '').trim()}`;
    } else {
      s = head;
    }
  }

  if (s.length <= max) return s;
  return `${s.slice(0, max - 1).replace(/\s+\S*$/, '').trim()}…`;
}

type Props = {
  insight: AdminSectionInsight;
  icon?: LucideIcon;
  className?: string;
  /** @deprecated Kept for call-site compatibility. */
  compact?: boolean;
};

export function AdminInsightsPanel({
  insight,
  className,
}: Props) {
  const highlights = insight.highlights.slice(0, 4);
  const actions = insight.actions.slice(0, 3).map((a) => shortenAction(a));
  const statusLabel = STATUS_LABEL[insight.tone];

  return (
    <motion.section
      variants={A_ITEM}
      initial="hidden"
      animate="show"
      aria-label="Section insights"
      className={cn(ADMIN_DENSE_PANEL, className)}
    >
      {/* Row 1 — status + headline | KPIs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
        <div className="min-w-0 flex-1 space-y-2">
          <ToneChip tone={insight.tone}>{statusLabel}</ToneChip>
          <h2 className={cn(ADMIN_DENSE_PANEL_TITLE, 'max-w-[54ch] leading-[1.35]')}>
            {insight.headline}
          </h2>
          {insight.summary ? (
            <p className={cn('max-w-[58ch]', A_META)}>{insight.summary}</p>
          ) : null}
        </div>

        {highlights.length > 0 ? (
          <dl
            className={cn(
              'grid shrink-0 gap-px overflow-hidden rounded-[12px]',
              'border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))]',
              'bg-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))]',
              highlights.length === 1 && 'grid-cols-1',
              highlights.length === 2 && 'grid-cols-2',
              highlights.length === 3 && 'grid-cols-3',
              highlights.length >= 4 && 'grid-cols-2 sm:grid-cols-4',
            )}
          >
            {highlights.map((h) => (
              <div
                key={h.label}
                className="min-w-[5.5rem] bg-[color:var(--s3)] px-3.5 py-3 sm:min-w-[6.25rem] sm:px-4"
              >
                <dt className={ADMIN_MICRO_LABEL}>{h.label}</dt>
                <dd
                  className={cn(
                    'mt-1.5 text-[20px] leading-none sm:text-[22px]',
                    A_NUM,
                    h.tone ? TONE[h.tone].fg : undefined,
                  )}
                >
                  {h.value}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>

      {/* Row 2 — recommended actions */}
      {actions.length > 0 ? (
        <ul className="mt-5 space-y-2.5">
          {actions.map((action, i) => (
            <motion.li
              key={`${i}-${action}`}
              title={insight.actions[i]}
              initial={{ opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.25,
                delay: 0.04 + i * 0.03,
                ease: A_EASE,
              }}
              className="flex items-start gap-3"
            >
              <span
                className={cn(
                  'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                  'text-[11px] font-semibold',
                  i === 0
                    ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
                    : 'bg-[color:var(--bt)] text-[color:var(--blue)]',
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              <p
                className={cn(
                  'min-w-0 text-[13px] leading-snug',
                  i === 0
                    ? 'font-semibold text-[color:var(--t1)]'
                    : 'font-medium text-[color:var(--t2)]',
                )}
              >
                {action}
              </p>
            </motion.li>
          ))}
        </ul>
      ) : null}
    </motion.section>
  );
}
