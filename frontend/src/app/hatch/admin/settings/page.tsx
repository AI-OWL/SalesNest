'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CheckCircle2, Circle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ProgressRing } from '@/features/hatch-admin/components';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchSectionSurface } from '@/components/hatch/hatchUiTokens';

export default function SettingsPage() {
  const router = useRouter();
  const { checklist, loading, fetchChecklist } = useHatchAdminStore();

  useEffect(() => {
    fetchChecklist();
  }, [fetchChecklist]);

  if (loading && !checklist) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!checklist) return null;

  const incompleteItems = checklist.items.filter((i) => !i.completed);
  const nextStep = incompleteItems[0];

  return (
    <div className="space-y-8">
      <HatchPageHeader
        badge="Configuration"
        title="Settings"
        description="Setup checklist, Hatch configuration, and where to continue onboarding."
      />

      {/* Setup progress */}
      <div className={hatchSectionSurface('flex items-center gap-8 p-6')}>
        <ProgressRing
          completed={checklist.completed_count}
          total={checklist.total_count}
        />
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-foreground">
            {checklist.all_completed
              ? 'Setup Complete'
              : `${checklist.completed_count} of ${checklist.total_count} steps complete`}
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            {checklist.all_completed
              ? 'Your Hatch onboarding program is fully configured.'
              : 'Complete all steps to activate Hatch onboarding.'}
          </p>
          {nextStep && !checklist.all_completed && (
            <Button className="mt-4" onClick={() => router.push(nextStep.route)}>
              Continue: {nextStep.label}
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          )}
        </div>
      </div>

      {/* Checklist items */}
      <div className={hatchSectionSurface('overflow-hidden p-0')}>
        <div className="px-6 py-4 border-b border-border">
          <h2 className="font-semibold text-foreground">Setup Checklist</h2>
        </div>
        <div className="divide-y divide-border">
          {checklist.items.map((item) => (
            <button
              key={item.key}
              onClick={() => router.push(item.route)}
              className="w-full flex items-center gap-4 px-6 py-4 hover:bg-muted/30 transition-colors text-left"
            >
              {item.completed ? (
                <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-muted-foreground flex-shrink-0" />
              )}
              <div className="flex-1">
                <p className="font-medium text-foreground">{item.label}</p>
                <p className="text-sm text-muted-foreground">
                  Step {item.order}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      </div>

      {/* Quick actions */}
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h2 className="font-semibold text-foreground">Quick Actions</h2>
        </div>
        <div className="p-6 space-y-3">
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => router.push('/hatch/admin/course')}
          >
            Edit Course Content
          </Button>
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => router.push('/hatch/admin/invite')}
          >
            Invite Team Members
          </Button>
          <Button
            variant="outline"
            className="w-full justify-start"
            onClick={() => router.push('/hatch/admin/placement-test')}
          >
            Configure Placement Test
          </Button>
        </div>
      </div>
    </div>
  );
}
