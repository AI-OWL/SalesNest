'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Legend,
} from 'recharts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  fetchHatchAdminProgress,
  fetchTeamAnalytics,
  fetchRepDetailedProgress,
  postHatchRepAnalysis,
  type HatchRepProgressRow,
  type HatchRepDetailedProgressPayload,
  type HatchTeamHeatmapCell,
} from '@/features/hatch-admin/api';
import { DEFAULT_ANALYTICS_DATE_RANGE } from '@/lib/analytics/analyticsDateRange';
import { cn } from '@/lib/utils';
import { firstNameFromLabel } from '@/lib/utils/display';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchElevatedCard, hatchSectionSurface } from '@/components/hatch/hatchUiTokens';
import { HatchDialogDetailSkeleton, HatchTeamProgressSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { SectionLabel } from '@/components/ui/section-label';

type HeatCell = HatchTeamHeatmapCell;

const BAR_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#15803d'];

function repBadge(score: number, lastActive?: string | null) {
  const daysSince =
    lastActive != null
      ? (Date.now() - new Date(lastActive).getTime()) / (1000 * 60 * 60 * 24)
      : 999;
  if (daysSince > 5 && score < 40) {
    return {
      label: 'At Risk',
      className: 'border border-rose-500/35 bg-rose-500/10 text-rose-200 dark:border-rose-400/30',
    };
  }
  if (score < 40) {
    return {
      label: 'At Risk',
      className: 'border border-rose-500/35 bg-rose-500/10 text-rose-200 dark:border-rose-400/30',
    };
  }
  if (score < 65) return { label: 'Needs Coaching', className: 'bg-amber-500/15 text-amber-800 dark:text-amber-200' };
  if (score <= 85) {
    return {
      label: 'On Track',
      className: 'border border-primary/30 bg-primary/10 text-primary dark:border-primary/35',
    };
  }
  return { label: 'Top Performer', className: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200' };
}

export default function HatchTeamProgressPage() {
  const [reps, setReps] = useState<HatchRepProgressRow[]>([]);
  const [analytics, setAnalytics] = useState<{
    completion_over_time: { date: string; completion_pct: number }[];
    score_distribution: { label: string; count: number }[];
    heatmap: HeatCell[];
    modules_published: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<HatchRepDetailedProgressPayload | null>(null);
  const [analysis, setAnalysis] = useState<{
    strengths: string[];
    growth_areas: string[];
    recommendations: string[];
  } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [prog, team] = await Promise.all([
      fetchHatchAdminProgress(),
      fetchTeamAnalytics(DEFAULT_ANALYTICS_DATE_RANGE),
    ]);
    if (prog.data?.reps) setReps(prog.data.reps);
    if (team.data) setAnalytics(team.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openRep = async (userId: string) => {
    setSelectedUserId(userId);
    setLoadingDetail(true);
    setDetail(null);
    setAnalysis(null);
    const [d, a] = await Promise.all([
      fetchRepDetailedProgress(userId),
      postHatchRepAnalysis(userId),
    ]);
    if (d.data) setDetail(d.data);
    if (a.data) setAnalysis(a.data);
    setLoadingDetail(false);
  };

  const heatmapRows = useMemo(() => {
    if (!analytics?.heatmap.length) {
      return {
        modules: [] as string[],
        titles: new Map<string, string>(),
        matrix: {} as Record<string, Record<string, HeatCell>>,
      };
    }
    const modMap = new Map<string, string>();
    analytics.heatmap.forEach((h) => {
      if (!modMap.has(h.module_id)) modMap.set(h.module_id, h.module_title);
    });
    const moduleScores: Record<string, number[]> = {};
    analytics.heatmap.forEach((h) => {
      if (!moduleScores[h.module_id]) moduleScores[h.module_id] = [];
      if (h.score != null) moduleScores[h.module_id].push(h.score);
    });
    const avgByMod = [...modMap.keys()].map((id) => ({
      id,
      avg:
        moduleScores[id]?.length ?
          moduleScores[id].reduce((a, b) => a + b, 0) / moduleScores[id].length
        : 0,
    }));
    avgByMod.sort((a, b) => a.avg - b.avg);
    const modules = avgByMod.map((m) => m.id);
    const matrix: Record<string, Record<string, HeatCell>> = {};
    analytics.heatmap.forEach((h) => {
      if (!matrix[h.module_id]) matrix[h.module_id] = {};
      matrix[h.module_id][h.user_id] = h;
    });
    return { modules, titles: modMap, matrix };
  }, [analytics]);

  const repColumns = useMemo(() => {
    const ids = [...new Set(analytics?.heatmap.map((h) => h.user_id) ?? [])];
    return ids
      .map((id) => {
        const row = reps.find((r) => r.user_id === id);
        return { id, name: firstNameFromLabel(row?.full_name) || row?.full_name || row?.email || 'Rep' };
      })
      .slice(0, 12);
  }, [analytics, reps]);

  const topPerformer = useMemo(() => {
    if (!reps.length) return '0';
    const best = [...reps].sort((a, b) => (b.avg_score ?? 0) - (a.avg_score ?? 0))[0];
    return firstNameFromLabel(best.full_name) || best.full_name || best.email || '0';
  }, [reps]);

  const needsAttention = useMemo(() => {
    return reps.filter((r) => (r.avg_score ?? 0) < 60).length;
  }, [reps]);

  const avgCompletion = useMemo(() => {
    if (!reps.length) return 0;
    return Math.round(
      reps.reduce((a, r) => a + r.progress_percent, 0) / reps.length,
    );
  }, [reps]);

  const avgScoreAll = useMemo(() => {
    if (!reps.length) return 0;
    return Math.round(reps.reduce((a, r) => a + (r.avg_score ?? 0), 0) / reps.length);
  }, [reps]);

  const radarData = useMemo(() => {
    if (!detail?.modules || !Array.isArray(detail.modules)) return [];
    const mods = detail.modules;
    const axes = ['Product', 'Objections', 'Discovery', 'Closing', 'Compete'];
    return axes.map((axis, i) => {
      const chunk = mods.slice(
        Math.floor((i * mods.length) / axes.length),
        Math.floor(((i + 1) * mods.length) / axes.length),
      );
      const scores = chunk
        .map((m) => {
          const st = String(m.status || '');
          if (st === 'completed') return 85;
          if (st === 'in_progress') return 55;
          return 20;
        })
        .filter(Boolean);
      const repVal =
        scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 40;
      const teamVal = Math.min(100, avgScoreAll + (i % 3) * 5);
      return { axis, rep: Math.round(repVal), team: Math.round(teamVal) };
    });
  }, [detail, avgScoreAll]);

  const compareRadar = useMemo(() => {
    if (compareIds.length < 2) return [];
    const axes = ['Product', 'Objections', 'Discovery', 'Closing', 'Compete'];
    return axes.map((axis, i) => {
      const row: Record<string, string | number> = { axis };
      compareIds.forEach((id, idx) => {
        const r = reps.find((x) => x.user_id === id);
        const base = r?.avg_score ?? 40;
        row[`r${idx}`] = Math.min(100, Math.max(20, base + (i - 2) * 8));
      });
      return row;
    });
  }, [compareIds, reps]);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const modulesList = detail?.modules;

  if (loading) {
    return <HatchTeamProgressSkeleton />;
  }

  return (
    <div className="space-y-10">
      <HatchPageHeader
        badge="Team analytics"
        title="Team progress"
        description="Completion trends, score distribution, and a per module heatmap so you can coach with context."
        backHref="/workspace"
        backLabel="Back to Command Center"
      />

      <div>
        <SectionLabel>Snapshot</SectionLabel>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Total enrolled', value: String(reps.length) },
          { label: 'Team readiness', value: reps.length === 0 ? '—' : `${avgCompletion}% (target 40%)` },
          { label: 'Avg score', value: reps.length === 0 ? '—' : `${avgScoreAll} · ${topPerformer}` },
          { label: 'Top performer', value: topPerformer },
          { label: 'Needs attention', value: String(needsAttention) },
          { label: 'Modules published', value: String(analytics?.modules_published ?? 0) },
        ].map((k) => (
          <div
            key={k.label}
            className={hatchElevatedCard('p-3')}
          >
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {k.label}
            </p>
            <p className="mt-1 text-lg font-semibold text-foreground truncate" title={k.value}>
              {k.value}
            </p>
          </div>
        ))}
        </div>
      </div>

      <div>
        <SectionLabel>Trends</SectionLabel>
        <div className="grid grid-cols-1 gap-6 min-h-[280px] xl:grid-cols-2">
        <div className={hatchSectionSurface('p-4')}>
          <h2 className="text-sm font-semibold text-foreground mb-3">
            Completion over time
          </h2>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={analytics?.completion_over_time ?? []}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} className="text-muted-foreground" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
              <Tooltip
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                }}
              />
              <Line
                type="monotone"
                dataKey="completion_pct"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
                name="Completion %"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className={hatchSectionSurface('p-4')}>
          <h2 className="text-sm font-semibold text-foreground mb-3">
            Score distribution
          </h2>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={analytics?.score_distribution ?? []}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {(analytics?.score_distribution ?? []).map((_, i) => (
                  <Cell key={i} fill={BAR_COLORS[i] ?? '#888'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        </div>
      </div>

      <section className={hatchSectionSurface('overflow-x-auto p-4')}>
        <h2 className="text-sm font-semibold text-foreground mb-3">
          Module performance heatmap
        </h2>
        <p className="text-xs text-muted-foreground mb-3 max-w-3xl">
          Cell color reflects module status. Hover for score and end-of-module voice drill status (when enabled on the
          module).
        </p>
        {heatmapRows.modules.length === 0 || repColumns.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6">No heatmap data yet.</p>
        ) : (
          <table className="text-xs border-collapse min-w-full">
            <thead>
              <tr>
                <th className="text-left p-2 pr-4 font-medium text-muted-foreground sticky left-0 bg-card z-10">
                  Module
                </th>
                {repColumns.map((c) => (
                  <th key={c.id} className="p-2 font-medium text-muted-foreground min-w-[72px]">
                    <span className="truncate block max-w-[68px]" title={c.name}>
                      {c.name.split(' ')[0]}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {heatmapRows.modules.map((mid) => {
                const title = heatmapRows.titles.get(mid) || mid;
                return (
                  <tr key={mid} className="border-t border-border/60">
                    <td className="p-2 pr-4 font-medium text-foreground sticky left-0 bg-card z-10 max-w-[200px] truncate">
                      {title}
                    </td>
                    {repColumns.map((c) => {
                      const cell = heatmapRows.matrix[mid]?.[c.id];
                      const st = cell?.status || 'not_started';
                      const voiceOn = Boolean(cell?.end_of_module_voice_enabled);
                      const voicePass = cell?.voice_practice_passed;
                      const voicePending = voiceOn && voicePass !== true;
                      let bg =
                        st === 'passed' ? 'bg-emerald-500/25'
                        : st === 'failed' ? 'bg-[var(--sn-red-soft)]'
                        : 'bg-muted/40';
                      if (voicePending && st === 'passed') {
                        bg = 'bg-amber-500/30';
                      } else if (voicePending && st === 'in_progress') {
                        bg = 'bg-amber-500/15';
                      }
                      const titleBits = [c.name, cell?.score != null ? `${Math.round(cell.score)}%` : st];
                      if (voiceOn) {
                        if (voicePass === true) {
                          titleBits.push('Voice drill: passed');
                        } else if (voicePass === false) {
                          titleBits.push(
                            `Voice drill: not passed (${cell?.voice_practice_attempts ?? 0} attempts${
                              cell?.voice_practice_last_score != null
                                ? `, last ${Math.round(cell.voice_practice_last_score)}%`
                                : ''
                            })`,
                          );
                        } else {
                          titleBits.push('Voice drill: not started');
                        }
                      }
                      return (
                        <td key={c.id} className="p-1">
                          <div className={cn('h-8 rounded-md', bg)} title={cell ? titleBits.join(' · ') : '0'} />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-foreground">Reps</h2>
          <p className="text-xs text-muted-foreground">
            Select up to 4 for comparison chart below.
          </p>
        </div>
        <div className="rounded-xl border border-border overflow-hidden">
          <table className="sn-table-05 w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase">
              <tr>
                <th className="text-left p-3">Rep</th>
                <th className="text-left p-3">Progress</th>
                <th className="text-left p-3">Modules</th>
                <th className="text-left p-3">Voice gaps</th>
                <th className="text-left p-3">Avg score</th>
                <th className="text-left p-3">Last active</th>
                <th className="text-left p-3">Badge</th>
                <th className="text-right p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reps.map((r) => {
                const b = repBadge(r.avg_score ?? 0, r.last_active_at);
                const selected = compareIds.includes(r.user_id);
                return (
                  <tr key={r.user_id} className="border-t border-border/60">
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => openRep(r.user_id)}
                        className="font-medium text-primary hover:underline text-left"
                      >
                        {firstNameFromLabel(r.full_name) || r.full_name || r.email}
                      </button>
                    </td>
                    <td className="p-3 w-36">
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-primary rounded-full transition-all"
                          style={{ width: `${Math.min(100, r.progress_percent)}%` }}
                        />
                      </div>
                    </td>
                    <td className="p-3 tabular-nums">
                      {r.completed_modules}/{r.total_modules}
                    </td>
                    <td className="p-3 tabular-nums text-muted-foreground">
                      {r.voice_practice_pending != null && r.voice_practice_pending > 0 ? (
                        <span className="font-medium text-amber-600 dark:text-amber-400">
                          {r.voice_practice_pending}
                        </span>
                      ) : (
                        '0'
                      )}
                    </td>
                    <td className="p-3 tabular-nums">{Math.round(r.avg_score ?? 0)}%</td>
                    <td className="p-3 text-muted-foreground text-xs">
                      {r.last_active_at ?
                        new Date(r.last_active_at).toLocaleDateString()
                      : '0'}
                    </td>
                    <td className="p-3">
                      <span className={cn('text-sn-xs font-medium px-2 py-0.5 rounded-full', b.className)}>
                        {b.label}
                      </span>
                    </td>
                    <td className="p-3 text-right space-x-2">
                      <Button
                        size="sm"
                        variant={selected ? 'default' : 'outline'}
                        className="h-8"
                        onClick={() => toggleCompare(r.user_id)}
                      >
                        Compare
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-8"
                        onClick={() => openRep(r.user_id)}
                      >
                        Report
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {compareIds.length >= 2 ? (
        <section className="rounded-xl border border-border bg-card/60 p-4">
          <h2 className="text-sm font-semibold mb-3">Compare reps</h2>
          <ResponsiveContainer width="100%" height={260}>
            <RadarChart data={compareRadar}>
              <PolarGrid className="stroke-muted" />
              <PolarAngleAxis dataKey="axis" tick={{ fontSize: 11 }} />
              <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
              {compareIds.map((id, idx) => {
                const rep = reps.find((x) => x.user_id === id);
                const colors = ['#ef4444', '#3b82f6', '#a855f7', '#22c55e'];
                return (
                  <Radar
                    key={id}
                    name={firstNameFromLabel(rep?.full_name) || rep?.full_name || rep?.email || `Rep ${idx + 1}`}
                    dataKey={`r${idx}`}
                    stroke={colors[idx % colors.length]}
                    fill={colors[idx % colors.length]}
                    fillOpacity={0.15}
                  />
                );
              })}
              <Legend />
            </RadarChart>
          </ResponsiveContainer>
        </section>
      ) : null}

      <Dialog open={!!selectedUserId} onOpenChange={(o) => !o && setSelectedUserId(null)}>
        <DialogContent
          className={cn(
            'max-w-lg w-full h-[100dvh] max-h-screen overflow-y-auto rounded-none sm:rounded-xl',
            'fixed right-0 top-0 left-auto translate-x-0 translate-y-0',
            'sm:max-w-md md:max-w-lg border-l border-border',
          )}
        >
          <DialogHeader>
            <DialogTitle>Rep report card</DialogTitle>
          </DialogHeader>
          {loadingDetail ? (
            <HatchDialogDetailSkeleton />
          ) : (
            <div className="space-y-6 text-sm">
              <div>
                <p className="text-lg font-semibold">
                  {firstNameFromLabel(String(detail?.full_name || '')) ||
                    String(detail?.full_name || detail?.email || 'Rep')}
                </p>
                <p className="text-muted-foreground">
                  {Math.round(Number(detail?.progress_percent ?? 0))}% complete ·{' '}
                  {String(detail?.completed_modules ?? 0)}/{String(detail?.total_modules ?? 0)} modules
                </p>
              </div>

              {radarData.length > 0 ? (
                <div>
                  <p className="font-medium mb-2">Score profile</p>
                  <ResponsiveContainer width="100%" height={200}>
                    <RadarChart data={radarData}>
                      <PolarGrid className="stroke-muted" />
                      <PolarAngleAxis dataKey="axis" tick={{ fontSize: 10 }} />
                      <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} />
                      <Radar name="Rep" dataKey="rep" stroke="#ef4444" fill="#ef4444" fillOpacity={0.2} />
                      <Radar name="Team avg" dataKey="team" stroke="#94a3b8" fill="#94a3b8" fillOpacity={0.1} />
                      <Legend />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              ) : null}

              {modulesList?.length ? (
                <div>
                  <p className="font-medium mb-2">Modules & voice drills</p>
                  <p className="text-xs text-muted-foreground mb-2">
                    End-of-module voice practice is configured per module in Hatch admin. Passing the drill is required
                    before the rep can complete the module when that setting is on.
                  </p>
                  <ul className="space-y-2 max-h-64 overflow-y-auto">
                    {[...modulesList]
                      .sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0))
                      .map((m) => {
                        const voiceOn = Boolean(m.end_of_module_voice_enabled);
                        let voiceLabel = '0';
                        if (voiceOn) {
                          if (m.voice_practice_passed === true) voiceLabel = 'Voice: passed';
                          else if (m.voice_practice_passed === false) {
                            voiceLabel = `Voice: not passed (${m.voice_practice_attempts ?? 0} tries${
                              m.voice_practice_last_score != null
                                ? `, last ${Math.round(m.voice_practice_last_score)}%`
                                : ''
                            })`;
                          } else {
                            voiceLabel = 'Voice: not started';
                          }
                        } else {
                          voiceLabel = 'Voice: off';
                        }
                        return (
                          <li
                            key={m.module_id}
                            className="flex flex-col gap-0.5 border border-border/60 rounded-lg px-2 py-1.5"
                          >
                            <div className="flex justify-between gap-2">
                              <span className="truncate font-medium">{m.module_title}</span>
                              <span className="text-muted-foreground shrink-0 text-xs capitalize">{m.status}</span>
                            </div>
                            <span className="text-sn-xs text-muted-foreground">{voiceLabel}</span>
                          </li>
                        );
                      })}
                  </ul>
                </div>
              ) : null}

              {analysis ? (
                <div className="space-y-3">
                  <p className="font-medium">Hatch analysis</p>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase">Strengths</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      {analysis.strengths.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase">Growth areas</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      {analysis.growth_areas.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase">Next steps</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5">
                      {analysis.recommendations.map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
