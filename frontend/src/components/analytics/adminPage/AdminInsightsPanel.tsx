'use client';

import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Lightbulb,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  A_EASE,
  A_ITEM,
  IconWell,
  TONE,
  type AnalyticsTone,
} from '@/components/analytics/analyticsUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import type { AdminSectionInsight } from '@/lib/analytics/adminSectionInsights';
import { cn } from '@/lib/utils';

const TONE_SHELL: Record<AnalyticsTone, string> = {
  green: WORKSPACE_KPI_ICON_SHELL.emerald,
  amber: WORKSPACE_KPI_ICON_SHELL.amber,
  red: WORKSPACE_KPI_ICON_SHELL.orange,
  info: WORKSPACE_KPI_ICON_SHELL.sky,
  neutral: WORKSPACE_KPI_ICON_SHELL.neutral,
};

const TONE_STATUS: Record<
  AnalyticsTone,
  { label: string; icon: LucideIcon }
> = {
  green: { label: 'On track', icon: CheckCircle2 },
  amber: { label: 'Needs attention', icon: AlertTriangle },
  red: { label: 'Urgent', icon: AlertTriangle },
  info: { label: 'Insight', icon: Info },
  neutral: { label: 'Briefing', icon: Sparkles },
};

type Props = {
  insight: AdminSectionInsight;
  icon?: LucideIcon;
  className?: string;
  /** @deprecated Kept for call-site compatibility. */
  compact?: boolean;
};

export function AdminInsightsPanel({
  insight,
  icon,
  className,
}: Props) {
  const status = TONE_STATUS[insight.tone];
  const StatusIcon = status.icon;
  const HeaderIcon = icon ?? Lightbulb;
  const highlights = insight.highlights.slice(0, 4);
  const actions = insight.actions.slice(0, 3);

  return (
    <motion.section
      variants={A_ITEM}
      initial="hidden"
      animate="show"
      aria-label="Section insights"
      className={cn(
        ENTERPRISE_SURFACE_STATIC,
        'relative overflow-hidden',
        className,
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          background: `linear-gradient(105deg, color-mix(in oklab, ${TONE[insight.tone].svg} 10%, transparent) 0%, transparent 42%)`,
        }}
      />

      <div className="relative flex flex-col gap-6 p-5 sm:gap-7 sm:p-6">
        {/* Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
          <div className="flex min-w-0 gap-3.5">
            <IconWell
              icon={HeaderIcon}
              shell={TONE_SHELL[insight.tone]}
              className="mt-0.5"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                  Executive briefing
                </p>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1',
                    'text-[11px] font-semibold leading-none',
                    TONE[insight.tone].chip,
                  )}
                >
                  <StatusIcon className="size-3" strokeWidth={2.5} aria-hidden />
                  {status.label}
                </span>
              </div>

              <h2 className="mt-2.5 text-[clamp(1.05rem,1.6vw,1.25rem)] font-semibold leading-[1.3] tracking-[-0.03em] text-[color:var(--t1)]">
                {insight.headline}
              </h2>
              <p className="mt-2 max-w-[64ch] text-[13px] leading-[1.6] text-[color:color-mix(in_oklab,var(--t1)_78%,var(--t2))]">
                {insight.summary}
              </p>
            </div>
          </div>

          {/* Metric strip — editorial, not mini-cards */}
          {highlights.length > 0 ? (
            <div
              className={cn(
                'grid w-full shrink-0 gap-px overflow-hidden rounded-[12px]',
                'border border-[color:var(--line2)] bg-[color:var(--line2)]',
                'sm:max-w-none lg:w-auto lg:min-w-[min(100%,28rem)]',
                highlights.length === 1 && 'grid-cols-1',
                highlights.length === 2 && 'grid-cols-2',
                highlights.length === 3 && 'grid-cols-3',
                highlights.length >= 4 && 'grid-cols-2 sm:grid-cols-4',
              )}
            >
              {highlights.map((h, i) => (
                <motion.div
                  key={h.label}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: 0.06 + i * 0.04,
                    ease: A_EASE,
                  }}
                  className="bg-[color:var(--s3)] px-3.5 py-3.5 sm:px-4 sm:py-4"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
                    {h.label}
                  </p>
                  <p
                    className={cn(
                      'mt-1.5 text-[18px] font-semibold leading-none tracking-[-0.035em] tabular-nums',
                      h.tone ? TONE[h.tone].fg : 'text-[color:var(--t1)]',
                    )}
                  >
                    {h.value}
                  </p>
                </motion.div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Priority actions */}
        {actions.length > 0 ? (
          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
                Do next
              </p>
              <p className="text-[11px] tabular-nums text-[color:var(--t3)]">
                {actions.length} priorit{actions.length === 1 ? 'y' : 'ies'}
              </p>
            </div>
            <ol className="space-y-2">
              {actions.map((action, i) => (
                <motion.li
                  key={action}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{
                    duration: 0.35,
                    delay: 0.12 + i * 0.05,
                    ease: A_EASE,
                  }}
                  className={cn(
                    'flex items-start gap-3.5 rounded-[12px] border border-[color:var(--line2)]',
                    'bg-[color:var(--s2)]/40 px-3.5 py-3 sm:px-4 sm:py-3.5',
                    'transition-colors hover:bg-[color:var(--s2)]/65',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md',
                      'text-[11px] font-bold tabular-nums tracking-tight',
                      TONE[insight.tone].chip,
                    )}
                    aria-hidden
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 pt-0.5 text-[13px] font-medium leading-[1.5] tracking-[-0.01em] text-[color:var(--t1)]">
                    {action}
                  </span>
                </motion.li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
    </motion.section>
  );
}
