'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { 
  Mic,
  MicOff,
  Phone,
  X,
  Zap,
  Target,
  Clock,
  Volume2
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

const PERSONAS: Record<number, any> = {
  1: { name: 'Friendly Fred', initial: 'FF', color: 'bg-green-500' },
  2: { name: 'Curious Carol', initial: 'CC', color: 'bg-green-500' },
  3: { name: 'Busy Brian', initial: 'BB', color: 'bg-yellow-500' },
  4: { name: 'Skeptical Sarah', initial: 'SS', color: 'bg-yellow-500' },
  5: { name: 'Budget Bob', initial: 'BB', color: 'bg-yellow-500' },
  6: { name: 'Defensive Diana', initial: 'DD', color: 'bg-orange-500' },
  7: { name: 'Aggressive Alex', initial: 'AA', color: 'bg-orange-500' },
  8: { name: 'Distracted Dave', initial: 'DD', color: 'bg-orange-500' },
  9: { name: 'Executive Emma', initial: 'EE', color: 'bg-red-500' },
  10: { name: 'Master Negotiator Nick', initial: 'NN', color: 'bg-red-500' },
};

export default function SkillPracticePage() {
  const router = useRouter();
  const params = useParams();
  const skillId = params.skillId as string;
  const level = parseInt(params.level as string);
  
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [sessionTime, setSessionTime] = useState(0);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [showEndModal, setShowEndModal] = useState(false);

  const persona = PERSONAS[level] || PERSONAS[1];

  // Timer
  useEffect(() => {
    if (isActive) {
      const interval = setInterval(() => {
        setSessionTime(prev => prev + 1);
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [isActive]);

  // Auto-start after 3 seconds
  useEffect(() => {
    const timer = setTimeout(() => {
      setIsActive(true);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  // Mock AI speaking simulation
  useEffect(() => {
    if (isActive) {
      const speakingInterval = setInterval(() => {
        setIsAISpeaking(prev => !prev);
      }, 4000);
      return () => clearInterval(speakingInterval);
    }
  }, [isActive]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleEnd = () => {
    setShowEndModal(true);
    setIsActive(false);
  };

  const handleFinishAndGrade = () => {
    router.push(`/ai-practice/${skillId}/practice/${level}/results`);
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-gradient-to-br from-teal-50 to-cyan-50 flex flex-col">
        
        {/* Header */}
        <header className="p-6 flex justify-between items-center bg-white/80 backdrop-blur-sm border-b border-teal-100">
          <div className="flex items-center gap-4">
            <Badge variant="outline" className="text-base font-mono border-teal-600 text-teal-700">
              <Clock className="w-4 h-4 mr-2" />
              {formatTime(sessionTime)}
            </Badge>
            <Badge className="bg-teal-600 text-white text-sm">
              Level {level}
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <Badge
              variant={isActive ? 'default' : 'secondary'}
              className={`gap-2 ${isActive ? 'bg-red-500 hover:bg-red-600' : ''}`}
            >
              {isActive && (
                <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
              )}
              {isActive ? 'Live' : 'Starting...'}
            </Badge>

            <Button
              variant="destructive"
              size="sm"
              onClick={handleEnd}
              className="gap-2 rounded-full"
            >
              <Phone className="w-4 h-4" />
              End Practice
            </Button>
          </div>
        </header>

        {/* Main Content */}
        <div className="flex-1 flex flex-col items-center justify-center gap-8 px-4 py-8">
          
          {/* Persona Avatar */}
          <div className="relative">
            {isAISpeaking && (
              <>
                <div className="absolute -inset-6 rounded-full bg-teal-500 opacity-20 animate-ping" />
                <div className="absolute -inset-3 rounded-full bg-teal-500 opacity-30 animate-pulse" />
              </>
            )}

            <Avatar className={`w-48 h-48 border-4 transition-all ${
              isAISpeaking ? 'border-teal-500 shadow-2xl shadow-teal-500/50' : 'border-gray-300'
            }`}>
              <AvatarFallback className={`text-5xl font-bold ${persona.color} text-white`}>
                {persona.initial}
              </AvatarFallback>
            </Avatar>
          </div>

          {/* Persona Name */}
          <div className="text-center">
            <h1 className="text-4xl font-bold text-gray-900 mb-3">
              {persona.name}
            </h1>

            {/* Status */}
            {isAISpeaking ? (
              <div className="flex items-center justify-center gap-3 text-teal-600">
                <div className="flex items-end gap-1 h-8">
                  {[1, 2, 3, 4, 3].map((height, i) => (
                    <div
                      key={i}
                      className="w-1.5 bg-teal-600 rounded-full animate-pulse"
                      style={{
                        height: `${height * 6}px`,
                        animationDelay: `${i * 100}ms`,
                      }}
                    />
                  ))}
                </div>
                <span className="font-semibold text-lg">Speaking...</span>
              </div>
            ) : (
              <div className="flex items-center justify-center gap-2 text-gray-600">
                <Mic className="w-5 h-5" />
                <span className="font-medium text-lg">Your turn to speak</span>
              </div>
            )}
          </div>

          {/* Focus Card */}
          <Card className="max-w-lg bg-white/90 backdrop-blur-sm shadow-xl">
            <CardContent className="p-6">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                  <Target className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 mb-2">Focus Area</h3>
                  <p className="text-sm text-gray-700 leading-relaxed">
                    This is a short, focused practice session. Stay on topic and demonstrate your 
                    <span className="font-semibold text-teal-700"> {skillId.replace(/-/g, ' ')} </span>
                    skills. You have about 2-3 minutes.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Quick Tips */}
          <div className="max-w-lg w-full bg-teal-600 text-white rounded-xl p-4 text-center">
            <p className="text-sm font-medium flex items-center justify-center gap-2">
              <Zap className="w-4 h-4" />
              Stay focused on the skill. Quality over quantity!
            </p>
          </div>
        </div>

        {/* Footer Controls */}
        <div className="p-6 flex justify-center gap-4 bg-white/80 backdrop-blur-sm border-t border-teal-100">
          <Button
            variant={isMuted ? 'destructive' : 'default'}
            size="lg"
            onClick={() => setIsMuted(!isMuted)}
            className="rounded-full w-16 h-16 shadow-lg"
          >
            {isMuted ? (
              <MicOff className="w-6 h-6" />
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </Button>
        </div>

        {/* End Session Modal */}
        {showEndModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <Card className="max-w-md w-full">
              <CardContent className="p-8 text-center">
                <div className="w-16 h-16 bg-teal-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Phone className="w-8 h-8 text-teal-600" />
                </div>
                
                <h2 className="text-2xl font-bold text-gray-900 mb-2">
                  End Practice Session?
                </h2>
                <p className="text-gray-600 mb-6">
                  You practiced for {formatTime(sessionTime)}. Your session will be graded based on your performance.
                </p>

                <div className="flex gap-3">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setShowEndModal(false);
                      setIsActive(true);
                    }}
                    className="flex-1 rounded-full"
                  >
                    Continue
                  </Button>
                  <Button
                    onClick={handleFinishAndGrade}
                    className="flex-1 rounded-full bg-teal-600 hover:bg-teal-700"
                  >
                    Finish & Grade
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}