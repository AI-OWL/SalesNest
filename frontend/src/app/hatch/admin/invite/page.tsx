'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, UserPlus, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { ChapterLabel, SetupHeadline, TimelineProgress, type TimelineStep } from '@/features/hatch-setup/components';

export default function InvitePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { dashboard, checklist, loading, fetchDashboard, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchDashboard();
    fetchChecklist();
  }, [fetchDashboard, fetchChecklist]);

  const timelineSteps = useMemo((): TimelineStep[] => {
    if (!checklist?.items?.length) return [];
    const sorted = [...checklist.items].sort((a, b) => a.order - b.order);
    return sorted.map((it, i) => {
      const isLast = i === sorted.length - 1;
      if (isLast) {
        return {
          key: it.key,
          label: it.label,
          variant: it.completed ? 'success' : 'current',
        };
      }
      return {
        key: it.key,
        label: it.label,
        variant: it.completed ? 'success' : 'pending',
      };
    });
  }, [checklist]);

  if (loading && !dashboard) {
    return (
      <div className="flex min-h-[320px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!dashboard || !checklist) return null;

  const incompleteSteps = checklist.items.filter((i) => !i.completed && i.key !== 'invite_new_hires');
  const setupReady = incompleteSteps.length === 0;

  return (
    <div className="w-full">
      <header className="mx-auto mb-6 max-w-2xl text-center lg:mb-8">
        <ChapterLabel>Final chapter</ChapterLabel>
        <SetupHeadline as="h1" className="mt-2">
          Invite your team
        </SetupHeadline>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          You&apos;re at the finish line. Send invites when your Hatch program is ready.
        </p>
      </header>

      {timelineSteps.length > 0 ? (
        <div className="mx-auto mb-8 max-w-5xl">
          <TimelineProgress steps={timelineSteps} />
        </div>
      ) : null}

      <div className="mx-auto max-w-[600px] rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
        {setupReady ? (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950">
              <Check className="h-7 w-7 text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} />
            </div>
            <h2 className="mt-5 text-lg font-semibold text-foreground">Setup complete</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Your Hatch program is configured. Invite new hires to start onboarding—they&apos;ll land in their
              training path automatically.
            </p>
            <Button className="mt-6 w-full gap-2" asChild>
              <Link href="/team/invite">
                <UserPlus className="h-5 w-5" />
                Invite new hires
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <h2 className="text-lg font-semibold text-foreground">Almost there</h2>
            <p className="text-sm text-muted-foreground">
              Complete the steps below before inviting your team.
            </p>
            <ul className="mt-4 space-y-2 text-left">
              {incompleteSteps.map((step) => (
                <li key={step.key}>
                  <button
                    type="button"
                    onClick={() => router.push(step.route)}
                    className="w-full rounded-lg border border-border bg-muted/40 px-4 py-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted/80 dark:bg-muted/20 dark:hover:bg-muted/40"
                  >
                    {step.order}. {step.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:justify-between">
          <Button variant="outline" onClick={() => router.push(paths.configure)}>
            Back
          </Button>
          <Button variant="ghost" size="sm" className="text-muted-foreground" asChild>
            <Link href={paths.dashboard}>Dashboard</Link>
          </Button>
        </div>
      </div>

      <div className="mx-auto mt-6 max-w-[600px] rounded-lg border border-border bg-muted/40 px-5 py-4 text-center dark:bg-muted/20">
        <p className="text-sm text-muted-foreground">Invitations sent</p>
        <p className="text-2xl font-bold text-foreground">{dashboard.invited_count}</p>
      </div>
    </div>
  );
}
