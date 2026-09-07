'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ClipboardList,
  MicOff,
  Moon,
  TrendingDown,
} from 'lucide-react';
import {
  AdminPill,
  AdminSurfacePanel,
} from '@/components/analytics/adminPage/adminAnalyticsShared';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { A_FOCUS } from '@/components/analytics/analyticsUi';
import type { VoiceHubGap } from '@/lib/analytics/voiceAnalyticsDerived';
import { cn } from '@/lib/utils';

const ICONS: Record<string, typeof AlertTriangle> = {
  needs_coaching: AlertTriangle,
  declining: TrendingDown,
  stale: Moon,
  abandon: ArrowDownRight,
  text_heavy: MicOff,
  weak_skill: AlertTriangle,
  not_started: ClipboardList,
  unscored: ClipboardList,
};

type Props = {
  gaps: VoiceHubGap[];
  onGapClick?: (gap: VoiceHubGap) => void;
  onOpenCoaching?: () => void;
};

export function VoiceTrainingHubInsightsPanel({ gaps, onGapClick, onOpenCoaching }: Props) {
  if (gaps.length === 0) {
    return (
      <AdminSurfacePanel
        icon={AlertTriangle}
        iconShell={WORKSPACE_KPI_ICON_SHELL.emerald}
        title="Training hub health"
        subtitle="No critical gaps in this period — keep volume and scoring up."
      >
        <p className="rounded-[12px] border border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))] bg-[color:var(--s2)]/30 px-4 py-5 text-[13px] text-[color:var(--t2)]">
          Reps are practicing, finishing, and scoring at healthy levels. Use the roster below to spot
          individual skill gaps early.
        </p>
      </AdminSurfacePanel>
    );
  }

  const critical = gaps.filter((g) => g.severity === 'critical').length;

  return (
    <AdminSurfacePanel
      icon={AlertTriangle}
      iconShell={
        critical > 0 ? WORKSPACE_KPI_ICON_SHELL.orange : WORKSPACE_KPI_ICON_SHELL.violet
      }
      title="What they’re lacking"
      subtitle="Admin signals from Training Hub — tap a gap to focus the roster."
      action={
        onOpenCoaching ? (
          <button
            type="button"
            onClick={onOpenCoaching}
            className="text-[12px] font-semibold text-[color:var(--blue)] hover:underline"
          >
            Open coaching
          </button>
        ) : null
      }
    >
      <ul className="space-y-2">
        {gaps.map((gap) => {
          const Icon = ICONS[gap.id] ?? AlertTriangle;
          const tone =
            gap.severity === 'critical' ? 'red' : gap.severity === 'watch' ? 'amber' : 'neutral';
          return (
            <li key={gap.id}>
              <button
                type="button"
                onClick={() => onGapClick?.(gap)}
                className={cn(
                  'flex w-full items-start gap-3 rounded-[12px] border px-3.5 py-3 text-left transition-colors',
                  'border-[color:color-mix(in_oklab,var(--t3)_32%,var(--s3))]',
                  'bg-[color:var(--s2)]/30 hover:bg-[color:var(--s2)]/55',
                  A_FOCUS,
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-[10px]',
                    tone === 'red' && 'bg-[color:var(--rt)] text-[color:var(--r)]',
                    tone === 'amber' && 'bg-[color:var(--at)] text-[color:var(--a)]',
                    tone === 'neutral' && 'bg-[color:var(--s3)] text-[color:var(--t2)]',
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{gap.title}</p>
                    <AdminPill tone={tone}>{gap.count}</AdminPill>
                  </div>
                  <p className="mt-1 text-[12px] leading-snug text-[color:var(--t2)]">{gap.detail}</p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </AdminSurfacePanel>
  );
}
