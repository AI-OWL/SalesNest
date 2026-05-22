'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { 
  Play, 
  Mic2, 
  BarChart3, 
  Calendar, 
  ChevronRight, 
  Sparkles,
  Search,
  Filter,
  MessageSquareQuote,
  CheckCircle2, 
  Trophy
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { FloorRoomIcon, floorRoomKeyFromModuleIndex } from '@/features/hatch-course-rooms/components/FloorRoomIcon';
import { authFetch } from '@/lib/api/authFetch';
import { Skeleton } from '@/components/ui/skeleton';

/* ─── Types ────────────────────────────────────────────────────────────── */
interface SessionRecord {
  id: string;
  roomName: string;
  roomIndex: number;
  date: string;
  score: number;
  duration: string;
  feedbackSnippet: string;
  status: 'reviewed' | 'pending';
}

/* ─── Sub-Components ────────────────────────────────────────────────────── */

function PerformancePill({ label, value, icon: Icon }: any) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3 border-r border-white/5 last:border-r-0">
      <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-500">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <p className="text-xl font-bold text-white leading-none">{value}</p>
    </div>
  );
}

function SessionCard({ session }: { session: SessionRecord }) {
  const isExcellent = session.score >= 85;
  const isGood = session.score >= 70;

  return (
    <motion.div 
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="group flex flex-col md:flex-row items-center gap-6 p-4 rounded-2xl bg-[#181a1f] border border-white/5 hover:border-primary/20 transition-all"
    >
      <div className="shrink-0">
        <FloorRoomIcon 
          roomKey={floorRoomKeyFromModuleIndex(session.roomIndex)} 
          variant={isExcellent ? 'completed' : 'active'} 
          size={80} 
        />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3 mb-1">
          <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors">
            {session.roomName}
          </h3>
          <span className={cn(
            "text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-tighter",
            isExcellent ? "bg-green-500/10 text-green-500" : isGood ? "bg-blue-500/10 text-blue-400" : "bg-slate-800 text-slate-400"
          )}>
            Score: {session.score}%
          </span>
        </div>
        
        <div className="flex items-center gap-4 text-xs text-slate-500 mb-3">
          <div className="flex items-center gap-1"><Calendar className="h-3 w-3" /> {session.date}</div>
          <div className="flex items-center gap-1"><Mic2 className="h-3 w-3" /> {session.duration}</div>
          {session.status === 'reviewed' && (
            <div className="flex items-center gap-1 text-primary"><Sparkles className="h-3 w-3" /> Feedback ready</div>
          )}
        </div>

        <div className="flex items-start gap-2 p-2.5 rounded-xl bg-white/[0.02] border border-white/5">
           <MessageSquareQuote className="h-3.5 w-3.5 text-slate-600 shrink-0 mt-0.5" />
           <p className="text-[11px] text-slate-400 italic line-clamp-1">
             {session.feedbackSnippet ? `"${session.feedbackSnippet}"` : "Session analysis complete. Open details to review coaching notes."}
           </p>
        </div>
      </div>

      <div className="flex gap-2 w-full md:w-auto">
        <Button variant="secondary" size="sm" className="flex-1 md:flex-none rounded-xl h-10 font-bold bg-white/5 border-white/5 hover:bg-white/10">
          <Play className="h-3.5 w-3.5 mr-2 fill-current" /> Listen
        </Button>
        <Button asChild size="sm" className="flex-1 md:flex-none rounded-xl h-10 font-bold bg-primary hover:bg-primary/90">
          <Link href={`/hatch/learn/sessions/${session.id}`}>Details</Link>
        </Button>
      </div>
    </motion.div>
  );
}

/* ─── Main Page ──────────────────────────────────────────────────────────── */

export default function SalesRepSessionsPage() {
  const { user } = useAuthStore();
  const { summary: gamSummary } = useGamificationStore();
  const [search, setSearch] = useState('');

  const { data: rawSessions, isLoading } = useQuery({
    queryKey: ['salesrep-sessions', user?.id],
    queryFn: async () => {
      const res = await authFetch<any[]>('/api/training/sessions?limit=20');
      if (res.error) throw new Error(res.error);
      return res.data || [];
    },
    enabled: !!user?.id,
  });

  const sessions: SessionRecord[] = useMemo(() => {
    if (!rawSessions) return [];
    return rawSessions.map((s, idx) => ({
      id: s.id,
      roomName: s.module_name || s.lead_name || 'Practice Session',
      roomIndex: s.module_order_index ?? idx,
      date: new Date(s.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      score: Math.round(s.score || 0),
      duration: s.duration_seconds ? `${Math.floor(s.duration_seconds / 60)}m ${s.duration_seconds % 60}s` : '--',
      feedbackSnippet: s.ai_headline || '',
      status: s.analysis_status === 'completed' ? 'reviewed' : 'pending',
    }));
  }, [rawSessions]);

  const filteredSessions = useMemo(() => 
    sessions.filter(s => s.roomName.toLowerCase().includes(search.toLowerCase())), 
    [sessions, search]
  );

  const avgProficiency = useMemo(() => {
    if (!sessions.length) return 0;
    return Math.round(sessions.reduce((acc, s) => acc + s.score, 0) / sessions.length);
  }, [sessions]);

  const bestRoom = useMemo(() => {
    if (!sessions.length) return '--';
    return sessions.reduce((prev, current) => (prev.score > current.score) ? prev : current).roomName;
  }, [sessions]);

  return (
    <HatchLearnDashboardShell>
      <div className="max-w-[1400px] mx-auto space-y-8 pb-20">
        
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-white mb-1">My Sessions</h1>
            <p className="text-sm text-slate-400">Review your practice recordings and Hatch coaching insights.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
              <input 
                type="text" 
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rooms..." 
                className="bg-[#181a1f] border border-white/5 rounded-xl h-10 pl-9 pr-4 text-xs focus:outline-none focus:border-primary/50 transition-colors w-48"
              />
            </div>
            <Button variant="outline" size="sm" className="rounded-xl border-white/5 bg-white/5 h-10 px-4">
              <Filter className="h-3.5 w-3.5 mr-2" /> Filter
            </Button>
          </div>
        </header>

        <div className="bg-[#181a1f] border border-white/5 rounded-2xl flex flex-wrap overflow-hidden shadow-xl">
          <PerformancePill label="Avg Proficiency" value={isLoading ? "..." : `${avgProficiency}%`} icon={BarChart3} />
          <PerformancePill label="Total Attempts" value={gamSummary?.total_sessions || sessions.length} icon={Mic2} />
          <PerformancePill label="Best Room" value={isLoading ? "..." : bestRoom} icon={Trophy} />
          
          <div className="flex-1 flex flex-col justify-center px-8 py-4 bg-white/[0.02]">
             <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-xl bg-green-500/10 flex items-center justify-center border border-green-500/20">
                  <CheckCircle2 className="h-4 w-4 text-green-500" />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Mastery Status</p>
                  <p className="text-sm font-bold text-white italic">
                    {avgProficiency > 80 ? '"Ready for Boardroom"' : '"Developing Foundations"'}
                  </p>
                </div>
             </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center gap-4 px-2">
             <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground/60">Practice Archive</h3>
             <div className="h-px flex-1 bg-white/5" />
          </div>

          <div className="grid grid-cols-1 gap-4">
            {isLoading ? (
              [...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-2xl" />)
            ) : filteredSessions.length > 0 ? (
              filteredSessions.map((session) => (
                <SessionCard key={session.id} session={session} />
              ))
            ) : (
              <div className="py-12 text-center">
                <p className="text-slate-500">No practice sessions found.</p>
              </div>
            )}
          </div>

          {sessions.length >= 20 && (
            <div className="flex justify-center pt-4">
              <Button variant="ghost" className="text-xs font-bold text-slate-500 hover:text-white uppercase tracking-widest">
                Load Older Sessions
              </Button>
            </div>
          )}
        </div>
      </div>
    </HatchLearnDashboardShell>
  );
}