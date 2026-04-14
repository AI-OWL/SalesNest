'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Loader2, UserPlus, Check, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeadline,
  TimelineProgress,
  IconCircle,
  SetupAiCoachBanner,
  type TimelineStep,
} from '@/features/hatch-setup/components';
import { getInviteCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { cn } from '@/lib/utils';

/** Compact labels so the horizontal stepper never clips (see TimelineProgress). */
const CHECKLIST_SHORT: Record<string, string> = {
  company_dna: 'DNA',
  product_context: 'Product',
  training_config: 'Training',
  generate_curriculum: 'Course',
  invite_new_hires: 'Invite',
};

export default function InvitePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { dashboard, checklist, loading, fetchDashboard, fetchChecklist } = useHatchAdminStore();
  const [inviteEmail, setInviteEmail] = useState('');

  const inviteEmailValid = useMemo(() => {
    const t = inviteEmail.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
  }, [inviteEmail]);

  useEffect(() => {
    fetchDashboard();
    fetchChecklist();
  }, [fetchDashboard, fetchChecklist]);

  const timelineSteps = useMemo((): TimelineStep[] => {
    if (!checklist?.items?.length) return [];
    const sorted = [...checklist.items].sort((a, b) => a.order - b.order);
    return sorted.map((it, i) => {
      const isLast = i === sorted.length - 1;
      const base = {
        key: it.key,
        label: it.label,
        shortLabel: CHECKLIST_SHORT[it.key] ?? it.label,
      };
      if (isLast) {
        return {
          ...base,
          variant: it.completed ? 'success' : 'current',
        } as TimelineStep;
      }
      return {
        ...base,
        variant: it.completed ? 'success' : 'pending',
      } as TimelineStep;
    });
  }, [checklist]);

  const inviteCoachInsight = useMemo(() => {
    if (!checklist?.items?.length || !dashboard) return '';
    const incomplete = checklist.items.filter((i) => !i.completed && i.key !== 'invite_new_hires');
    return getInviteCoachInsight({
      setupReady: incomplete.length === 0,
      invitedCount: dashboard.invited_count,
    });
  }, [checklist, dashboard]);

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
        <p className="mx-auto mt-2 max-w-lg text-sm font-normal leading-snug text-muted-foreground">
          You&apos;re at the finish line. Send invites when your Hatch program is ready.
        </p>
      </header>

      {inviteCoachInsight ? (
        <div className="mx-auto mb-6 max-w-2xl">
          <SetupAiCoachBanner>{inviteCoachInsight}</SetupAiCoachBanner>
        </div>
      ) : null}

      {timelineSteps.length > 0 ? (
        <div className="mx-auto mb-8 max-w-5xl">
          <TimelineProgress steps={timelineSteps} />
        </div>
      ) : null}

      <div
        className={cn(
          'app-surface-card mx-auto max-w-[600px] rounded-2xl border border-[hsl(var(--app-border))] p-6 shadow-sm sm:p-8',
          'dark:border-[hsl(var(--app-border-dark))]',
        )}
      >
        {setupReady ? (
          <div className="text-center">
            <IconCircle
              size={64}
              className="mx-auto border-emerald-500/35 bg-emerald-500/[0.1] text-emerald-600 dark:text-emerald-400"
            >
              <Check className="h-8 w-8" strokeWidth={2.5} />
            </IconCircle>
            <h2 className="mt-5 text-base font-semibold tracking-tight text-foreground">Setup complete</h2>
            <p className="mt-2 text-[13px] font-normal leading-relaxed text-muted-foreground">
              Your Hatch program is configured. Invite reps to start onboarding—they&apos;ll land in their
              training path automatically.
            </p>
            <div className="mx-auto mt-6 flex w-full max-w-md flex-col gap-3 sm:flex-row sm:items-stretch">
              <Input
                type="email"
                autoComplete="email"
                placeholder="colleague@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inviteEmailValid) {
                    e.preventDefault();
                    router.push(`/team/invite?email=${encodeURIComponent(inviteEmail.trim().toLowerCase())}`);
                  }
                }}
                className="h-10 border-input bg-background text-sm"
              />
              <Button
                type="button"
                className="h-10 shrink-0 gap-2 bg-sky-600 text-[13px] font-semibold text-white hover:bg-sky-700 sm:min-w-[132px] dark:bg-sky-600 dark:hover:bg-sky-500"
                disabled={!inviteEmailValid}
                onClick={() =>
                  router.push(`/team/invite?email=${encodeURIComponent(inviteEmail.trim().toLowerCase())}`)
                }
              >
                <Send className="h-4 w-4" />
                Send invite
              </Button>
            </div>
            <Button variant="outline" className="mt-4 w-full gap-2 border-border" asChild>
              <Link href="/team/invite">
                <UserPlus className="h-5 w-5" />
                More invite options
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-3 text-center">
            <h2 className="text-base font-semibold tracking-tight text-foreground">Almost there</h2>
            <p className="text-[13px] font-normal leading-snug text-muted-foreground">
              Complete the steps below before inviting your team.
            </p>
            <ul className="mt-4 space-y-2 text-left">
              {incompleteSteps.map((step) => (
                <li key={step.key}>
                  <button
                    type="button"
                    onClick={() => router.push(step.route)}
                    className="w-full rounded-xl border border-border bg-muted/30 px-4 py-3 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-muted/60"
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

      <div className="app-surface-card mx-auto mt-6 max-w-[600px] rounded-2xl border border-[hsl(var(--app-border))] px-5 py-4 text-center shadow-sm dark:border-[hsl(var(--app-border-dark))]">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Invitations sent</p>
        <p className="text-[28px] font-bold tabular-nums leading-tight text-foreground">{dashboard.invited_count}</p>
      </div>
    </div>
  );
}
