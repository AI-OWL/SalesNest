'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import {
  Search,
  Sparkles,
  Target,
  Zap,
  Loader2,
  Trophy,
  Gauge,
  BookOpen,
  ChevronRight,
  Activity,
  Users,
  Info,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { HatchLearnLeaderboardSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import { DataTablePagination } from '@/components/ui/data-table-pagination';
import { api } from '@/lib/api/authFetch';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HATCH_COMMAND_FLAT_PANEL_CLASS, HATCH_COMMAND_SOLID_TILE_CLASS } from '@/components/hatch/hatchUiTokens';

/* ── Dashboard Brand Constants ──────────────────────────────────────────────── */
const BRAND_BLUE = 'var(--sn-dash-brand)';
const BRAND_BLUE_SUBTLE = 'var(--sn-dash-brand-subtle)';
const BRAND_TEXT = 'var(--sn-dash-text-brand)';
const BRAND_BORDER = 'var(--sn-dash-brand-border)';

/* ── Types ───────────────────────────────────────────────────────────────────── */
interface HatchLeaderboardEntry {
  user_id: string;
  rank: number;
  name: string;
  avatar: string;
  modules_completed: number;
  quiz_avg_score: number;
  hatch_xp: number;
  blocks_completed: number;
  streak: number;
  change: number;
  total_modules: number;
  days_since_enrollment: number;
}

interface RankInsightResponse {
  headline: string;
  subtitle: string;
  graph_annotations: string[];
  deep_dive: { title: string; body: string }[];
  next_actions: string[];
}

interface PeerInsightResponse {
  target_name: string;
  target_rank: number | null;
  headline: string;
  their_edge: string[];
  session_story: string;
  your_playbook: string[];
  bridge_the_gap: string[];
}

/* ── Shared UI Components ───────────────────────────────────────────────────── */
function PCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn(HATCH_COMMAND_FLAT_PANEL_CLASS, className)}>
      {children}
    </div>
  );
}

const initials = (name: string) => {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return ((parts[0]?.[0] ?? 'U') + (parts[1]?.[0] ?? '')).toUpperCase();
};

function scoreHueClass(pct: number) {
  if (pct >= 75) return 'text-emerald-400';
  if (pct >= 55) return 'text-blue-400';
  if (pct >= 40) return 'text-amber-400';
  return 'text-orange-400';
}

function blocksPerDay(e: HatchLeaderboardEntry): number {
  const d = Math.max(1, e.days_since_enrollment);
  return e.blocks_completed / d;
}

/* ── Radar Chart Component ──────────────────────────────────────────────────── */
function LeaderboardDualRadar({ axes }: { axes: any[] }) {
  const gradId = useId().replace(/:/g, '');
  const size = 300;
  const cx = size / 2;
  const cy = size / 2;
  const R = 100;
  const n = axes.length;
  const angle = (i: number) => (Math.PI * 2 * i) / n - Math.PI / 2;
  const pt = (i: number, r: number) => ({ x: cx + r * Math.cos(angle(i)), y: cy + r * Math.sin(angle(i)) });

  const poly = (vals: number[]) =>
    vals.map((v, i) => {
      const p = pt(i, R * Math.max(0.05, Math.min(1, v / 100)));
      return `${p.x},${p.y}`;
    }).join(' ');

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto overflow-visible">
      <defs>
        <radialGradient id={gradId} cx="50%" cy="50%" r="65%">
          <stop offset="0%" stopColor={BRAND_BLUE} stopOpacity="0.4" />
          <stop offset="100%" stopColor={BRAND_BLUE} stopOpacity="0.1" />
        </radialGradient>
      </defs>
      {[25, 50, 75, 100].map((r) => (
        <polygon key={r} points={axes.map((_, i) => { const p = pt(i, (R * r) / 100); return `${p.x},${p.y}`; }).join(' ')} fill="none" stroke="var(--border)" strokeOpacity="0.5" strokeWidth="1" />
      ))}
      {axes.map((a, i) => {
        const p = pt(i, R);
        const lp = pt(i, R + 25);
        return (
          <g key={i}>
            <line x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="var(--border)" strokeOpacity="0.5" />
            <text x={lp.x} y={lp.y} textAnchor="middle" fontSize="9" fontWeight="600" fill="var(--muted-foreground)" className="uppercase tracking-tighter">
              {a.short}
            </text>
          </g>
        );
      })}
      <polygon points={poly(axes.map((a) => a.cohort))} fill="rgba(255,255,255,0.05)" stroke="var(--muted-foreground)" strokeWidth="1" strokeDasharray="3 2" />
      <polygon points={poly(axes.map((a) => a.you))} fill={`url(#${gradId})`} stroke={BRAND_BLUE} strokeWidth="2" />
    </svg>
  );
}

/* ── Table Row Component ────────────────────────────────────────────────────── */
function RepRowCard({ p, isMe, onOpen }: any) {
  return (
    <div
      onClick={onOpen}
      className={cn(
        "group cursor-pointer flex h-[64px] items-center justify-between px-6 transition-colors",
        isMe
          ? "border-y border-[color:var(--sn-dash-brand-border)] bg-[color:var(--sn-dash-brand-subtle)]/40"
          : "hover:bg-muted/30 dark:hover:bg-white/[0.04]"
      )}
    >
      <div className="flex items-center gap-5">
        <span className={cn("w-5 text-xs font-bold tabular-nums", isMe ? "text-[color:var(--sn-dash-text-brand)]" : "text-[color:var(--t3)]")}>
          {p.rank}
        </span>
        <div className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold",
          isMe
            ? "border-[color:var(--sn-dash-brand-border)] text-[color:var(--sn-dash-text-brand)]"
            : "border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)]"
        )}>
          {initials(p.name)}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className={cn("text-sm font-semibold truncate max-w-[200px]", isMe ? "text-[color:var(--sn-dash-text-brand)]" : "text-foreground")}>
              {p.name}
            </p>
            {isMe && <span className="text-[9px] font-bold uppercase tracking-widest bg-[color:var(--sn-dash-text-brand)]/10 px-1.5 py-0.5 rounded text-[color:var(--sn-dash-text-brand)]">You</span>}
          </div>
          <p className="text-[11px] text-[color:var(--t2)]">{p.modules_completed} of {p.total_modules} Scenarios</p>
        </div>
      </div>

      <div className="flex items-center gap-8">
        <div className="text-right min-w-[60px]">
          <p className="text-sm font-bold text-foreground">{p.hatch_xp.toLocaleString()}</p>
          <p className="text-[9px] font-bold uppercase tracking-tighter text-[color:var(--t3)]">Score</p>
        </div>
        <div className="text-right min-w-[70px]">
          <p className={cn("text-sm font-bold", scoreHueClass(p.quiz_avg_score))}>{Math.round(p.quiz_avg_score)}%</p>
          <p className="text-[9px] font-bold uppercase tracking-tighter text-[color:var(--t3)]">Readiness</p>
        </div>
        <ChevronRight className="h-4 w-4 text-[color:var(--t3)] transition-colors group-hover:text-[color:var(--t2)]" />
      </div>
    </div>
  );
}

/* ── Main Page Component ────────────────────────────────────────────────────── */
export default function HatchLeaderboardPage() {
  const { user } = useAuthStore();
  const [leaderboardData, setLeaderboardData] = useState<HatchLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardPage, setLeaderboardPage] = useState(1);
  const [rankAi, setRankAi] = useState<RankInsightResponse | null>(null);
  const [rankAiLoading, setRankAiLoading] = useState(false);
  const [peerOpen, setPeerOpen] = useState(false);
  const [peerInsight, setPeerInsight] = useState<PeerInsightResponse | null>(null);
  const [peerLoading, setPeerLoading] = useState(false);

  const LEADERBOARD_PER_PAGE = 8; 

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await api.get<any[]>('/api/hatch/leaderboard');
      if (res.data?.length) {
        setLeaderboardData(
          res.data.map((row) => ({
            ...row,
            name: row.name || 'Unknown',
            total_modules: Math.max(1, row.total_modules ?? 1),
            days_since_enrollment: Math.max(1, row.days_since_enrollment ?? 1),
          })),
        );
      } else {
        setLeaderboardData([]);
      }
      setLoading(false);
    })();
  }, []);

  const myEntry = useMemo(() => leaderboardData.find((e) => e.user_id === user?.id), [leaderboardData, user]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? leaderboardData.filter((r) => r.name.toLowerCase().includes(q)) : leaderboardData;
  }, [leaderboardData, searchQuery]);

  const insightPayload = useMemo(() => {
    if (!myEntry || leaderboardData.length < 2) return null;
    const cohort = leaderboardData.filter(e => e.user_id !== myEntry.user_id).slice(0, 10);
    const caps = {
      maxXp: Math.max(1, ...leaderboardData.map(e => e.hatch_xp)),
      maxBlocks: Math.max(1, ...leaderboardData.map(e => e.blocks_completed)),
      maxStreak: Math.max(1, ...leaderboardData.map(e => e.streak)),
      maxSpeed: Math.max(1, ...leaderboardData.map(blocksPerDay))
    };

    const n = (v: number, cap: number) => (cap > 0 ? Math.round(Math.min(100, (v / cap) * 100)) : 0);
    const tm = Math.max(1, myEntry.total_modules);
    const mean = (rows: any[], fn: (e: any) => number) => rows.reduce((s, e) => s + fn(e), 0) / rows.length;

    const axes = [
      { key: 'modules', short: 'Modules', you: Math.round((myEntry.modules_completed / tm) * 100), cohort: Math.round((mean(cohort, e => e.modules_completed) / tm) * 100) },
      { key: 'quiz', short: 'Quiz', you: Math.round(myEntry.quiz_avg_score), cohort: Math.round(mean(cohort, e => e.quiz_avg_score)) },
      { key: 'xp', short: 'XP', you: n(myEntry.hatch_xp, caps.maxXp), cohort: n(mean(cohort, e => e.hatch_xp), caps.maxXp) },
      { key: 'blocks', short: 'Blocks', you: n(myEntry.blocks_completed, caps.maxBlocks), cohort: n(mean(cohort, e => e.blocks_completed), caps.maxBlocks) },
      { key: 'streak', short: 'Streak', you: n(myEntry.streak, caps.maxStreak), cohort: n(mean(cohort, e => e.streak), caps.maxStreak) },
      { key: 'speed', short: 'Speed', you: n(blocksPerDay(myEntry), caps.maxSpeed), cohort: n(mean(cohort, blocksPerDay), caps.maxSpeed) },
    ];
    return { axes };
  }, [myEntry, leaderboardData]);

  useEffect(() => {
    if (!myEntry || !insightPayload) return;
    (async () => {
      setRankAiLoading(true);
      const res = await api.post<RankInsightResponse>('/api/hatch/leaderboard/insights/rank', {
        viewer_rank: myEntry.rank,
        axes: insightPayload.axes,
      });
      if (res.data) setRankAi(res.data);
      setRankAiLoading(false);
    })();
  }, [myEntry, insightPayload]);

  const openPeerProfile = useCallback((row: HatchLeaderboardEntry) => {
    setPeerInsight(null);
    setPeerOpen(true);
    (async () => {
      setPeerLoading(true);
      const res = await api.post<PeerInsightResponse>('/api/hatch/leaderboard/insights/peer', { target_user_id: row.user_id });
      if (res.data) setPeerInsight(res.data);
      setPeerLoading(false);
    })();
  }, []);

  if (loading) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnLeaderboardSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="pb-24">
      <div className="sn-dashboard-readable w-full">
        {/* Header */}
        <header className="mb-8 flex flex-col gap-6 border-b border-[color:var(--line2)] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[color:var(--blue)]">
                Cohort
              </p>
              <h1 className="mt-1.5 text-balance text-[clamp(1.65rem,3.2vw,1.875rem)] font-bold leading-[1.05] tracking-[-0.04em] text-[color:var(--t1)]">
                Leaderboard
              </h1>
              <p className="mt-2 max-w-xl text-[13px] leading-snug text-[color:var(--t2)]">
                Compare readiness metrics with your training cohort.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-1.5">
            <Users className="h-4 w-4 text-[color:var(--t2)]" />
            <span className="text-xs font-medium text-[color:var(--t2)]">
              {leaderboardData.length} {leaderboardData.length === 1 ? 'learner' : 'learners'} in cohort
            </span>
          </div>
        </header>

        {/* Top Summary Metrics */}
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { label: 'Cohort rank', value: myEntry ? `#${myEntry.rank}` : '-', Icon: Trophy, color: 'text-[color:var(--sn-dash-text-brand)]', bg: 'bg-[color:var(--sn-dash-brand-subtle)]' },
            { label: 'Proficiency Score', value: myEntry?.hatch_xp.toLocaleString() ?? '0', Icon: Zap, color: 'text-[color:var(--sn-dash-text-brand)]', bg: 'bg-[color:var(--sn-dash-brand-subtle)]' },
            { label: 'Readiness Avg', value: myEntry?.quiz_avg_score ? `${Math.round(myEntry.quiz_avg_score)}%` : '—', Icon: Gauge, color: 'text-[color:var(--sn-dash-text-brand)]', bg: 'bg-[color:var(--sn-dash-brand-subtle)]' },
            { label: 'Scenarios Done', value: myEntry ? `${myEntry.modules_completed}/${myEntry.total_modules}` : '0/0', Icon: BookOpen, color: 'text-[color:var(--sn-dash-text-brand)]', bg: 'bg-[color:var(--sn-dash-brand-subtle)]' },
          ].map((stat) => (
            <div key={stat.label} className={cn(HATCH_COMMAND_SOLID_TILE_CLASS, 'p-5')}>
              <div className="mb-4 flex items-center gap-3">
                <div className={cn('flex h-8 w-8 items-center justify-center rounded-md', stat.bg, stat.color)}>
                  <stat.Icon className="h-4 w-4" />
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[color:var(--t2)]">{stat.label}</p>
              </div>
              <p className="text-3xl font-medium tracking-tight text-[color:var(--t1)]">{stat.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Benchmarking Radar & Insights */}
          <div className="lg:col-span-12">
            <PCard>
              <div className="flex items-center justify-between border-b border-[color:var(--line)] bg-[color:var(--s2)]/70 px-6 py-4">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[color:var(--t2)]" />
                  <h2 className="text-sm font-semibold text-[color:var(--t1)]">Performance Benchmarking</h2>
                </div>
                <div className="flex items-center gap-1.5 rounded-full border border-[color:var(--bb)] bg-[color:var(--blue)]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[color:var(--blue)]">
                  <Sparkles className="h-3 w-3" /> Insight Engine
                </div>
              </div>
              <div className="p-8">
                {insightPayload ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                    <div className="lg:col-span-5 flex flex-col items-center">
                      <p className="mb-8 text-[10px] font-bold uppercase tracking-widest text-[color:var(--t3)]">Competency Radar</p>
                      <LeaderboardDualRadar axes={insightPayload.axes} />
                    </div>
                    <div className="lg:col-span-7 space-y-6">
                      <h3 className="flex items-center gap-2 text-lg font-semibold text-[color:var(--t1)]"><Sparkles className="h-4 w-4 text-[color:var(--blue)]" /> AI Insights</h3>
                      <div className="grid gap-4">
                        {(rankAi?.deep_dive || []).map((d, i) => (
                          <div key={i} className="flex gap-4 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-4">
                            <Target className="h-5 w-5 shrink-0 text-[color:var(--blue)]" />
                            <div><p className="text-sm font-semibold text-[color:var(--t1)]">{d.title}</p><p className="mt-1 text-xs text-[color:var(--t2)]">{d.body}</p></div>
                          </div>
                        ))}
                        {rankAiLoading && <p className="flex items-center gap-2 text-xs text-[color:var(--t2)]"><Loader2 className="h-3 w-3 animate-spin" /> Synthesizing data...</p>}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-20 flex flex-col items-center justify-center text-center">
                    <div className="h-12 w-12 rounded-xl bg-muted border border-border flex items-center justify-center mb-4">
                       <Activity className="h-6 w-6 text-muted-foreground/30" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">Benchmark Data Processing</h3>
                    <p className="mt-2 text-xs text-muted-foreground max-w-[280px] leading-relaxed">
                      We need at least two learners in this cohort to generate comparative radar charts and AI insights.
                    </p>
                  </div>
                )}
              </div>
            </PCard>
          </div>

          {/* Organizational Roster */}
          <div className="lg:col-span-12">
            <PCard className="flex flex-col">
              <div className="flex flex-col gap-4 border-b border-[color:var(--line)] bg-[color:var(--s2)]/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t3)]">Cohort roster</h2>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[color:var(--t3)]" />
                  <input
                    type="text"
                    placeholder="Search learners…"
                    className="h-8 w-full rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] pl-9 pr-4 text-xs text-[color:var(--t1)] outline-none transition-all placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)]"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex-1 min-h-[512px] max-h-[512px] divide-y divide-[color:var(--line)] overflow-y-auto">
                {filteredRows.length > 0 ? (
                  filteredRows.slice((leaderboardPage - 1) * LEADERBOARD_PER_PAGE, leaderboardPage * LEADERBOARD_PER_PAGE).map((row) => (
                    <RepRowCard key={row.user_id} p={row} isMe={row.user_id === user?.id} onOpen={() => openPeerProfile(row)} />
                  ))
                ) : (
                  <div className="h-full flex flex-col items-center justify-center py-20 text-center">
                    <Users className="h-10 w-10 text-muted-foreground/20 mb-4" />
                    <h3 className="text-sm font-semibold text-foreground">No learners found</h3>
                    <p className="mt-1 text-xs text-muted-foreground max-w-[240px] leading-relaxed">
                      {searchQuery
                        ? `No results for "${searchQuery}". Try another name.`
                        : 'You need an active enrollment in a published course to see your cohort. Finish onboarding or ask your admin if the course is live.'}
                    </p>
                  </div>
                )}
              </div>

              <div className="border-t border-[color:var(--line)] bg-[color:var(--s2)]/60 p-4">
                <DataTablePagination
                  currentPage={leaderboardPage}
                  totalPages={Math.ceil(filteredRows.length / LEADERBOARD_PER_PAGE)}
                  totalItems={filteredRows.length}
                  itemsPerPage={LEADERBOARD_PER_PAGE}
                  onPageChange={setLeaderboardPage}
                />
              </div>
            </PCard>
          </div>
        </div>
      </div>

      {/* Peer Profile Dialog */}
      <Dialog open={peerOpen} onOpenChange={setPeerOpen}>
        <DialogContent className="max-w-2xl border-[color:var(--line2)] bg-[color:var(--s1)]">
          <DialogHeader className="border-b border-[color:var(--line)] pb-4">
            <DialogTitle className="flex items-center gap-2 text-[color:var(--t1)]"><Sparkles className="h-5 w-5 text-[color:var(--blue)]" /> {peerInsight?.target_name || 'Profile'}</DialogTitle>
          </DialogHeader>
          <div className="py-6 space-y-4">
            {peerLoading ? (
              <div className="py-12 flex flex-col items-center gap-2">
                <Loader2 className="h-8 w-8 animate-spin text-[color:var(--blue)]" />
                <p className="text-sm text-[color:var(--t2)]">Analyzing fingerprint...</p>
              </div>
            ) : peerInsight ? (
              <div className="grid gap-4">
                <div className="rounded-xl border border-[color:var(--bb)] bg-[color:var(--blue)]/8 p-4">
                  <h4 className="mb-2 text-[10px] font-bold uppercase text-[color:var(--blue)]">Their Edge</h4>
                  <ul className="space-y-1.5 text-sm text-[color:var(--t1)]">{peerInsight.their_edge.map((x, i) => <li key={i}>• {x}</li>)}</ul>
                </div>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/8 p-4">
                  <h4 className="mb-2 text-[10px] font-bold uppercase text-emerald-400">Bridge the Gap</h4>
                  <ol className="list-inside list-decimal space-y-1.5 text-sm text-[color:var(--t1)]">{peerInsight.bridge_the_gap.map((x, i) => <li key={i}>{x}</li>)}</ol>
                </div>
              </div>
            ) : (
              <div className="py-10 flex flex-col items-center text-center gap-2">
                <Info className="h-6 w-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Insight generation failed. Please try again later.</p>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </HatchLearnDashboardShell>
  );
}