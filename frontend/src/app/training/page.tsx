'use client';

import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { authFetch } from '@/lib/api/authFetch';
import {
  Mic, Upload, Zap, Rocket, BookOpen, DoorOpen,
  ChevronRight, Clock, CheckCircle2, Play,
  Target, Brain, Shield, Users, BarChart3, FileText,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

interface RecentSession {
  id: string;
  persona_name?: string;
  overall_score?: number;
  duration_seconds?: number;
  created_at: string;
  status?: string;
}

interface DailyChallengeToday {
  id: string;
  title: string;
  scenario_brief?: string;
  xp_reward?: number;
  bonus_xp_top3?: number;
  user_attempt: { user_id: string; rank: number; score: number } | null;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function ScoreBadge({ score }: { score: number | undefined }) {
  if (score == null) return <span className="text-xs text-muted-foreground">—</span>;
  const color =
    score >= 80 ? 'var(--sn-green)' :
    score >= 60 ? 'var(--sn-gold)' : 'var(--sn-red)';
  return (
    <span className="text-sm font-bold tabular-nums" style={{ color }}>
      {score}
    </span>
  );
}

function fmtDuration(secs?: number) {
  if (!secs) return '—';
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const h = Math.floor(diff / 3_600_000);
  if (h < 1) return 'just now';
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// ── Section heading ────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[11px] font-semibold uppercase tracking-widest mb-3"
      style={{ color: 'var(--sn-text-3)' }}>
      {children}
    </p>
  );
}

// ── Hub card ───────────────────────────────────────────────────────────────

interface HubCardProps {
  icon: React.ElementType;
  title: string;
  description: string;
  href: string;
  accent: string;
  tag?: string;
  onClick: () => void;
}

function HubCard({ icon: Icon, title, description, accent, tag, onClick }: HubCardProps) {
  return (
    <button
      onClick={onClick}
      className="group flex flex-col gap-4 rounded-2xl p-5 text-left transition-all duration-150
        hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.98] w-full"
      style={{ background: 'var(--sn-bg-card)', border: `1px solid ${accent}25` }}
    >
      <div className="flex items-start justify-between">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{ background: `${accent}18` }}
        >
          <Icon className="w-5 h-5" style={{ color: accent }} />
        </div>
        {tag && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
            style={{ color: accent, borderColor: `${accent}40`, background: `${accent}10` }}>
            {tag}
          </span>
        )}
      </div>
      <div className="flex-1">
        <p className="text-sm font-semibold text-foreground leading-snug">{title}</p>
        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{description}</p>
      </div>
      <ChevronRight className="w-4 h-4 self-end opacity-30 group-hover:opacity-70 transition-opacity"
        style={{ color: accent }} />
    </button>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

export default function PracticeHubPage() {
  const router = useRouter();

  const { data: sessions } = useQuery<RecentSession[]>({
    queryKey: ['recent-sessions'],
    queryFn: async () => {
      const r = await authFetch<RecentSession[]>('/api/sessions?limit=5');
      return r.data ?? [];
    },
    staleTime: 30_000,
  });

  const { data: challenge } = useQuery<DailyChallengeToday | null>({
    queryKey: ['daily-challenge-today'],
    queryFn: async () => {
      const r = await authFetch<DailyChallengeToday>('/api/daily-challenge/today');
      return r.data ?? null;
    },
    staleTime: 60_000,
  });

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-10">

          {/* ── Header ── */}
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">Practice</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Everything you need to sharpen your sales game — in one place.
            </p>
          </div>

          {/* ── Quick-start chips ── */}
          <div>
            <SectionLabel>Quick start — what do you want to practice?</SectionLabel>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Cold calls',          query: 'cold_call' },
                { label: 'Objection handling',  query: 'objections' },
                { label: 'Enterprise closing',  query: 'enterprise_closing' },
                { label: 'Discovery calls',     query: 'discovery' },
                { label: 'Demo pitch',          query: 'demo' },
                { label: '🛡️ Price Defense',    query: 'price-defense' },
                { label: '⚔️ Competitive Mode', query: 'competitive-mode' },
                { label: '💡 Buyer Enablement', query: 'buyer-enablement' },
              ].map(({ label, query }) => (
                <button
                  key={query}
                  onClick={() =>
                    router.push(`/training/playground?focus=${encodeURIComponent(query)}`)
                  }
                  className="px-4 py-2 rounded-full text-sm font-medium border transition-all hover:-translate-y-0.5"
                  style={{
                    borderColor: 'var(--sn-border-md)',
                    background: 'var(--sn-bg-elevated)',
                    color: 'var(--sn-text-2)',
                  }}
                  onMouseOver={e => {
                    e.currentTarget.style.background = 'var(--sn-bg-hover)';
                    e.currentTarget.style.color = 'var(--sn-text-1)';
                  }}
                  onMouseOut={e => {
                    e.currentTarget.style.background = 'var(--sn-bg-elevated)';
                    e.currentTarget.style.color = 'var(--sn-text-2)';
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* ── Main session types ── */}
          <div>
            <SectionLabel>Start a session</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* AI Practice */}
              <div className="bg-card rounded-2xl p-6 border border-border shadow-card flex flex-col">
                <div className="flex items-start justify-between mb-3">
                  <h2 className="text-base font-bold text-foreground">AI Practice</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/10 text-accent border border-accent/20">
                    AI POWERED
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
                  Practice against an AI persona — customized to your scenario.
                </p>
                <div className="space-y-1.5 mb-5 flex-1">
                  {[
                    { text: 'Choose product & customer type', Icon: Target },
                    { text: 'AI-driven objections & pressure', Icon: Brain },
                    { text: 'Real-time coaching feedback',     Icon: Zap },
                  ].map(({ text, Icon }, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-foreground">
                      <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                        <Icon className="w-3 h-3 text-muted-foreground" />
                      </div>
                      <span className="font-medium">{text}</span>
                    </div>
                  ))}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => router.push('/ai-practice')}
                    className="w-full bg-primary rounded-xl py-3 text-white font-bold text-sm flex items-center justify-center gap-2
                      shadow-btn-3d transition-all hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[2px]"
                  >
                    <Play className="w-4 h-4" />
                    Custom AI Practice
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push('/training/playground')}
                    className="w-full rounded-xl py-2.5 text-sm font-semibold border border-border bg-muted/50 text-foreground
                      hover:bg-muted transition-colors"
                  >
                    Preset scenarios &amp; personas
                  </button>
                  <p className="text-[10px] text-muted-foreground text-center leading-snug">
                    Presets use your Company DNA (same library as the classic training playground).
                  </p>
                </div>
              </div>

              {/* Train on a Lead */}
              <div className="bg-card rounded-2xl p-6 border border-border shadow-card flex flex-col">
                <div className="flex items-start justify-between mb-3">
                  <h2 className="text-base font-bold text-foreground">Train on a Lead</h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                    REAL LEADS
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
                  Import real leads and practice with actual customer data.
                </p>
                <div className="space-y-1.5 mb-5 flex-1">
                  {[
                    { text: 'Upload CSV or sync from CRM', Icon: Upload },
                    { text: 'AI research for each lead',   Icon: Brain },
                    { text: 'Difficulty level selection',  Icon: Target },
                  ].map(({ text, Icon }, i) => (
                    <div key={i} className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-foreground">
                      <div className="w-6 h-6 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                        <Icon className="w-3 h-3 text-muted-foreground" />
                      </div>
                      <span className="font-medium">{text}</span>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => router.push('/leads')}
                  className="w-full bg-primary rounded-xl py-3 text-white font-bold text-sm flex items-center justify-center gap-2
                    shadow-btn-3d transition-all hover:brightness-110 active:shadow-btn-3d-active active:translate-y-[2px]"
                >
                  <Users className="w-4 h-4" />
                  Train on a Lead
                </button>
              </div>
            </div>
          </div>

          {/* ── More ways to practice ── */}
          <div>
            <SectionLabel>More ways to practice</SectionLabel>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <HubCard
                icon={Zap}
                title="Daily Challenge"
                description={
                  challenge
                    ? challenge.user_attempt
                      ? `✓ Done · ${challenge.title}`
                      : challenge.title
                    : "Today's focused challenge"
                }
                href="/daily-challenge"
                accent="var(--sn-gold)"
                tag={challenge?.xp_reward ? `+${challenge.xp_reward} XP` : 'TODAY'}
                onClick={() => router.push('/daily-challenge')}
              />
              <HubCard
                icon={Rocket}
                title="30-Day Fast Track"
                description="Structured program from uncertain to unstoppable in 30 days."
                href="/fast-track"
                accent="var(--sn-red)"
                tag="PROGRAM"
                onClick={() => router.push('/fast-track')}
              />
              <HubCard
                icon={BookOpen}
                title="Deal Debrief"
                description="Connect real deal outcomes to your practice data for AI insights."
                href="/deals/debrief"
                accent="var(--sn-blue)"
                tag="INSIGHTS"
                onClick={() => router.push('/deals/debrief')}
              />
              <HubCard
                icon={DoorOpen}
                title="Meeting Rooms"
                description="Multi-stakeholder simulation. Prep for the room before you walk in."
                href="/meetings"
                accent="var(--sn-teal)"
                tag="ROOMS"
                onClick={() => router.push('/meetings')}
              />
            </div>
          </div>

          {/* ── How a session works ── */}
          <div className="bg-card rounded-2xl p-6 border border-border shadow-card">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
              How a session works
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                { step: 1, title: '60-Second Prep',  desc: 'Review lead overview, research insights, and playbook highlights.',   Icon: FileText },
                { step: 2, title: 'Voice Call',      desc: 'Realistic high-pressure call simulation with your AI persona.',         Icon: Mic },
                { step: 3, title: 'Post-Call Review', desc: 'Score, persona reveal, objection breakdown, and coaching notes.',      Icon: BarChart3 },
              ].map((item) => (
                <div key={item.step} className="rounded-xl p-4 bg-muted relative overflow-hidden">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-5 h-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                      {item.step}
                    </div>
                    <h3 className="text-xs font-bold text-foreground uppercase tracking-wide">{item.title}</h3>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
                  <item.Icon className="absolute bottom-3 right-3 w-4 h-4 text-muted-foreground opacity-20" />
                </div>
              ))}
            </div>
          </div>

          {/* ── Recent sessions ── */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <SectionLabel>Recent sessions</SectionLabel>
              <button
                onClick={() => router.push('/sessions')}
                className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
              >
                View all <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            {!sessions || sessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                <Mic className="w-6 h-6 mx-auto mb-2 text-muted-foreground opacity-40" />
                <p className="text-sm text-muted-foreground">No sessions yet — start your first practice above.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-border overflow-hidden">
                {sessions.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => router.push(`/training/${s.id}/results`)}
                    className="w-full flex items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-muted"
                    style={{ borderTop: i > 0 ? '1px solid var(--sn-border-soft)' : undefined }}
                  >
                    {/* Status icon */}
                    <div className="flex-shrink-0">
                      {s.status === 'completed'
                        ? <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--sn-green)' }} />
                        : <Clock className="w-4 h-4 text-muted-foreground" />
                      }
                    </div>

                    {/* Persona */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {s.persona_name ?? 'AI Session'}
                      </p>
                      <p className="text-xs text-muted-foreground">{timeAgo(s.created_at)}</p>
                    </div>

                    {/* Duration */}
                    <span className="text-xs text-muted-foreground flex items-center gap-1 flex-shrink-0">
                      <Clock className="w-3 h-3" />
                      {fmtDuration(s.duration_seconds)}
                    </span>

                    {/* Score */}
                    <div className="w-8 text-right flex-shrink-0">
                      <ScoreBadge score={s.overall_score} />
                    </div>

                    <ChevronRight className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 opacity-40" />
                  </button>
                ))}
              </div>
            )}
          </div>

        </div>
      </AppShell>
    </ProtectedRoute>
  );
}
