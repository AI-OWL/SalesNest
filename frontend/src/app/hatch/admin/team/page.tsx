'use client';

import { useEffect, useState } from 'react';
import { Loader2, Users, Mic } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { RepProgressTable } from '@/features/hatch-admin/components/RepProgressTable';
import { fetchTeamPracticeOverview, type TeamPracticeRepRow } from '@/features/hatch-admin/api';

export default function TeamProgressPage() {
  const { enhancedDashboard, loading, fetchEnhancedDashboard, initialized } =
    useHatchAdminStore();
  const [practiceLoading, setPracticeLoading] = useState(true);
  const [practiceRows, setPracticeRows] = useState<TeamPracticeRepRow[]>([]);
  const [practiceTeamAvg, setPracticeTeamAvg] = useState<number | null>(null);

  useEffect(() => {
    if (!initialized) {
      fetchEnhancedDashboard();
    }
  }, [initialized, fetchEnhancedDashboard]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setPracticeLoading(true);
      const res = await fetchTeamPracticeOverview(30);
      if (cancelled) return;
      if (!res.error && res.data) {
        setPracticeRows(res.data.reps || []);
        setPracticeTeamAvg(res.data.team_avg_score ?? null);
      } else {
        setPracticeRows([]);
        setPracticeTeamAvg(null);
      }
      setPracticeLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Mic className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold text-foreground">Voice practice (30 days)</h2>
          {practiceTeamAvg != null && (
            <span className="ml-auto text-xs text-muted-foreground">
              Team avg score <span className="font-medium text-foreground">{practiceTeamAvg}</span>
            </span>
          )}
        </div>
        <div className="p-4">
          {practiceLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : practiceRows.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              No voice practice data for your org in the last 30 days.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Rep</th>
                    <th className="pb-2 pr-3 font-medium">Sessions</th>
                    <th className="pb-2 pr-3 font-medium">Minutes</th>
                    <th className="pb-2 pr-3 font-medium">Avg score</th>
                    <th className="pb-2 font-medium">Coach note</th>
                  </tr>
                </thead>
                <tbody>
                  {practiceRows.map((r) => (
                    <tr key={r.user_id} className="border-b border-border/50 align-top">
                      <td className="py-2.5 pr-3">
                        <span className="font-medium text-foreground">{r.full_name || r.email || r.user_id.slice(0, 8)}</span>
                        {r.risk_flag ? (
                          <span className="ml-2 rounded-md bg-destructive/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-destructive">
                            {r.risk_flag}
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">{r.sessions_30d}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">{r.practice_minutes_30d}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-muted-foreground">
                        {r.avg_overall_score != null ? r.avg_overall_score : '—'}
                      </td>
                      <td className="py-2.5 text-muted-foreground max-w-md">{r.coaching_note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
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
