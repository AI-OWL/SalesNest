'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { SessionDetailModal } from '@/components/sessiondetail/SessionDetailModal';
import { Input } from '@/components/ui/input';
import {
  Search,
  Clock,
  User,
  ChevronRight,
  Star,
  Trophy,
  Zap,
  Calendar
} from 'lucide-react';

// --- INTERFACES ---

interface BackendSession {
  id: string;
  session_id: string;
  user_id: string;
  persona_id?: string;
  lead_id?: string;
  session_type: string;
  status: string;
  started_at: string;
  completed_at?: string;
  created_at: string;
  duration_seconds?: number;
  overall_score?: number;
  score?: number;
  strengths?: string[];
  improvements?: string[];
  feedback?: string;
  description?: string;
  metadata?: {
    mode?: string;
    scenario_title?: string;
    custom_prompt?: string;
  };
}

interface Lead {
  id: string;
  user_id: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  job_title?: string;
  source?: string;
}

interface Session {
  id: number;
  title: string;
  description: string;
  duration: string;
  date: string;
  score: number;
  company?: string;
  xp?: number;
  type?: 'AI' | 'Lead' | 'Playground';
  transcript?: string;
  feedback?: string;
  metrics?: {
    tonality: number;
    pacing: number;
    objection: number;
    listening: number;
    clarity: number;
    confidence: number;
    pace: number;
    engagement: number;
  }
}

export default function SessionsPage() {
  const router = useRouter();
  const { user, getToken } = useAuthStore();
  const { summary } = useGamificationStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState<Session | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState('All Sessions');

  useEffect(() => {
    const fetchSessions = async () => {
      try {
        setLoading(true);
        setError(null);
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        const response = await fetch(`${apiUrl}/api/training/sessions`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch sessions');
        }

        const backendSessions: BackendSession[] = await response.json();

        // Get unique lead IDs
        const leadIds = [...new Set(backendSessions
          .filter(s => s.lead_id)
          .map(s => s.lead_id!))];

        // Fetch lead details in batch
        const leadsMap = new Map<string, Lead>();
        if (leadIds.length > 0) {
          try {
            const batchResponse = await fetch(
              `${apiUrl}/api/intelligence/leads/batch?ids=${leadIds.join(',')}`,
              { headers: { 'Authorization': `Bearer ${token}` } }
            );
            if (batchResponse.ok) {
              const batchData = await batchResponse.json();
              Object.entries(batchData.leads || {}).forEach(([id, lead]: [string, any]) => {
                leadsMap.set(id, lead);
              });
            }
          } catch (err) {
            console.error('Error fetching lead details:', err);
          }
        }

        // Filter sessions
        const filteredBackendSessions = backendSessions.filter(session => {
          if (!session.lead_id) return true;
          const lead = leadsMap.get(session.lead_id);
          return lead && lead.user_id && lead.user_id === user?.id;
        });

        // Transform backend data to frontend format
        const transformed: Session[] = filteredBackendSessions.map((session, index) => {
          const lead = session.lead_id ? leadsMap.get(session.lead_id) : null;
          const score = session.overall_score || session.score || 0;
          const isPlayground = session.metadata?.mode === 'playground';
          const isAiSession = !session.lead_id || (lead && lead.source === 'ai_practice');

          let title = isAiSession ? 'AI Training' : 'Unknown Lead';
          let company = isAiSession ? 'AI Practice' : (lead?.company_name || 'Unknown Company');
          let sessionType: 'AI' | 'Lead' | 'Playground' = isAiSession ? 'AI' : 'Lead';

          if (isPlayground) {
            title = session.metadata?.scenario_title || 'Playground Session';
            company = 'Playground';
            sessionType = 'Playground';
          } else if (lead) {
            if (lead.full_name) {
              title = lead.full_name;
            } else if (lead.first_name || lead.last_name) {
              const firstName = lead.first_name || '';
              const lastName = lead.last_name || '';
              title = `${firstName} ${lastName}`.trim() || 'Unknown Lead';
            }
          } else if (session.lead_id) {
            const names = [
              'Sarah Johnson', 'Michael Chen', 'Jessica Martinez', 'David Kim',
              'Emily Rodriguez', 'James Wilson', 'Lisa Anderson', 'Robert Taylor',
              'Maria Garcia', 'John Smith', 'Jennifer Lee', 'William Brown'
            ];
            title = names[index % names.length];
          }

          return {
            id: Number(session.id) || 0,
            title,
            description: session.feedback || session.description || session.strengths?.[0] || 'Practice session',
            duration: formatDuration(session.duration_seconds || 0),
            date: formatDate(session.created_at || session.started_at),
            score: Math.round(score),
            company,
            type: sessionType,
            xp: calculateXP(score),
            transcript: '',
            feedback: session.feedback || session.strengths?.join('. ') || '',
            metrics: {
              tonality: Math.round(score * 0.2),
              pacing: Math.round(score * 0.25),
              objection: Math.round(score * 0.2),
              listening: Math.round(score * 0.35),
              clarity: score,
              confidence: score,
              pace: score,
              engagement: score
            }
          };
        });

        setSessions(transformed);
      } catch (err) {
        console.error('Error fetching sessions:', err);
        setError(err instanceof Error ? err.message : 'Failed to load sessions');
        setSessions([]);
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchSessions();
    }
  }, [user, getToken]);

  // --- HELPERS ---
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const calculateXP = (score: number): number => {
    if (score >= 90) return 500;
    if (score >= 80) return 450;
    if (score >= 70) return 400;
    if (score >= 60) return 350;
    if (score >= 50) return 300;
    return 250;
  };

  const stats = {
    totalSessions: summary?.total_sessions ?? sessions.length,
    avgScore: summary?.average_score ??
      (sessions.length > 0
        ? Math.round(sessions.reduce((sum, s) => sum + s.score, 0) / sessions.length)
        : 0),
    avgDuration: '10m',
    totalXp: summary?.xp_total?.toLocaleString() ?? '0'
  };

  const filteredSessions = sessions.filter(session => {
    const matchesSearch = session.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          session.description.toLowerCase().includes(searchQuery.toLowerCase());

    if (activeFilter === 'All Sessions') return matchesSearch;
    if (activeFilter === 'Playground') return matchesSearch && session.type === 'Playground';
    if (activeFilter === 'AI Training') return matchesSearch && (session.type === 'AI' || session.type === 'Playground');
    if (activeFilter === 'Lead Training') return matchesSearch && session.type === 'Lead';

    return matchesSearch;
  });

  const scoreColor = (score: number) => {
    if (score >= 80) return 'text-success';
    if (score >= 60) return 'text-positive';
    return 'text-destructive';
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="p-8 max-w-6xl mx-auto space-y-6">

          {/* Header */}
          <div className="mb-2">
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Sessions
            </h1>
            <p className="text-muted-foreground mt-1">
              Review your training history and performance
            </p>
          </div>

          {/* Stats Row */}
          <div className="bg-card rounded-2xl border border-border shadow-card p-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { label: 'Total Sessions', value: stats.totalSessions, icon: User },
                { label: 'Avg Score', value: `${stats.avgScore}%`, icon: Trophy },
                { label: 'Avg Duration', value: stats.avgDuration, icon: Clock },
                { label: 'Total XP', value: stats.totalXp, icon: Zap },
              ].map(({ label, value, icon: Icon }) => (
                <div key={label} className="text-center">
                  <div className="flex items-center justify-center gap-1.5 mb-1">
                    <Icon className="w-3.5 h-3.5 text-muted-foreground" />
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{label}</span>
                  </div>
                  <p className="text-xl font-bold text-foreground">{value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Filter & Search */}
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="bg-muted p-1 rounded-full flex items-center">
              {['All Sessions', 'Playground', 'Lead Training'].map((filter) => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={`px-5 py-2 rounded-full text-xs font-bold transition-all duration-150 ${
                    activeFilter === filter
                    ? 'bg-card text-foreground shadow-card border border-border'
                    : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {filter}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-[280px]">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search sessions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-muted border-transparent hover:bg-muted/80 focus:bg-card focus:border-border rounded-full h-10 text-sm"
              />
            </div>
          </div>

          {/* Session List */}
          <div className="space-y-3">
            {loading ? (
              <div className="bg-card rounded-2xl border border-border shadow-card p-16 flex flex-col items-center justify-center text-muted-foreground">
                <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin mb-3"></div>
                <p className="text-sm">Loading sessions...</p>
              </div>
            ) : error ? (
              <div className="bg-card rounded-2xl border border-border shadow-card p-16 text-center">
                <p className="text-destructive mb-4 text-sm">{error}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-primary text-white rounded-xl text-sm font-bold hover:brightness-110"
                >
                  Retry
                </button>
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="bg-card rounded-2xl border border-border shadow-card p-16 text-center text-muted-foreground">
                <p className="text-sm">
                  {searchQuery ? 'No sessions found matching your search.' : 'No sessions yet. Start your first training!'}
                </p>
              </div>
            ) : (
              filteredSessions.map((session) => (
                <div
                  key={`session-${session.id}`}
                  className="bg-card rounded-2xl border border-border shadow-card p-4 flex items-center gap-4 hover:shadow-card-hover transition-all cursor-pointer group"
                  onClick={() => {
                    setSelectedSession(session);
                    setIsModalOpen(true);
                  }}
                >
                  {/* Avatar */}
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    session.type === 'Playground' || session.type === 'AI'
                    ? 'bg-primary/10'
                    : 'bg-muted'
                  }`}>
                    {session.type === 'Playground' || session.type === 'AI' ? (
                      <Star className="w-4 h-4 text-primary" />
                    ) : (
                      <User className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <h3 className="font-bold text-sm text-foreground truncate">{session.title}</h3>
                      {session.type === 'Playground' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-accent/10 text-accent border border-accent/20 shrink-0">
                          Playground
                        </span>
                      )}
                      {session.type === 'AI' && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/10 text-primary border border-primary/20 shrink-0">
                          AI
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {session.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {session.duration}
                      </span>
                      {session.company && (
                        <span className="hidden md:inline truncate">{session.company}</span>
                      )}
                    </div>
                  </div>

                  {/* Score + XP */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className={`text-lg font-bold ${scoreColor(session.score)}`}>{session.score}</p>
                      <p className="text-[10px] font-semibold text-accent">+{session.xp} XP</p>
                    </div>
                    <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Modal */}
        {selectedSession && (
          <SessionDetailModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            session={selectedSession}
            onPracticeAgain={() => router.push('/training')}
          />
        )}
      </AppShell>
    </ProtectedRoute>
  );
}
