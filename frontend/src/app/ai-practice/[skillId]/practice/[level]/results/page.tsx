'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { 
  Trophy,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  XCircle,
  Star,
  ArrowRight,
  RotateCcw,
  Zap,
  Target,
  MessageCircle,
  ThumbsUp,
  AlertCircle,
  Sparkles
} from 'lucide-react';

const PASS_THRESHOLD = 70;

// Mock scoring categories
const SCORING_CATEGORIES = [
  {
    id: 'opening',
    name: 'Opening Impact',
    description: 'How well you captured attention',
    icon: Zap,
  },
  {
    id: 'clarity',
    name: 'Clarity & Structure',
    description: 'Clear communication and logical flow',
    icon: Target,
  },
  {
    id: 'engagement',
    name: 'Engagement',
    description: 'Building rapport and connection',
    icon: MessageCircle,
  },
  {
    id: 'handling',
    name: 'Skill Execution',
    description: 'Demonstrated mastery of the skill',
    icon: ThumbsUp,
  },
];

export default function SkillResultsPage() {
  const router = useRouter();
  const params = useParams();
  const skillId = params.skillId as string;
  const level = parseInt(params.level as string);

  const [isLoading, setIsLoading] = useState(true);
  const [overallScore, setOverallScore] = useState(0);
  const [categoryScores, setCategoryScores] = useState<Record<string, number>>({});
  const [strengths, setStrengths] = useState<string[]>([]);
  const [improvements, setImprovements] = useState<string[]>([]);

  const passed = overallScore >= PASS_THRESHOLD;
  const isLastLevel = level === 10;

  // Simulate grading
  useEffect(() => {
    setTimeout(() => {
      // Mock scores
      const mockScore = Math.floor(Math.random() * 30) + 65; // 65-95
      setOverallScore(mockScore);

      setCategoryScores({
        opening: Math.floor(Math.random() * 30) + 70,
        clarity: Math.floor(Math.random() * 30) + 65,
        engagement: Math.floor(Math.random() * 30) + 75,
        handling: Math.floor(Math.random() * 30) + 70,
      });

      setStrengths([
        'Strong opening that captured attention immediately',
        'Confident tone and professional demeanor',
        'Good use of active listening techniques',
      ]);

      setImprovements([
        'Could ask more open-ended questions to uncover needs',
        'Try to handle objections earlier in the conversation',
        'Slow down slightly when presenting key value propositions',
      ]);

      setIsLoading(false);
    }, 2500);
  }, []);

  const handleNextLevel = () => {
    if (isLastLevel) {
      router.push(`/ai-practice/${skillId}`);
    } else {
      router.push(`/ai-practice/${skillId}/practice/${level + 1}`);
    }
  };

  const handleRetry = () => {
    router.push(`/ai-practice/${skillId}/practice/${level}`);
  };

  const handleBackToLadder = () => {
    router.push(`/ai-practice/${skillId}`);
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="relative mb-6">
              <div className="w-24 h-24 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <Sparkles className="w-10 h-10 text-teal-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Analyzing Your Performance...</h2>
            <p className="text-gray-600">AI is grading your session</p>
          </div>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="min-h-screen bg-gray-50 p-8">
          
          {/* Results Header */}
          <div className="max-w-5xl mx-auto">
            
            {/* Score Card */}
            <Card className={`mb-8 border-4 ${passed ? 'border-green-500 bg-gradient-to-br from-green-50 to-emerald-50' : 'border-orange-500 bg-gradient-to-br from-orange-50 to-red-50'}`}>
              <CardContent className="p-8">
                <div className="flex items-center justify-between">
                  
                  {/* Left - Score */}
                  <div className="flex items-center gap-6">
                    <div className={`w-32 h-32 rounded-full flex flex-col items-center justify-center ${passed ? 'bg-green-500' : 'bg-orange-500'} text-white shadow-2xl`}>
                      <span className="text-5xl font-bold">{overallScore}</span>
                      <span className="text-sm font-semibold">/ 100</span>
                    </div>
                    
                    <div>
                      <div className="flex items-center gap-3 mb-2">
                        {passed ? (
                          <CheckCircle className="w-10 h-10 text-green-600" />
                        ) : (
                          <XCircle className="w-10 h-10 text-orange-600" />
                        )}
                        <h1 className={`text-4xl font-bold ${passed ? 'text-green-900' : 'text-orange-900'}`}>
                          {passed ? 'Level Passed!' : 'Keep Practicing!'}
                        </h1>
                      </div>
                      <p className={`text-lg ${passed ? 'text-green-700' : 'text-orange-700'}`}>
                        {passed 
                          ? isLastLevel 
                            ? 'You\'ve mastered all levels! 🎉'
                            : `Level ${level + 1} is now unlocked`
                          : `You need ${PASS_THRESHOLD}% to unlock the next level`
                        }
                      </p>
                    </div>
                  </div>

                  {/* Right - Badge */}
                  <div className="text-center">
                    <Badge className={`text-lg px-6 py-2 ${passed ? 'bg-green-600' : 'bg-orange-600'}`}>
                      Level {level} {passed ? 'Complete' : 'Incomplete'}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Category Breakdown */}
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900 mb-4">Performance Breakdown</h2>
              <div className="grid grid-cols-2 gap-4">
                {SCORING_CATEGORIES.map((category) => {
                  const Icon = category.icon;
                  const score = categoryScores[category.id] || 0;
                  const isHigh = score >= 80;
                  const isMedium = score >= 60 && score < 80;

                  return (
                    <Card key={category.id} className="border-2">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between mb-4">
                          <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                              isHigh ? 'bg-green-100' : isMedium ? 'bg-yellow-100' : 'bg-orange-100'
                            }`}>
                              <Icon className={`w-5 h-5 ${
                                isHigh ? 'text-green-600' : isMedium ? 'text-yellow-600' : 'text-orange-600'
                              }`} />
                            </div>
                            <div>
                              <h3 className="font-bold text-gray-900">{category.name}</h3>
                              <p className="text-xs text-gray-600">{category.description}</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <span className="text-3xl font-bold text-gray-900">{score}</span>
                            <span className="text-sm text-gray-600">/100</span>
                          </div>
                        </div>
                        
                        <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div 
                            className={`h-full ${
                              isHigh ? 'bg-green-500' : isMedium ? 'bg-yellow-500' : 'bg-orange-500'
                            }`}
                            style={{ width: `${score}%` }}
                          />
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>

            {/* AI Feedback */}
            <div className="grid grid-cols-2 gap-6 mb-8">
              
              {/* Strengths */}
              <Card className="border-2 border-green-500">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                      <TrendingUp className="w-5 h-5 text-green-600" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900">Strengths</h3>
                  </div>
                  
                  <ul className="space-y-3">
                    {strengths.map((strength, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                        <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              {/* Areas for Improvement */}
              <Card className="border-2 border-orange-500">
                <CardContent className="p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center">
                      <TrendingDown className="w-5 h-5 text-orange-600" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900">Areas for Improvement</h3>
                  </div>
                  
                  <ul className="space-y-3">
                    {improvements.map((improvement, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                        <AlertCircle className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
                        <span>{improvement}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-center gap-4">
              <Button
                variant="outline"
                size="lg"
                onClick={handleBackToLadder}
                className="rounded-full px-8"
              >
                Back to Ladder
              </Button>

              <Button
                variant="outline"
                size="lg"
                onClick={handleRetry}
                className="rounded-full px-8 gap-2"
              >
                <RotateCcw className="w-5 h-5" />
                Retry Level {level}
              </Button>

              {passed && !isLastLevel && (
                <Button
                  size="lg"
                  onClick={handleNextLevel}
                  className="rounded-full px-8 gap-2 bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 shadow-lg"
                >
                  Continue to Level {level + 1}
                  <ArrowRight className="w-5 h-5" />
                </Button>
              )}

              {passed && isLastLevel && (
                <Button
                  size="lg"
                  onClick={handleBackToLadder}
                  className="rounded-full px-8 gap-2 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 shadow-lg"
                >
                  <Trophy className="w-5 h-5" />
                  View All Skills
                </Button>
              )}
            </div>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}