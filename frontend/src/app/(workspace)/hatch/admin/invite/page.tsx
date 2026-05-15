'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Mail,
  Send,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { type TimelineStep } from '@/features/hatch-setup/components';
import { getInviteCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { getCrmEnrichmentStatus } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';
import {
  ENTERPRISE_SURFACE_PANEL,
  ENTERPRISE_SURFACE_STATIC,
} from '@/components/layout/enterprisePageChrome';
import { HatchInviteSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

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
    return <HatchInviteSkeleton />;
  }

  if (!dashboard || !checklist) return null;

  const incompleteSteps = checklist.items.filter((i) => !i.completed && i.key !== 'invite_new_hires');
  const setupReady = incompleteSteps.length === 0;
  const completedCount = timelineSteps.filter((s) => s.variant === 'success').length;

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 py-6 sm:py-8">
      {/* ── Header ── */}
      <div>
        <h1 className="text-[clamp(1.5rem,3.5vw,2rem)] font-bold tracking-[-0.04em] text-[color:var(--t1)]">
          Invite your team
        </h1>
        <p className="mt-1.5 text-[13px] text-[color:var(--t2)]">
          You&apos;re at the finish line. Send invites when your Hatch program is ready.
        </p>
      </div>

      {/* ── Setup progress strip ── */}
      {timelineSteps.length > 0 ? (
        <div className={cn(ENTERPRISE_SURFACE_STATIC, 'px-4 py-3.5')}>
          <div className="mb-3 flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t2)]">
              Setup progress
            </p>
            <span className="text-[11px] text-[color:var(--t2)]">
              {completedCount} / {timelineSteps.length} steps
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {timelineSteps.map((step) => (
              <div
                key={step.key}
                title={step.label}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-[11px] font-medium',
                  step.variant === 'success'
                    ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]'
                    : step.variant === 'current'
                      ? 'bg-[color:color-mix(in_oklab,var(--blue)_12%,transparent)] text-[color:var(--blue)] ring-1 ring-inset ring-[color:color-mix(in_oklab,var(--blue)_30%,transparent)]'
                      : 'bg-[color:var(--s2)] text-[color:var(--t2)] ring-1 ring-inset ring-[color:var(--line2)]',
                )}
              >
                {step.variant === 'success' ? (
                  <Check className="size-3 shrink-0" strokeWidth={2.5} />
                ) : step.variant === 'current' ? (
                  <ArrowRight className="size-3 shrink-0" strokeWidth={2.5} />
                ) : null}
                {step.shortLabel ?? step.label}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* ── AI guidance banner ── */}
      {inviteCoachInsight ? (
        <div className="flex items-start gap-3 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-3 text-[13px]">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-[color:var(--t2)]" />
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t2)]">
              Guidance
            </p>
            <p className="mt-0.5 leading-relaxed text-[color:var(--t2)]">{inviteCoachInsight}</p>
          </div>
        </div>
      ) : null}

      {/* ── Main action card ── */}
      <div className={cn(ENTERPRISE_SURFACE_PANEL, 'px-6 pb-6 pt-7')}>
        {setupReady ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full border border-[color:color-mix(in_oklab,var(--blue)_35%,transparent)] bg-[color:color-mix(in_oklab,var(--blue)_10%,transparent)]">
              <CheckCircle2 className="size-7 text-[color:var(--blue)]" strokeWidth={1.5} />
            </div>
            <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Setup complete</h2>
            <p className="mx-auto mt-2 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
              Your Hatch program is configured. Invite reps to start onboarding—they&apos;ll land in
              their training path automatically.
            </p>
            <div className="mx-auto mt-5 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="email"
                autoComplete="email"
                placeholder="colleague@company.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && inviteEmailValid) {
                    e.preventDefault();
                    router.push(
                      `/team/invite?email=${encodeURIComponent(inviteEmail.trim().toLowerCase())}`,
                    );
                  }
                }}
                className="h-10 flex-1 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] text-[color:var(--t1)] placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)] focus:outline-none focus:ring-2 focus:ring-[color:color-mix(in_oklab,var(--blue)_25%,transparent)]"
              />
              <button
                type="button"
                disabled={!inviteEmailValid}
                onClick={() =>
                  router.push(
                    `/team/invite?email=${encodeURIComponent(inviteEmail.trim().toLowerCase())}`,
                  )
                }
                className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[8px] bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="size-4" />
                Send invite
              </button>
            </div>
            <div className="mt-3">
              <Link
                href="/team/invite"
                className="inline-flex items-center gap-2 rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.14)]"
              >
                <UserPlus className="size-4" />
                More invite options
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[color:var(--t1)]">Almost there</h2>
              <p className="mt-1 text-[13px] text-[color:var(--t2)]">
                Complete the steps below before inviting your team.
              </p>
            </div>
            <div className="space-y-2">
              {incompleteSteps.map((step) => (
                <button
                  key={step.key}
                  type="button"
                  onClick={() => router.push(step.route)}
                  className="flex w-full items-center justify-between rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-left transition-colors hover:border-[color:rgba(255,255,255,0.14)]"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[color:var(--line2)] text-[10px] font-bold text-[color:var(--t3)]">
                      {step.order}
                    </span>
                    <span className="text-[13px] font-medium text-[color:var(--t1)]">
                      {step.label}
                    </span>
                  </div>
                  <ChevronRight className="size-4 shrink-0 text-[color:var(--t3)]" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex items-center justify-between border-t border-[color:var(--line2)] pt-5">
          <button
            type="button"
            onClick={() => router.push(paths.configure)}
            className="rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:border-[color:rgba(255,255,255,0.14)]"
          >
            Back
          </button>
          <Link
            href={paths.dashboard}
            className="text-[12px] text-[color:var(--t3)] transition-colors hover:text-[color:var(--t2)]"
          >
            Dashboard
          </Link>
        </div>
      </div>

      {/* ── Invitations sent stat ── */}
      <div className={cn(ENTERPRISE_SURFACE_STATIC, 'flex items-center justify-between px-5 py-4')}>
        <div className="flex items-center gap-2.5">
          <span className="rounded-[6px] bg-[color:var(--s2)] p-1.5 ring-1 ring-[color:var(--line2)]">
            <Mail className="size-3.5 text-[color:var(--blue)]" />
          </span>
          <p className="text-[12px] font-medium text-[color:var(--t2)]">Invitations sent</p>
        </div>
        <p className="text-[22px] font-bold tabular-nums tracking-tight text-[color:var(--t1)]">
          {dashboard.invited_count}
        </p>
      </div>
    </div>
  );
}
