'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Circle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ProgressRing } from '@/features/hatch-admin/components';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import { cn } from '@/lib/utils';
import { HATCH_DEEP_PANEL_CLASS, HATCH_HUB_AMBIENT_STYLE } from '@/components/hatch/hatchUiTokens';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

const SETTINGS_PANEL = cn('relative z-0 overflow-hidden', HATCH_DEEP_PANEL_CLASS);

export default function SettingsPage() {
  const router = useRouter();
  const { checklist, loading, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (loading && !checklist) {
    return (
      <HatchLeadLibraryPageChrome>
        <HatchFullPageSkeleton page="Program settings" detail="loading setup checklist and configuration" />
      </HatchLeadLibraryPageChrome>
    );
  }

  if (!checklist) return null;

  const incompleteItems = checklist.items.filter((i) => !i.completed);
  const nextStep = incompleteItems[0];

  return (
    <HatchLeadLibraryPageChrome>
      <div className="space-y-6 sm:space-y-8">
        <HatchPageHeader
          badge="Configuration"
          title="Settings"
          description="Setup checklist, Hatch configuration, and where to continue onboarding."
        />

        <section className={cn(SETTINGS_PANEL, 'p-5 md:p-6')}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:gap-8">
            <ProgressRing completed={checklist.completed_count} total={checklist.total_count} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">Setup progress</p>
              <h2 className="mt-1 text-lg font-semibold tracking-tight text-foreground">
                {checklist.all_completed
                  ? 'Setup complete'
                  : `${checklist.completed_count} of ${checklist.total_count} steps complete`}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {checklist.all_completed
                  ? 'Your Hatch onboarding program is fully configured.'
                  : 'Complete all steps to activate Hatch onboarding.'}
              </p>
              {nextStep && !checklist.all_completed ? (
                <Button className="mt-4 rounded-xl" onClick={() => router.push(nextStep.route)}>
                  Continue: {nextStep.label}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : null}
            </div>
          </div>
        </section>

        <section className={cn(SETTINGS_PANEL, 'overflow-hidden p-0')}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative border-b border-border/60 px-5 py-4 dark:border-white/10 md:px-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">Checklist</p>
            <h2 className="mt-0.5 text-base font-semibold text-foreground">Setup checklist</h2>
          </div>
          <div className="relative divide-y divide-border/60 dark:divide-white/10">
            {checklist.items.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => router.push(item.route)}
                className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-muted/25 dark:hover:bg-white/[0.04] md:px-6 md:py-4"
              >
                {item.completed ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{item.label}</p>
                  <p className="text-xs text-muted-foreground">Step {item.order}</p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>

        <section className={cn(SETTINGS_PANEL, 'overflow-hidden p-0')}>
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.18] dark:opacity-[0.22]"
            style={HATCH_HUB_AMBIENT_STYLE}
            aria-hidden
          />
          <div className="relative border-b border-border/60 px-5 py-4 dark:border-white/10 md:px-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--sn-red)]">Shortcuts</p>
            <h2 className="mt-0.5 text-base font-semibold text-foreground">Quick actions</h2>
          </div>
          <div className="relative space-y-2 p-5 md:p-6">
            <Button
              variant="outline"
              className="w-full justify-start rounded-xl border-border/70 dark:border-white/10"
              onClick={() => router.push('/library')}
            >
              Edit course content
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start rounded-xl border-border/70 dark:border-white/10"
              onClick={() => router.push('/hatch/admin/invite')}
            >
              Invite team members
            </Button>
            <Button
              variant="outline"
              className="w-full justify-start rounded-xl border-border/70 dark:border-white/10"
              onClick={() => router.push('/hatch/admin/placement-test')}
            >
              Configure placement test
            </Button>
          </div>
        </section>
      </div>
    </HatchLeadLibraryPageChrome>
  );
}
