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
import { getCrmEnrichmentStatus } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import {
  HATCH_DEEP_PANEL_CLASS,
  HATCH_HUB_AMBIENT_STYLE,
  HATCH_STAT_CARD_CLASSNAME,
} from '@/components/hatch/hatchUiTokens';

const INVITE_MAIN_PANEL = cn('relative z-0 mx-auto max-w-[600px] overflow-hidden', HATCH_DEEP_PANEL_CLASS);

/** Compact labels so the horizontal stepper never clips (see TimelineProgress). */
const CHECKLIST_SHORT: Record<string, string> = {
  company_dna: 'DNA',
  crm_deal_insights: 'Deals (opt.)',
  training_config: 'Training',
  generate_curriculum: 'Course',
  invite_new_hires: 'Invite',
};

export default function InvitePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { dashboard, checklist, loading, fetchDashboard, fetchChecklist } = useHatchAdminStore();
  const [inviteEmail, setInviteEmail] = useState('');
  const [crmEnrichStatus, setCrmEnrichStatus] = useState<string | null>(null);

  const inviteEmailValid = useMemo(() => {
    const t = inviteEmail.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
  }, [inviteEmail]);

  useEffect(() => {
    fetchDashboard();
    fetchChecklist();
  }, [fetchDashboard, fetchChecklist]);

  useEffect(() => {
    void (async () => {
      const r = await getCrmEnrichmentStatus();
      if (r.data && !r.error) {
        setCrmEnrichStatus(r.data.status);
      }
    })();
  }, []);

  const timelineSteps = useMemo((): TimelineStep[] => {
    if (!checklist?.items?.length) return [];
    const sorted = [...checklist.items].sort((a, b) => a.order - b.order);
    const n = sorted.length;
    const out: TimelineStep[] = [];
    sorted.forEach((it, i) => {
      const isLast = i === n - 1;
      out.push({
        key: it.key,
        label: it.label,
        shortLabel: CHECKLIST_SHORT[it.key] ?? it.label,
        variant: isLast
          ? it.completed
            ? 'success'
            : 'current'
          : it.completed
            ? 'success'
            : 'pending',
      } as TimelineStep);
      if (it.key === 'company_dna') {
        out.push({
          key: 'crm_deal_insights',
          label: 'Deal insights (optional — enrich with CRM data)',
          shortLabel: CHECKLIST_SHORT.crm_deal_insights,
          variant: crmEnrichStatus === 'complete' ? 'success' : 'pending',
        } as TimelineStep);
      }
    });
    return out;
  }, [checklist, crmEnrichStatus]);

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

      <div className={INVITE_MAIN_PANEL}>
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
          style={HATCH_HUB_AMBIENT_STYLE}
          aria-hidden
        />
        <div className="relative p-6 sm:p-8">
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
                className="h-10 shrink-0 gap-2 bg-[var(--sn-red)] text-[13px] font-semibold text-white hover:bg-[var(--sn-red-hover)] sm:min-w-[132px]"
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
                    className="w-full rounded-xl border border-border/70 bg-muted/15 px-4 py-3 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-muted/35 dark:border-white/10 dark:bg-black/20 dark:hover:bg-white/[0.06]"
                  >
                    {step.order}. {step.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 border-t border-border/60 pt-6 dark:border-white/10 sm:flex-row sm:justify-between">
          <Button variant="outline" className="rounded-xl" onClick={() => router.push(paths.configure)}>
            Back
          </Button>
          <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" asChild>
            <Link href={paths.dashboard}>Dashboard</Link>
          </Button>
        </div>
        </div>
      </div>

      <div className={cn('relative z-0 mx-auto mt-6 max-w-[600px] overflow-hidden text-center', HATCH_STAT_CARD_CLASSNAME)}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Invitations sent</p>
        <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-foreground">{dashboard.invited_count}</p>
      </div>
    </div>
  );
}
