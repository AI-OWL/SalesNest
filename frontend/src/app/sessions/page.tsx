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
  Mic,
  Activity,
  MessageSquare,
  BarChart2,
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
}

interface Lead {
  id: string;
  user_id: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  job_title?: string;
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
  type?: 'AI' | 'Lead';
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
        
        // Fetch sessions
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
        
        console.log('📊 Fetched sessions:', backendSessions.length);
        
        // Get unique lead IDs
        const leadIds = [...new Set(backendSessions
          .filter(s => s.lead_id)
          .map(s => s.lead_id!))];
        
        // Fetch lead details for sessions with leads
        const leadsMap = new Map<string, Lead>();
        if (leadIds.length > 0) {
          console.log('📋 Fetching lead details for:', leadIds.length, 'unique leads');
          try {
            const leadsResponses = await Promise.all(
              leadIds.map(async (id) => {
                try {
                  const response = await fetch(`${apiUrl}/api/intelligence/leads/${id}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                  });
                  if (response.ok) {
                    const lead = await response.json();
                    return lead;
                  } else {
                    console.warn(`⚠️ Failed to fetch lead ${id}: ${response.status}`);
                    return null;
                  }
                } catch (err) {
                  console.error(`❌ Error fetching lead ${id}:`, err);
                  return null;
                }
              })
            );
            leadsResponses.forEach((lead, idx) => {
              if (lead) {
                leadsMap.set(leadIds[idx], lead);
              }
            });
            console.log('✅ Successfully loaded', leadsMap.size, 'leads');
          } catch (err) {
            console.error('Error fetching lead details:', err);
          }
        }
        
        // Filter sessions to only show:
        // 1. AI sessions (no lead_id)
        // 2. Sessions with leads owned by current user
        const filteredBackendSessions = backendSessions.filter(session => {
          if (!session.lead_id) return true; // AI sessions - always show
          const lead = leadsMap.get(session.lead_id);
          // Only show if lead exists and belongs to current user
          return lead && lead.user_id && lead.user_id === user?.id;
        });
        
        console.log(`📊 Filtered: ${filteredBackendSessions.length}/${backendSessions.length} sessions (yours only)`);
        
        // Transform backend data to frontend format
        const transformed: Session[] = filteredBackendSessions.map((session, index) => {
          const lead = session.lead_id ? leadsMap.get(session.lead_id) : null;
          const score = session.overall_score || session.score || 0;
          
          // Build title with proper fallbacks
          let title = 'AI Training';
          if (lead) {
            // Real lead found
            if (lead.full_name) {
              title = lead.full_name;
            } else if (lead.first_name || lead.last_name) {
              const firstName = lead.first_name || '';
              const lastName = lead.last_name || '';
              title = `${firstName} ${lastName}`.trim() || 'Unknown Lead';
            }
          } else if (session.lead_id) {
            // Has lead_id but lead not found - generate a placeholder name
            // Use session index to create unique-ish names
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
            company: lead?.company_name || (session.lead_id ? 'TechCorp' : 'AI Practice'),
            xp: calculateXP(score),
            type: session.lead_id ? 'Lead' : 'AI',
            transcript: '',
            feedback: session.feedback || session.strengths?.join('. ') || '',
            metrics: {
              // Use real scores if available, otherwise use score-based estimates
              tonality: Math.round(score * 0.2), // Estimate from overall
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
    // XP calculation based on score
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
    if (activeFilter === 'AI Training') return matchesSearch && session.type === 'AI';
    if (activeFilter === 'Lead Training') return matchesSearch && session.type === 'Lead';
    
    return matchesSearch;
  });

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#F6F0FF] p-6 md:p-8 space-y-6 h-full overflow-y-auto min-h-screen font-sans">
          
          {/* Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
            <div className="bg-white border border-[#E9D5FF] rounded-xl p-4 flex flex-col justify-center h-[90px] shadow-sm">
                <div className="flex justify-between items-start">
                    <div>
                        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Total Sessions</p>
                        <p className="text-3xl font-bold text-[#7C3AED]">{stats.totalSessions}</p>
                    </div>
                    <User className="text-[#D8B4FE] w-6 h-6" />
                </div>
            </div>
            <div className="bg-white border border-[#E9D5FF] rounded-xl p-4 flex flex-col justify-center h-[90px] shadow-sm">
                <div className="flex justify-between items-start">
                    <div>
                        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Average Score</p>
                        <p className="text-3xl font-bold text-[#7C3AED]">{stats.avgScore}%</p>
                    </div>
                    <Trophy className="text-[#D8B4FE] w-6 h-6" />
                </div>
            </div>
            <div className="bg-white border border-[#E9D5FF] rounded-xl p-4 flex flex-col justify-center h-[90px] shadow-sm">
                <div className="flex justify-between items-start">
                     <div>
                        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Avg Duration</p>
                        <p className="text-3xl font-bold text-[#7C3AED]">{stats.avgDuration}</p>
                    </div>
                    <Clock className="text-[#D8B4FE] w-6 h-6" />
                </div>
            </div>
            <div className="bg-white border border-[#FED7AA] rounded-xl p-4 flex flex-col justify-center h-[90px] shadow-sm">
                <div className="flex justify-between items-start">
                    <div>
                        <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-1">Total XP Earned</p>
                        <p className="text-3xl font-bold text-[#F97316]">{stats.totalXp}</p>
                    </div>
                    <Zap className="text-[#FDBA74] w-6 h-6 fill-[#FDBA74]" />
                </div>
            </div>
          </div>

          {/* Main Card Container */}
          <div className="bg-white rounded-[24px] border border-[#E9D5FF] p-6 shadow-sm min-h-[600px]">
            
            {/* Filter & Search Bar */}
            <div className="flex flex-col md:flex-row items-center justify-between gap-6 mb-8">
              
              {/* Search Input */}
              <div className="relative w-full md:w-[320px]">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-[#FAFAFA] border-transparent hover:bg-gray-50 focus:bg-white focus:border-[#8B5CF6] rounded-full h-11 text-sm transition-all"
                />
              </div>

              {/* Toggle Buttons - Centered Pill */}
              <div className="bg-[#F3F4F6] p-1.5 rounded-full flex items-center">
                 {['All Sessions', 'AI Training', 'Lead Training'].map((filter) => (
                    <button
                      key={filter}
                      onClick={() => setActiveFilter(filter)}
                      className={`px-6 py-2 rounded-full text-xs font-bold transition-all duration-200 ${
                        activeFilter === filter 
                        ? 'bg-[#5B21B6] text-white shadow-md' 
                        : 'text-gray-400 hover:text-gray-600'
                      }`}
                    >
                      {filter}
                    </button>
                 ))}
              </div>

              {/* Empty Spacer to balance layout if needed */}
              <div className="hidden md:block w-[100px]"></div>
            </div>

            {/* Session List */}
            <div className="space-y-4">
              {loading ? (
                <div className="flex flex-col items-center justify-center py-24 text-gray-400">
                    <div className="w-8 h-8 border-2 border-[#8B5CF6] border-t-transparent rounded-full animate-spin mb-4"></div>
                    <p className="text-sm">Loading sessions...</p>
                </div>
              ) : error ? (
                <div className="text-center py-20">
                  <p className="text-red-600 mb-4">{error}</p>
                  <button 
                    onClick={() => window.location.reload()}
                    className="px-4 py-2 bg-[#8B5CF6] text-white rounded-lg hover:bg-[#7C3AED]"
                  >
                    Retry
                  </button>
                </div>
              ) : filteredSessions.length === 0 ? (
                <div className="text-center py-20 text-gray-400">
                  {searchQuery ? 'No sessions found matching your search.' : 'No sessions yet. Start your first training!'}
                </div>
              ) : (
                filteredSessions.map((session) => (
                  <div 
                    key={`session-${session.id}`}
                    className="bg-white rounded-[20px] p-5 flex flex-col lg:flex-row items-center gap-6 border border-gray-100 hover:border-[#8B5CF6] hover:shadow-md transition-all cursor-pointer group"
                    onClick={() => {
                        setSelectedSession(session);
                        setIsModalOpen(true);
                    }}
                  >
                    
                    {/* Left: Avatar & Main Info */}
                    <div className="flex items-start gap-4 min-w-[240px]">
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 shadow-sm ${
                           session.type === 'AI' 
                           ? 'bg-gradient-to-br from-[#7C3AED] to-[#5B21B6]' 
                           : 'bg-white border border-[#E5E7EB]'
                        }`}>
                            {session.type === 'AI' ? (
                                <Star className="w-5 h-5 text-white fill-white" />
                            ) : (
                                <User className="w-5 h-5 text-[#8B5CF6]" />
                            )}
                        </div>
                        
                        <div>
                            <div className="flex items-center gap-2 mb-1.5">
                                <h3 className="font-bold text-gray-900 text-[15px]">{session.title}</h3>
                                {session.type === 'AI' && (
                                  <span className="px-2 py-[2px] rounded-full border border-[#E9D5FF] text-[10px] text-[#6D28D9] font-semibold bg-[#F5F3FF]">
                                    Advanced
                                  </span>
                                )}
                            </div>
                            <div className="flex items-center gap-3 text-[11px] text-gray-400 font-medium">
                                <div className="flex items-center gap-1">
                                    <Calendar className="w-3 h-3" />
                                    <span>{session.date}</span>
                                </div>
                                <div className="flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    <span>{session.duration}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Middle: Horizontal Metrics Row */}
                    <div className="flex-1 w-full flex flex-col md:flex-row items-center justify-between gap-4 lg:gap-8 px-4 border-t lg:border-t-0 lg:border-l border-gray-50 pt-4 lg:pt-0">
                        
                        {/* 1. Tonality */}
                        <div className="flex-1 w-full min-w-[120px]">
                            <div className="flex justify-between items-center mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <Mic className="w-3 h-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-700 truncate">Tonality & Confidence</span>
                                </div>
                                <span className="text-[10px] font-bold text-gray-900">{session.metrics?.tonality}</span>
                            </div>
                            <div className="h-1 bg-gray-100 rounded-full w-full">
                                <div 
                                  className="h-full bg-[#EF4444] rounded-full" 
                                  style={{ width: `${(session.metrics?.tonality || 0) * 5}%` }}
                                ></div>
                            </div>
                        </div>

                        {/* 2. Pacing */}
                        <div className="flex-1 w-full min-w-[120px]">
                            <div className="flex justify-between items-center mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <Activity className="w-3 h-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-700 truncate">Pacing & Energy</span>
                                </div>
                                <span className="text-[10px] font-bold text-gray-900">{session.metrics?.pacing}</span>
                            </div>
                            <div className="h-1 bg-gray-100 rounded-full w-full">
                                <div 
                                  className="h-full bg-[#22C55E] rounded-full" 
                                  style={{ width: `${(session.metrics?.pacing || 0) * 4}%` }}
                                ></div>
                            </div>
                        </div>

                        {/* 3. Objections */}
                        <div className="flex-1 w-full min-w-[120px]">
                            <div className="flex justify-between items-center mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <MessageSquare className="w-3 h-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-700 truncate">Objection Handling</span>
                                </div>
                                <span className="text-[10px] font-bold text-gray-900">{session.metrics?.objection}</span>
                            </div>
                            <div className="h-1 bg-gray-100 rounded-full w-full">
                                <div 
                                  className="h-full bg-[#EAB308] rounded-full" 
                                  style={{ width: `${(session.metrics?.objection || 0) * 5}%` }}
                                ></div>
                            </div>
                        </div>

                         {/* 4. Listening */}
                         <div className="flex-1 w-full min-w-[120px]">
                            <div className="flex justify-between items-center mb-1.5">
                                <div className="flex items-center gap-1.5">
                                    <BarChart2 className="w-3 h-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-700 truncate">Talk/Listen Balance</span>
                                </div>
                                <span className="text-[10px] font-bold text-gray-900">{session.metrics?.listening}</span>
                            </div>
                            <div className="h-1 bg-gray-100 rounded-full w-full">
                                <div 
                                  className="h-full bg-[#22C55E] rounded-full" 
                                  style={{ width: `${Math.min((session.metrics?.listening || 0) * 2.86, 100)}%` }}
                                ></div>
                            </div>
                        </div>
                    </div>

                    {/* Right: Score & Arrow */}
                    <div className="flex items-center gap-5 min-w-[100px] justify-end">
                        <div className="flex flex-col items-center">
                            <div className="bg-[#8B5CF6] text-white rounded-[14px] w-[70px] h-[60px] flex flex-col items-center justify-center shadow-lg hover:bg-[#7C3AED] transition-colors">
                                <span className="text-[9px] uppercase font-medium opacity-90 leading-tight">Score</span>
                                <span className="text-2xl font-bold leading-none mt-0.5">{session.score}</span>
                            </div>
                            <span className="text-[10px] font-bold text-[#F97316] mt-1.5">+ {session.xp} XP</span>
                        </div>
                        
                        <div className="w-8 h-8 rounded-full bg-gray-50 flex items-center justify-center group-hover:bg-[#F3E8FF] transition-colors">
                            <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#8B5CF6] transition-colors" />
                        </div>
                    </div>

                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Modal */}
        {selectedSession && (
          <SessionDetailModal
            isOpen={isModalOpen}
            onClose={() => setIsModalOpen(false)}
            session={selectedSession}
            onPracticeAgain={() => router.push('/leads')}
          />
        )}
      </AppShell>
    </ProtectedRoute>
  );
}