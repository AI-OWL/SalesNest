'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  Lightbulb,
  Loader2,
  Mic,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { CompanyIntelligenceReportView } from '@/features/hatch-admin/components/CompanyIntelligenceReport';
import { fetchTeamPracticeOverview, type TeamPracticeRepRow } from '@/features/hatch-admin/api';
import { getCompareWithPeer } from '@/features/analytics/api';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { useAuthStore } from '@/store/authStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';

type ComparePayload = {
  my_stats: { sessions?: number; minutes?: number; avg_score?: number | null };
  peer_stats: { sessions?: number; minutes?: number; avg_score?: number | null };
  gap_analysis: Record<string, unknown>;
  ai_advice: string;
  specific_exercises: string[];
};

function SummaryTile({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: string;
  sub?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-border/70 bg-card p-5 shadow-sm',
        className
      )}
    >
      <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums tracking-tight text-foreground">{value}</p>
      {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
    </div>
  );
}

export default function HatchOwnerAnalyticsPage() {
  const paths = useHatchSetupPaths();
  const { user } = useAuthStore();
  const currentUserId = user?.id ?? '';
  const { companyDna, fetchCompanyDna, loading: dnaLoading } = useHatchAdminStore();

  const [practiceLoading, setPracticeLoading] = useState(true);
  const [practiceRows, setPracticeRows] = useState<TeamPracticeRepRow[]>([]);
  const [teamAvgScore, setTeamAvgScore] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [compareName, setCompareName] = useState('');
  const [compareLoading, setCompareLoading] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [compareData, setCompareData] = useState<ComparePayload | null>(null);

  const loadPractice = useCallback(async () => {
    setPracticeLoading(true);
    const res = await fetchTeamPracticeOverview(30);
    if (!res.error && res.data) {
      setPracticeRows(res.data.reps || []);
      setTeamAvgScore(res.data.team_avg_score ?? null);
    } else {
      setPracticeRows([]);
      setTeamAvgScore(null);
    }
    setPracticeLoading(false);
  }, []);

  const refreshAll = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([fetchCompanyDna(), loadPractice()]);
    setRefreshing(false);
  }, [fetchCompanyDna, loadPractice]);

  useEffect(() => {
    void fetchCompanyDna();
    void loadPractice();
  }, [fetchCompanyDna, loadPractice]);

  const intelReport = useMemo(() => {
    const raw = companyDna?.ai_insights;
    if (!raw || typeof raw !== 'object') return undefined;
    const r = (raw as Record<string, unknown>).company_intelligence_report;
    if (!r || typeof r !== 'object') return undefined;
    return r as Record<string, unknown>;
  }, [companyDna?.ai_insights]);

  const practiceStats = useMemo(() => {
    const active = practiceRows.filter((r) => r.sessions_30d > 0).length;
    const totalMins = practiceRows.reduce((a, r) => a + (r.practice_minutes_30d || 0), 0);
    const totalSessions = practiceRows.reduce((a, r) => a + (r.sessions_30d || 0), 0);
    return { active, totalMins, totalSessions };
  }, [practiceRows]);

  const openCompare = async (peerId: string, name: string) => {
    setCompareName(name);
    setCompareOpen(true);
    setCompareLoading(true);
    setCompareError(null);
    setCompareData(null);
    const res = await getCompareWithPeer(peerId);
    setCompareLoading(false);
    if (res.error) {
      setCompareError(typeof res.error === 'string' ? res.error : 'Could not load comparison');
      return;
    }
    if (res.data) {
      setCompareData({
        my_stats: (res.data.my_stats || {}) as ComparePayload['my_stats'],
        peer_stats: (res.data.peer_stats || {}) as ComparePayload['peer_stats'],
        gap_analysis: res.data.gap_analysis || {},
        ai_advice: res.data.ai_advice || '',
        specific_exercises: Array.isArray(res.data.specific_exercises) ? res.data.specific_exercises : [],
      });
    }
  };

  const gap = compareData?.gap_analysis || {};
  const sessionsDelta = typeof gap.sessions_delta === 'number' ? gap.sessions_delta : null;

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-primary">
            <Activity className="h-5 w-5" aria-hidden />
            <span className="text-xs font-bold uppercase tracking-widest">Owner</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Practice &amp; intelligence</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Voice practice across your team, how you compare to any rep on habits (last 30 days), and the deep company
            intelligence report from Company DNA research — in one place.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 gap-2"
          disabled={refreshing || practiceLoading || dnaLoading}
          onClick={() => void refreshAll()}
        >
          <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <SummaryTile
          label="Team avg score (voice)"
          value={teamAvgScore != null ? String(teamAvgScore) : '—'}
          sub="Last 30 days · scored sessions"
          className="border-primary/15 bg-primary/[0.03]"
        />
        <SummaryTile
          label="Reps practicing"
          value={String(practiceStats.active)}
          sub={`of ${practiceRows.length} listed · 30d`}
          className="border-accent/20 bg-accent/[0.04]"
        />
        <SummaryTile
          label="Practice volume"
          value={`${practiceStats.totalSessions} sess`}
          sub={`~${practiceStats.totalMins} min logged`}
          className="border-success/20 bg-success/[0.05]"
        />
      </div>

      <section className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-foreground">Company intelligence report</h2>
          </div>
          <Link
            href={paths.dna}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            Edit DNA &amp; run research
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="p-5">
          {dnaLoading && !companyDna ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : intelReport && Object.keys(intelReport).length > 0 ? (
            <CompanyIntelligenceReportView
              report={intelReport}
              scrollClassName="max-h-[min(36rem,70vh)]"
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              No deep research saved yet. Open{' '}
              <Link href={paths.dna} className="font-medium text-primary hover:underline">
                Company DNA
              </Link>{' '}
              and run <span className="font-medium text-foreground">deep research</span> to populate this panel for
              scenarios, Hatch, and coaching context.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 border-b border-border/70 px-5 py-4">
          <Mic className="h-4 w-4 text-primary" aria-hidden />
          <h2 className="text-sm font-semibold text-foreground">Team voice practice</h2>
          <span className="ml-auto text-xs text-muted-foreground">Last 30 days</span>
        </div>
        <div className="p-4">
          {practiceLoading ? (
            <div className="flex justify-center py-16">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : practiceRows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No practice rows returned. Reps need to complete voice sessions in Training Hub to appear here.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Rep</th>
                    <th className="pb-2 pr-3 font-medium">Sessions</th>
                    <th className="pb-2 pr-3 font-medium">Minutes</th>
                    <th className="pb-2 pr-3 font-medium">Avg score</th>
                    <th className="pb-2 pr-3 font-medium">Coach note</th>
                    <th className="pb-2 font-medium">Compare</th>
                  </tr>
                </thead>
                <tbody>
                  {practiceRows.map((r) => {
                    const isMe = currentUserId && r.user_id === currentUserId;
                    return (
                      <tr key={r.user_id} className="border-b border-border/50 align-top">
                        <td className="py-2.5 pr-3">
                          <span className="font-medium text-foreground">
                            {r.full_name || r.email || r.user_id.slice(0, 8)}
                          </span>
                          {isMe ? (
                            <span className="ml-2 text-[10px] font-bold uppercase text-primary">You</span>
                          ) : null}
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
                        <td className="py-2.5 pr-3 text-muted-foreground max-w-xs">{r.coaching_note || '—'}</td>
                        <td className="py-2.5">
                          {isMe ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-8 gap-1 text-xs font-medium text-primary"
                              onClick={() => void openCompare(r.user_id, r.full_name || r.email || 'Rep')}
                            >
                              <TrendingUp className="h-3.5 w-3.5" />
                              vs me
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <p className="text-xs text-muted-foreground">
        Tip: leaderboard &quot;How?&quot; uses the same comparison model for gamification-ranked peers; this table is
        scoped to <span className="font-medium text-foreground">voice practice analytics</span> for your org.
      </p>

      <Dialog open={compareOpen} onOpenChange={setCompareOpen}>
        <DialogContent className="max-w-lg max-h-[min(90vh,640px)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Lightbulb className="h-5 w-5 text-primary" aria-hidden />
              Practice habits vs {compareName}
            </DialogTitle>
            <DialogDescription>Last 30 days · same organization only.</DialogDescription>
          </DialogHeader>

          {compareLoading ? (
            <p className="text-sm text-muted-foreground py-4">Building comparison…</p>
          ) : compareError ? (
            <p className="text-sm text-destructive">{compareError}</p>
          ) : compareData ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-border/80 bg-muted/30 p-3 text-xs">
                <div>
                  <p className="font-semibold text-foreground mb-1">You</p>
                  <p className="text-muted-foreground">
                    {compareData.my_stats.sessions ?? 0} sessions · {compareData.my_stats.minutes ?? 0} min
                  </p>
                  <p className="text-muted-foreground mt-0.5">
                    Avg {compareData.my_stats.avg_score != null ? compareData.my_stats.avg_score : '—'}
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-foreground mb-1">{compareName}</p>
                  <p className="text-muted-foreground">
                    {compareData.peer_stats.sessions ?? 0} sessions · {compareData.peer_stats.minutes ?? 0} min
                  </p>
                  <p className="text-muted-foreground mt-0.5">
                    Avg {compareData.peer_stats.avg_score != null ? compareData.peer_stats.avg_score : '—'}
                  </p>
                </div>
              </div>
              {sessionsDelta != null && (
                <p className="text-xs text-muted-foreground">
                  Session count gap (peer − you):{' '}
                  <span className="font-medium text-foreground">{sessionsDelta > 0 ? '+' : ''}{sessionsDelta}</span>
                </p>
              )}
              {compareData.ai_advice ? (
                <p className="text-foreground leading-relaxed whitespace-pre-wrap">{compareData.ai_advice}</p>
              ) : null}
              {compareData.specific_exercises.length > 0 && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">Try next</p>
                  <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                    {compareData.specific_exercises.map((ex, i) => (
                      <li key={i}>{ex}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
