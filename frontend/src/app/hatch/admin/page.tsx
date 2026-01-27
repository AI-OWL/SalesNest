'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { ProgressRing } from '@/features/hatch-admin/components/ProgressRing';
import { SetupCompleteBanner } from '@/features/hatch-admin/components/SetupCompleteBanner';

export default function HatchAdminDashboard() {
  const router = useRouter();
  const { dashboard, loading, initialized, error, fetchDashboard } =
    useHatchAdminStore();

  useEffect(() => {
    if (!initialized) {
      fetchDashboard();
    }
  }, [initialized, fetchDashboard]);

  if (loading && !dashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-center py-20">
        <p className="text-destructive">{error}</p>
        <Button variant="outline" className="mt-4" onClick={fetchDashboard}>
          Retry
        </Button>
      </div>
    );
  }

  if (!dashboard) return null;

  const checklist = dashboard.checklist;
  const incompleteItems = checklist.items.filter((i) => !i.completed);
  const nextStep = incompleteItems[0];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Hatch Setup
        </h1>
        <p className="text-muted-foreground mt-1">
          Configure your onboarding program for{' '}
          <span className="font-medium text-foreground">
            {dashboard.organization_name}
          </span>
        </p>
      </div>

      {/* Setup Complete Banner */}
      {dashboard.setup_completed && <SetupCompleteBanner />}

      {/* Progress Overview */}
      {!dashboard.setup_completed && (
        <div className="flex items-center gap-8 p-6 rounded-xl bg-card border border-border">
          <ProgressRing
            completed={checklist.completed_count}
            total={checklist.total_count}
          />
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-foreground">
              {checklist.completed_count} of {checklist.total_count} steps
              complete
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Complete all steps to activate Hatch onboarding for your team.
            </p>
            {nextStep && (
              <Button
                className="mt-4"
                onClick={() => router.push(nextStep.route)}
              >
                Continue: {nextStep.label}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Quick Action Cards */}
      <div>
        <h2 className="text-lg font-semibold text-foreground mb-4">
          {dashboard.setup_completed ? 'Configuration' : 'Remaining Steps'}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(dashboard.setup_completed ? checklist.items : incompleteItems).map(
            (item) => (
              <button
                key={item.key}
                onClick={() => router.push(item.route)}
                className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border hover:border-primary/50 transition-colors text-left"
              >
                <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center text-sm font-semibold text-muted-foreground">
                  {item.order}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-foreground">{item.label}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground" />
              </button>
            ),
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-card border border-border text-center">
          <p className="text-2xl font-bold text-foreground">
            {checklist.completed_count}
          </p>
          <p className="text-sm text-muted-foreground">Steps Done</p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border text-center">
          <p className="text-2xl font-bold text-foreground">
            {dashboard.invited_count}
          </p>
          <p className="text-sm text-muted-foreground">Invited</p>
        </div>
        <div className="p-4 rounded-xl bg-card border border-border text-center">
          <p className="text-2xl font-bold text-foreground">
            {dashboard.setup_completed ? 'Active' : 'Pending'}
          </p>
          <p className="text-sm text-muted-foreground">Status</p>
        </div>
      </div>
    </div>
  );
}
