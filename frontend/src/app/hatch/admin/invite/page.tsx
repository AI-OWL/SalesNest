'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, UserPlus, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

export default function InvitePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { dashboard, checklist, loading, fetchDashboard } =
    useHatchAdminStore();

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading && !dashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!dashboard || !checklist) return null;

  const incompleteSteps = checklist.items.filter(
    (i) => !i.completed && i.key !== 'invite_new_hires',
  );
  const setupReady = incompleteSteps.length === 0;

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Invite New Hires
        </h1>
        <p className="text-muted-foreground mt-1">
          Invite your team members to start their Hatch onboarding journey.
        </p>
      </div>

      {/* Status Card */}
      <div className="p-6 rounded-xl bg-card border border-border">
        {setupReady ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-success mx-auto" />
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Setup Complete
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Your Hatch program is configured and ready. Invite new hires to
                get started with their onboarding.
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <Button onClick={() => router.push('/team/invite')}>
                <UserPlus className="w-4 h-4 mr-2" />
                Invite New Hires
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <AlertCircle className="w-6 h-6 text-warning" />
              <div>
                <h2 className="font-semibold text-foreground">
                  Setup Incomplete
                </h2>
                <p className="text-sm text-muted-foreground">
                  Complete the following steps before inviting new hires.
                </p>
              </div>
            </div>
            <div className="space-y-2 ml-9">
              {incompleteSteps.map((step) => (
                <button
                  key={step.key}
                  onClick={() => router.push(step.route)}
                  className="flex items-center gap-2 text-sm text-primary hover:underline"
                >
                  <span className="w-5 h-5 rounded-full bg-muted flex items-center justify-center text-xs text-muted-foreground">
                    {step.order}
                  </span>
                  {step.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Invite Stats */}
      <div className="p-4 rounded-xl bg-card border border-border">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">Invitations Sent</p>
            <p className="text-2xl font-bold text-foreground">
              {dashboard.invited_count}
            </p>
          </div>
          <UserPlus className="w-8 h-8 text-muted-foreground" />
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button
          variant="outline"
          onClick={() => router.push(paths.configure)}
        >
          Back
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push(paths.dashboard)}
        >
          Dashboard
        </Button>
      </div>
    </div>
  );
}
