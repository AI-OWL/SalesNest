import { X, Trophy, Mic, Clock, MessageSquare, BarChart2, Sparkles, ChevronRight, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface SessionDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: {
    id: number;
    title: string;
    score: number;
    transcript?: string;
    metrics?: {
      clarity: number;
      confidence: number;
      pace: number;
      engagement: number;
    };
    feedback?: string;
  };
  onPracticeAgain?: () => void;
}

export function SessionDetailModal({ 
  isOpen, 
  onClose, 
  session,
  onPracticeAgain 
}: SessionDetailModalProps) {
  if (!isOpen) return null;

  // 1. Safe Defaults
  const defaultMetrics = {
    clarity: 85,
    confidence: 78,
    pace: 90,
    engagement: 82
  };
  const metrics = session.metrics || defaultMetrics;

  // 2. Map Backend Metrics to Wireframe Labels
  const uiMetrics = [
    { 
      label: "Tonality & Confidence", 
      value: metrics.confidence, 
      color: "bg-[#F59E0B]", // Yellow/Orange
      icon: Mic 
    },
    { 
      label: "Pacing & Energy", 
      value: metrics.pace, 
      color: "bg-[#22C55E]", // Green
      icon: Clock 
    },
    { 
      label: "Objection Handling", 
      value: metrics.clarity,
      color: "bg-[#22C55E]", 
      icon: MessageSquare 
    },
    { 
      label: "Talk/Listen Balance", 
      value: metrics.engagement, 
      color: "bg-[#22C55E]", 
      icon: BarChart2 
    }
  ];

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 font-sans">
      <div className="bg-white rounded-[24px] w-full max-w-[800px] max-h-[95vh] overflow-hidden shadow-2xl flex flex-col">
        
        {/* --- Header --- */}
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
          <h2 className="text-lg font-bold text-gray-800 tracking-tight">AI PRACTICE SESSION DETAILS</h2>
          <button 
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* --- Scrollable Content --- */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 bg-white">
          
          {/* 1. Hero Score Section (FIXED: Removed duplicate background Trophy) */}
          <div className="relative bg-gradient-to-r from-[#7C3AED] to-[#5B21B6] rounded-2xl p-6 text-white overflow-hidden shadow-lg flex items-center justify-between">
            {/* Left: Score */}
            <div className="relative z-10">
                <div className="flex items-start gap-3 mb-1">
                    <span className="text-sm font-medium opacity-90">Overall Score</span>
                </div>
                <div className="flex items-baseline gap-2">
                    <span className="text-6xl font-bold leading-none tracking-tighter">{session.score}</span>
                    <span className="text-xl opacity-60 font-medium">/100</span>
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-md px-3 py-1 rounded-full border border-white/10">
                    <Zap className="w-3.5 h-3.5 text-[#FDBA74] fill-[#FDBA74]" />
                    <span className="text-xs font-bold text-[#FDBA74]">+450 XP EARNED</span>
                </div>
            </div>

            {/* Right: Trophy Illustration - CLEANED UP */}
            <div className="relative z-10 mr-4">
                <Trophy className="w-20 h-20 text-white fill-white/10" />
            </div>

            {/* Background Decor */}
            <div className="absolute right-0 top-0 w-64 h-full bg-gradient-to-l from-white/10 to-transparent pointer-events-none"></div>
          </div>

          {/* 2. Info & Metrics Grid */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            
            {/* Left: Session Info */}
            <div className="md:col-span-5 space-y-4 pt-2">
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">SESSION INFO</h3>
                <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500 font-medium">Type:</span>
                        <span className="font-bold text-gray-900">AI Training</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500 font-medium">Persona:</span>
                        <span className="font-bold text-gray-900">{session.title}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500 font-medium">Difficulty:</span>
                        <span className="font-bold text-gray-900">Advanced</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500 font-medium">Date:</span>
                        <span className="font-bold text-gray-900">Jan 14, 2026</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-gray-500 font-medium">Duration:</span>
                        <span className="font-bold text-gray-900">8m 42s</span>
                    </div>
                </div>
            </div>

            {/* Right: Metrics Bars */}
            <div className="md:col-span-7 bg-gray-50 rounded-xl p-5 border border-gray-100">
                 <div className="space-y-5">
                    {uiMetrics.map((metric, idx) => (
                        <div key={idx}>
                            <div className="flex justify-between items-center mb-1.5">
                                <div className="flex items-center gap-2">
                                    <metric.icon className="w-4 h-4 text-gray-400" />
                                    <span className="text-xs font-bold text-gray-700">{metric.label}</span>
                                </div>
                                <span className="text-sm font-bold text-gray-900">{metric.value}</span>
                            </div>
                            <div className="h-1.5 w-full bg-gray-200 rounded-full overflow-hidden">
                                <div 
                                    className={`h-full rounded-full ${metric.color}`} 
                                    style={{ width: `${metric.value}%` }} 
                                />
                            </div>
                        </div>
                    ))}
                 </div>
            </div>
          </div>

          <div className="h-px bg-gray-100 w-full"></div>

          {/* 3. Strengths Section */}
          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">STRENGTHS</h3>
            <div className="space-y-3">
                <div className="bg-[#F5F3FF] border border-[#E9D5FF] p-4 rounded-xl flex gap-3">
                    <div className="mt-0.5">
                       <MessageSquare className="w-5 h-5 text-[#8B5CF6]" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-gray-900 mb-1">Excellent Objection Handling</h4>
                        <p className="text-xs text-gray-600 leading-relaxed">Successfully addressed pricing concerns with ROI data and case studies.</p>
                    </div>
                </div>
                <div className="bg-[#F5F3FF] border border-[#E9D5FF] p-4 rounded-xl flex gap-3">
                    <div className="mt-0.5">
                       <Sparkles className="w-5 h-5 text-[#8B5CF6]" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-gray-900 mb-1">Strong Rapport Building</h4>
                        <p className="text-xs text-gray-600 leading-relaxed">Adapted communication style to match expressive personality effectively.</p>
                    </div>
                </div>
            </div>
          </div>

          {/* 4. Improvement Section */}
          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">AREAS FOR IMPROVEMENT</h3>
            <div className="space-y-3">
                <div className="bg-[#FFFBEB] border border-[#FEF3C7] p-4 rounded-xl flex gap-3">
                    <div className="mt-0.5">
                       <MessageSquare className="w-5 h-5 text-[#D97706]" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-gray-900 mb-1">Closing Techniques</h4>
                        <p className="text-xs text-gray-600 leading-relaxed">Consider using more direct closing questions when dealing with expressive buyers.</p>
                    </div>
                </div>
                 <div className="bg-[#FFFBEB] border border-[#FEF3C7] p-4 rounded-xl flex gap-3">
                    <div className="mt-0.5">
                       <BarChart2 className="w-5 h-5 text-[#D97706]" />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-gray-900 mb-1">Product Knowledge</h4>
                        <p className="text-xs text-gray-600 leading-relaxed">Strengthen understanding of Enterprise Software technical features for deeper conversations.</p>
                    </div>
                </div>
            </div>
          </div>

          {/* 5. AI Feedback Blue Box */}
          <div className="bg-[#EFF6FF] border border-[#BFDBFE] p-5 rounded-xl flex gap-4">
             <div className="bg-blue-100 p-2 rounded-lg h-fit">
                 <Sparkles className="w-5 h-5 text-[#2563EB]" />
             </div>
             <div>
                 <h4 className="text-sm font-bold text-[#1E40AF] mb-1">AI FEEDBACK</h4>
                 <p className="text-xs text-[#1E3A8A] leading-relaxed">
                    {session.feedback || "Excellent Objection Handling: Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam."}
                 </p>
             </div>
          </div>

        </div>

        {/* --- Footer --- */}
        <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 rounded-b-[24px]">
          <Button 
            variant="outline" 
            onClick={onClose}
            className="px-6 rounded-xl border-gray-300 text-gray-600 font-bold hover:bg-gray-100 h-11"
          >
            Close
          </Button>
          <Button 
            onClick={() => {
              onPracticeAgain?.();
              onClose();
            }}
            className="px-6 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-white font-bold h-11 flex items-center gap-2 shadow-lg shadow-purple-200"
          >
            PRACTICE AGAIN
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>

      </div>
    </div>
  );
}