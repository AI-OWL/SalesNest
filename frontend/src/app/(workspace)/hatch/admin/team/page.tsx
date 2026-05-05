'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Users } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { RepProgressTable } from '@/features/hatch-admin/components/RepProgressTable';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { cn } from '@/lib/utils';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_STAT_CARD_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';

const TEAM_PANEL = cn('relative z-0 overflow-hidden p-5 md:p-6', HATCH_DEEP_PANEL_CLASS);

function TeamStatCard({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: number | string;
  valueClassName?: string;
}) {
  return (
    <div className={cn('relative overflow-hidden', HATCH_STAT_CARD_CLASSNAME)}>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-3 text-2xl font-bold tabular-nums tracking-tight text-foreground sm:mt-4 sm:text-3xl',
          valueClassName,
        )}
      >
        {value}
      </p>
    </div>
  );
}

export default function TeamProgressPage() {
  const { enhancedDashboard, loading, fetchEnhancedDashboard, initialized } = useHatchAdminStore();

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  if (loading && !enhancedDashboard) {
    return (
      <HatchLeadLibraryPageChrome>
        <HatchFullPageSkeleton page="Program Team" detail="loading roster, enrollments, and progress" />
      </HatchLeadLibraryPageChrome>
    );
  }

  const teamStats = enhancedDashboard?.team_stats;

  return (
    <HatchLeadLibraryPageChrome>
      <div className="space-y-6 sm:space-y-8">
        <HatchPageHeader
          badge="Roster"
          title="Team"
          description="Monitor enrollment and how far each hire has moved through Hatch."
        />

        <div className="rounded-2xl border border-border/70 bg-muted/25 px-4 py-3 text-sm leading-relaxed text-foreground/90 dark:bg-muted/15">
          <strong className="font-semibold text-foreground">Assigning training:</strong> publishing a Hatch course and
          inviting reps enrolls them in that curriculum. To target specific modules for specific people, use separate
          courses or curated tracks from{' '}
          <Link href="/library" className="font-medium text-primary underline-offset-4 hover:underline">
            The Lab
          </Link>{' '}
          — per-user module subsets within one enrollment are on the roadmap.
        </div>

        {teamStats ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
            <TeamStatCard label="Total enrolled" value={teamStats.total_enrolled} />
            <TeamStatCard label="In progress" value={teamStats.in_progress} />
            <TeamStatCard label="Completed" value={teamStats.completed} />
            <TeamStatCard
              label="Graduated"
              value={teamStats.graduated}
              valueClassName="text-emerald-600 dark:text-emerald-400"
            />
          </div>
        ) : null}

        <section
          className={cn(
            TEAM_PANEL,
            teamStats && teamStats.total_enrolled > 0 ? 'p-0' : 'p-5 md:p-6',
          )}
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative">
            {teamStats && teamStats.total_enrolled > 0 ? (
              <RepProgressTable />
            ) : (
              <div className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-6 py-12 text-center dark:bg-muted/5 sm:py-14">
                <Users className="mx-auto mb-3 h-10 w-10 text-[var(--sn-red)]/85" aria-hidden />
                <p className="text-sm font-semibold text-foreground">No team members enrolled yet</p>
                <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Invite team members and publish your course to start tracking progress.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
