'use client';

/**
 * Training Session Results Page
 *
 * Matches the specific wireframe design:
 * - Circular Overall Score
 * - Linear Metric Breakdown
 * - Split Strengths/Improvements cards
 * - AI Feedback Section
 */

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { 
  ArrowLeft, 
  CheckCircle2, 
  Eye, 
  Sparkles,
  ChevronRight,
  Mic,
  Clock,
  Target,
  BarChart2
} from 'lucide-react';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { useAuthStore } from '@/store/authStore';
import { useGamificationStore } from '@/store/gamificationStore';

interface SessionScores {
  overall: number;
  tonality: number;
  pacing: number;
  objection_handling: number;
  talk_listen_ratio: number;
}

export default function ResultsPage() {
  const router = useRouter();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { getToken } = useAuthStore();
  const { refresh } = useGamificationStore();

  const [scores, setScores] = useState<SessionScores | null>(null);
  const [sessionData, setSessionData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [strengths, setStrengths] = useState<string[]>([]);
  const [improvements, setImprovements] = useState<string[]>([]);
  const [feedbackText, setFeedbackText] = useState<string>('');

  // Fetch scores on mount
  useEffect(() => {
    const fetchScores = async () => {
      try {
        setLoading(true);
        const token = await getToken();
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

        // Try to get existing scores first
        let response = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/scores`, {
          headers: { 'Authorization': `Bearer ${token}` },
        });

        // If no scores, calculate them (POST)
        if (!response.ok) {
          response = await fetch(`${apiUrl}/api/scoring/sessions/${sessionId}/score`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` },
          });
        }

        if (response.ok) {
          const data = await response.json();
          
          setScores({
            overall: Math.round(data.scores.overall),
            tonality: Math.round(data.scores.tonality),
            pacing: Math.round(data.scores.pacing),
            objection_handling: Math.round(data.scores.objection_handling),
            talk_listen_ratio: Math.round(data.scores.talk_listen_ratio),
          });

          setStrengths(data.strengths || []);
          setImprovements(data.improvements || []);
          setFeedbackText(data.feedback || "Great effort! Focus on maintaining a steady pace and addressing objections with more specific examples next time.");

          // Mock session metadata if not returned
          const metrics = data.metrics || {};
          setSessionData({
            leadName: "Sarah", // Should come from API
            company: "TechCorp Inc.", // Should come from API
            difficulty: "Advanced",
            persona: "Persona 1"
          });

          // Trigger gamification update
          if (data.xp_awarded) refresh();
        }
      } catch (error) {
        console.error('Error fetching scores:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchScores();
  }, [sessionId, getToken, refresh]);

  // Helper for progress bar color
  const getProgressColor = (score: number) => {
    if (score >= 80) return 'bg-[#22C55E]'; // Green
    if (score >= 50) return 'bg-[#EAB308]'; // Yellow
    return 'bg-[#EF4444]'; // Red
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <AppShell>
           <div className="flex h-screen items-center justify-center bg-[#F9FAFB]">
              <div className="flex flex-col items-center gap-4">
                 <div className="w-12 h-12 border-4 border-[#8B5CF6] border-t-transparent rounded-full animate-spin"></div>
                 <p className="text-gray-500 font-medium">Calculating results...</p>
              </div>
           </div>
        </AppShell>
      </ProtectedRoute>
    );
  }

  // Fallback data if API fails to prevent crash
  const safeScores = scores || { overall: 0, tonality: 0, pacing: 0, objection_handling: 0, talk_listen_ratio: 0 };
  const leadName = sessionData?.leadName || "Lead";
  const company = sessionData?.company || "Company";

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="bg-[#F9FAFB] min-h-screen p-8 font-sans">
          
          {/* --- HEADER --- */}
          <div className="flex flex-col gap-6 mb-8">
            <div className="flex items-start gap-4">
              <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                <ArrowLeft className="w-6 h-6 text-[#7C3AED]" />
              </button>
              <div>
                <h1 className="text-2xl font-bold text-[#7C3AED] uppercase tracking-wide">PRACTICE RESULTS</h1>
                <p className="text-gray-500">Training session with {leadName} at {company}</p>
              </div>
            </div>

            {/* Progress Stepper & Action */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 ml-12">
               {/* Stepper */}
               <div className="flex items-center gap-4 text-sm font-medium">
                  <div className="flex items-center gap-2 text-gray-400">
                    <CheckCircle2 className="w-5 h-5 text-[#8B5CF6]" />
                    <span className="text-gray-600">Prep</span>
                  </div>
                  <div className="w-12 h-[1px] bg-gray-300"></div>
                  <div className="flex items-center gap-2 text-gray-400">
                    <CheckCircle2 className="w-5 h-5 text-[#8B5CF6]" />
                    <span className="text-gray-600">Call</span>
                  </div>
                  <div className="w-12 h-[1px] bg-gray-300"></div>
                  <div className="flex items-center gap-2 text-[#7C3AED]">
                    <CheckCircle2 className="w-5 h-5 fill-[#7C3AED] text-white" />
                    <span className="font-bold">Results</span>
                  </div>
               </div>

               {/* Transcript Button */}
               <button className="flex items-center gap-2 px-4 py-2 bg-[#8B5CF6] text-white text-sm font-medium rounded-full hover:bg-[#7C3AED] transition-colors shadow-sm">
                  <Eye className="w-4 h-4" />
                  View Transcript
               </button>
            </div>
          </div>

          {/* --- MAIN CONTENT CARD --- */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-8">
            
            {/* 1. TOP SECTION: SCORE & BREAKDOWN */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pb-8 border-b border-gray-100">
               
               {/* Left: Overall Score (Donut Chart) */}
               <div className="flex flex-col items-center justify-center p-4 border-r-0 lg:border-r border-gray-100">
                  <h3 className="text-sm font-bold text-gray-800 uppercase mb-6 tracking-wide">OVERALL PERFORMANCE</h3>
                  
                  {/* Circular Progress CSS implementation */}
                  <div className="relative w-48 h-48 mb-6">
                     <svg className="w-full h-full transform -rotate-90">
                        {/* Background Circle */}
                        <circle
                          cx="96"
                          cy="96"
                          r="80"
                          stroke="currentColor"
                          strokeWidth="12"
                          fill="transparent"
                          className="text-gray-100"
                        />
                        {/* Progress Circle */}
                        <circle
                          cx="96"
                          cy="96"
                          r="80"
                          stroke="url(#gradient)"
                          strokeWidth="12"
                          fill="transparent"
                          strokeDasharray={502} // 2 * PI * 80
                          strokeDashoffset={502 - (502 * safeScores.overall) / 100}
                          strokeLinecap="round"
                          className="transition-all duration-1000 ease-out"
                        />
                        <defs>
                           <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                              <stop offset="0%" stopColor="#C084FC" />
                              <stop offset="100%" stopColor="#7C3AED" />
                           </linearGradient>
                        </defs>
                     </svg>
                     {/* Center Text */}
                     <div className="absolute inset-0 flex flex-col items-center justify-center text-[#7C3AED]">
                        <span className="text-5xl font-bold">{safeScores.overall}%</span>
                        <span className="text-xs font-semibold uppercase tracking-wider text-gray-400 mt-1">Score</span>
                     </div>
                  </div>

                  <div className="px-6 py-1.5 rounded-full border border-gray-200 text-sm font-bold text-gray-700 shadow-sm">
                     {safeScores.overall >= 80 ? 'Excellent' : safeScores.overall >= 60 ? 'Very Good' : 'Good Effort'}
                  </div>
               </div>

               {/* Right: Score Breakdown */}
               <div className="lg:col-span-2 px-4">
                  <h3 className="text-sm font-bold text-gray-800 uppercase mb-6 tracking-wide">SCORE BREAKDOWN</h3>
                  
                  <div className="space-y-6">
                     {/* Metric 1 */}
                     <div>
                        <div className="flex justify-between items-center mb-2">
                           <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <Mic className="w-4 h-4 text-gray-400" />
                              Tonality & Confidence
                           </div>
                           <span className="font-bold text-gray-900">{safeScores.tonality}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full ${getProgressColor(safeScores.tonality)}`} style={{ width: `${safeScores.tonality}%` }}></div>
                        </div>
                     </div>

                     {/* Metric 2 */}
                     <div>
                        <div className="flex justify-between items-center mb-2">
                           <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <Clock className="w-4 h-4 text-gray-400" />
                              Pacing & Energy
                           </div>
                           <span className="font-bold text-gray-900">{safeScores.pacing}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full ${getProgressColor(safeScores.pacing)}`} style={{ width: `${safeScores.pacing}%` }}></div>
                        </div>
                     </div>

                     {/* Metric 3 */}
                     <div>
                        <div className="flex justify-between items-center mb-2">
                           <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <Target className="w-4 h-4 text-gray-400" />
                              Objection Handling
                           </div>
                           <span className="font-bold text-gray-900">{safeScores.objection_handling}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full ${getProgressColor(safeScores.objection_handling)}`} style={{ width: `${safeScores.objection_handling}%` }}></div>
                        </div>
                     </div>

                     {/* Metric 4 */}
                     <div>
                        <div className="flex justify-between items-center mb-2">
                           <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                              <BarChart2 className="w-4 h-4 text-gray-400" />
                              Talk/Listen Balance
                           </div>
                           <span className="font-bold text-gray-900">{safeScores.talk_listen_ratio}</span>
                        </div>
                        <div className="h-2 w-full bg-gray-100 rounded-full overflow-hidden">
                           <div className={`h-full rounded-full ${getProgressColor(safeScores.talk_listen_ratio)}`} style={{ width: `${safeScores.talk_listen_ratio}%` }}></div>
                        </div>
                     </div>
                  </div>

                  {/* Metadata Footer */}
                  <div className="flex gap-4 mt-8">
                     <div className="px-4 py-2 bg-gray-50 rounded-lg">
                        <span className="text-xs text-gray-500 block">Difficulty Level</span>
                        <span className="text-sm font-bold text-gray-800">{sessionData?.difficulty || 'Intermediate'}</span>
                     </div>
                     <div className="px-4 py-2 bg-gray-50 rounded-lg">
                        <span className="text-xs text-gray-500 block">Personality</span>
                        <span className="text-sm font-bold text-gray-800">{sessionData?.persona || 'Expressive'}</span>
                     </div>
                  </div>
               </div>
            </div>

            {/* 2. MIDDLE SECTION: STRENGTHS & IMPROVEMENTS */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               
               {/* Strengths */}
               <div className="border border-[#F3E8FF] rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-bold text-gray-800 uppercase mb-4 tracking-wide">STRENGTHS</h3>
                  <div className="space-y-3">
                     {strengths.length > 0 ? strengths.map((str, idx) => (
                        <div key={idx} className="bg-[#F6F0FF] p-4 rounded-lg">
                           <p className="text-sm font-bold text-[#6D28D9] mb-1">Strength Point {idx + 1}</p>
                           <p className="text-xs text-gray-600 leading-relaxed">{str}</p>
                        </div>
                     )) : (
                        <div className="bg-[#F6F0FF] p-4 rounded-lg">
                           <p className="text-sm font-bold text-[#6D28D9] mb-1">General Performance</p>
                           <p className="text-xs text-gray-600 leading-relaxed">Good overall flow and conversation management.</p>
                        </div>
                     )}
                  </div>
               </div>

               {/* Improvements */}
               <div className="border border-[#FFEDD5] rounded-xl p-5 bg-white">
                  <h3 className="text-sm font-bold text-gray-800 uppercase mb-4 tracking-wide">AREAS FOR IMPROVEMENT</h3>
                  <div className="space-y-3">
                     {improvements.length > 0 ? improvements.map((imp, idx) => (
                        <div key={idx} className="bg-[#FFF7ED] p-4 rounded-lg">
                           <p className="text-sm font-bold text-[#C2410C] mb-1">Focus Area {idx + 1}</p>
                           <p className="text-xs text-gray-600 leading-relaxed">{imp}</p>
                        </div>
                     )) : (
                        <div className="bg-[#FFF7ED] p-4 rounded-lg">
                           <p className="text-sm font-bold text-[#C2410C] mb-1">Deeper Discovery</p>
                           <p className="text-xs text-gray-600 leading-relaxed">Try asking more open-ended questions to uncover needs.</p>
                        </div>
                     )}
                  </div>
               </div>
            </div>

            {/* 3. BOTTOM SECTION: AI FEEDBACK */}
            <div className="bg-[#EFF6FF] rounded-xl p-6 border border-[#DBEAFE]">
               <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-5 h-5 text-[#3B82F6]" fill="#3B82F6" />
                  <h3 className="text-sm font-bold text-[#1E40AF] uppercase tracking-wide">AI FEEDBACK</h3>
               </div>
               <div className="space-y-2">
                  <p className="text-sm font-bold text-[#1E3A8A]">Session Summary</p>
                  <p className="text-sm text-[#475569] leading-relaxed">
                     {feedbackText}
                  </p>
               </div>
            </div>

          </div>

          {/* --- FOOTER ACTION --- */}
          <div className="mt-8 flex justify-center">
             <button 
               onClick={() => router.push('/training')}
               className="bg-[#7C3AED] hover:bg-[#6D28D9] text-white text-lg font-bold py-4 px-12 rounded-full shadow-lg shadow-purple-200 transition-all transform hover:scale-105 flex items-center gap-2"
             >
               PRACTICE AGAIN <ChevronRight className="w-5 h-5" />
             </button>
          </div>

        </div>
      </AppShell>
    </ProtectedRoute>
  );
}