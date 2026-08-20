'use client';

import { ArrowRight, Lightbulb, type LucideIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  A_ITEM,
  IconWell,
  ToneChip,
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

type Props = {
  insight: AdminSectionInsight;
  icon?: LucideIcon;
  className?: string;
};

export function AdminInsightsPanel({ insight, icon: Icon = Lightbulb, className }: Props) {
  return (
    <motion.section
      variants={A_ITEM}
      initial="hidden"
      animate="show"
      aria-label="Section insights"
      className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-hidden', className)}
    >
      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-8">
          <div className="flex min-w-0 gap-3.5">
            <IconWell icon={Icon} shell={TONE_SHELL[insight.tone]} className="mt-0.5" />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
                Insights
              </p>
              <p className="mt-1.5 text-[16px] font-semibold leading-snug tracking-[-0.025em] text-[color:var(--t1)]">
                {insight.headline}
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--t2)]">{insight.summary}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:shrink-0 lg:gap-3">
            {insight.highlights.map((h) => (
              <div
                key={h.label}
                className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-3 py-2.5"
              >
                <p className="text-[10px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
                  {h.label}
                </p>
                <p className="mt-1 text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-[color:var(--t1)]">
                  {h.tone ? (
                    <ToneChip tone={h.tone} className="text-[13px]">
                      {h.value}
                    </ToneChip>
                  ) : (
                    h.value
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>

        {insight.actions.length > 0 ? (
          <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]/30 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
              Recommended actions
            </p>
            <ul className="mt-2.5 space-y-2">
              {insight.actions.map((action) => (
                <li
                  key={action}
                  className="flex items-start gap-2 text-[13px] leading-relaxed text-[color:var(--t1)]"
                >
                  <ArrowRight
                    className="mt-0.5 size-3.5 shrink-0 text-[color:var(--blue)]"
                    aria-hidden
                  />
                  {action}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </motion.section>
  );
}
