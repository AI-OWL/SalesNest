'use client';

import { useEffect } from 'react';
import { Loader2, Users } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { RepProgressTable } from '@/features/hatch-admin/components/RepProgressTable';

export default function TeamProgressPage() {
  const { enhancedDashboard, loading, fetchEnhancedDashboard, initialized } =
    useHatchAdminStore();

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  if (loading && !enhancedDashboard) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const teamStats = enhancedDashboard?.team_stats;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Team Progress</h1>
        <p className="text-muted-foreground mt-1">
          Monitor your team's onboarding progress
        </p>
      </div>

      {/* Stats summary */}
      {teamStats && (
        <div className="grid grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-card border border-border">
            <p className="text-2xl font-bold text-foreground">
              {teamStats.total_enrolled}
            </p>
            <p className="text-sm text-muted-foreground">Total Enrolled</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <p className="text-2xl font-bold text-foreground">
              {teamStats.in_progress}
            </p>
            <p className="text-sm text-muted-foreground">In Progress</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <p className="text-2xl font-bold text-foreground">
              {teamStats.completed}
            </p>
            <p className="text-sm text-muted-foreground">Completed</p>
          </div>
          <div className="p-4 rounded-xl bg-card border border-border">
            <p className="text-2xl font-bold text-success">
              {teamStats.graduated}
            </p>
            <p className="text-sm text-muted-foreground">Graduated</p>
          </div>
        </div>
      )}

      {/* Progress table */}
      <div className="rounded-xl border border-border bg-card">
        {teamStats && teamStats.total_enrolled > 0 ? (
          <RepProgressTable />
        ) : (
          <div className="text-center py-16">
            <Users className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-2">
              No team members enrolled yet
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Invite team members and publish your course to start tracking progress.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
