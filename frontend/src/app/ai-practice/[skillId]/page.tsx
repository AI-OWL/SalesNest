'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  ArrowLeft,
  Lock,
  CheckCircle,
  Play,
  Star,
  Trophy,
  Flame,
  Zap
} from 'lucide-react';

// Difficulty level definitions
const DIFFICULTY_LEVELS = [
  {
    level: 1,
    name: 'Friendly Fred',
    description: 'Very receptive, eager to talk, minimal resistance',
    difficulty: 'Easy',
    color: 'bg-green-500',
    traits: ['Friendly', 'Open-minded', 'Patient'],
  },
  {
    level: 2,
    name: 'Curious Carol',
    description: 'Interested but asks basic clarifying questions',
    difficulty: 'Easy',
    color: 'bg-green-500',
    traits: ['Curious', 'Engaged', 'Attentive'],
  },
  {
    level: 3,
    name: 'Busy Brian',
    description: 'Limited time, wants you to get to the point quickly',
    difficulty: 'Medium',
    color: 'bg-yellow-500',
    traits: ['Time-pressed', 'Direct', 'Efficient'],
  },
  {
    level: 4,
    name: 'Skeptical Sarah',
    description: 'Doubts your claims, needs proof and credibility',
    difficulty: 'Medium',
    color: 'bg-yellow-500',
    traits: ['Skeptical', 'Analytical', 'Cautious'],
  },
  {
    level: 5,
    name: 'Budget Bob',
    description: 'Focused on price, challenges value proposition',
    difficulty: 'Medium',
    color: 'bg-yellow-500',
    traits: ['Cost-conscious', 'Value-driven', 'Negotiator'],
  },
  {
    level: 6,
    name: 'Defensive Diana',
    description: 'Uses multiple objections, resistant to change',
    difficulty: 'Hard',
    color: 'bg-orange-500',
    traits: ['Defensive', 'Status quo', 'Risk-averse'],
  },
  {
    level: 7,
    name: 'Aggressive Alex',
    description: 'Confrontational, challenges your expertise directly',
    difficulty: 'Hard',
    color: 'bg-orange-500',
    traits: ['Aggressive', 'Confrontational', 'Dominant'],
  },
  {
    level: 8,
    name: 'Distracted Dave',
    description: 'Multitasking, easily loses focus, interrupts often',
    difficulty: 'Hard',
    color: 'bg-orange-500',
    traits: ['Distracted', 'Impatient', 'Scattered'],
  },
  {
    level: 9,
    name: 'Executive Emma',
    description: 'C-level executive with high standards and expectations',
    difficulty: 'Expert',
    color: 'bg-red-500',
    traits: ['Strategic', 'High-level', 'Results-focused'],
  },
  {
    level: 10,
    name: 'Master Negotiator Nick',
    description: 'Expert buyer who uses advanced tactics and pressure',
    difficulty: 'Expert',
    color: 'bg-red-500',
    traits: ['Expert tactician', 'Shrewd', 'Calculated'],
  },
];

const SKILL_INFO: Record<string, any> = {
  'cold-call-opening': {
    name: 'Cold Call Opening',
    description: 'Master the art of breaking the ice and capturing attention in the first 15 seconds',
  },
  'objection-handling': {
    name: 'Objection Handling',
    description: 'Turn objections into opportunities by addressing concerns with confidence',
  },
  'discovery-questions': {
    name: 'Discovery Questions',
    description: 'Uncover pain points and needs through strategic questioning',
  },
  'closing-techniques': {
    name: 'Closing Techniques',
    description: 'Seal the deal with proven closing strategies and confident asks',
  },
  'building-rapport': {
    name: 'Building Rapport',
    description: 'Create genuine connections and trust with prospects quickly',
  },
  'price-negotiation': {
    name: 'Price Negotiation',
    description: 'Navigate pricing conversations and defend your value proposition',
  },
};

export default function SkillLadderPage() {
  const router = useRouter();
  const params = useParams();
  const skillId = params.skillId as string;
  
  const [currentLevel, setCurrentLevel] = useState(3); // Mock: User is at level 3
  const [bestScores, setBestScores] = useState<Record<number, number>>({
    1: 95,
    2: 87,
    3: 72,
  });

  const skill = SKILL_INFO[skillId] || SKILL_INFO['cold-call-opening'];

  const handleStartLevel = (level: number) => {
    if (level <= currentLevel + 1) {
      router.push(`/ai-practice/${skillId}/practice/${level}`);
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'Easy': return 'bg-green-100 text-green-700 border-green-300';
      case 'Medium': return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      case 'Hard': return 'bg-orange-100 text-orange-700 border-orange-300';
      case 'Expert': return 'bg-red-100 text-red-700 border-red-300';
      default: return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  return (
    <ProtectedRoute>
      <AppShell>
        <div className="h-full bg-gray-50 p-8 overflow-y-auto">
          
          {/* Header */}
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.push('/ai-practice')}
                className="rounded-full w-12 h-12 bg-teal-600 hover:bg-teal-700 text-white"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold text-teal-700">{skill.name}</h1>
                <p className="text-gray-600 text-sm mt-1">{skill.description}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="bg-white border-2 border-teal-600 rounded-full px-6 py-3">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-orange-500" />
                  <div>
                    <p className="text-xs text-gray-600">Current Level</p>
                    <p className="text-xl font-bold text-gray-900">{currentLevel}/10</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Progress Banner */}
          <div className="bg-gradient-to-r from-teal-50 to-cyan-50 border-2 border-teal-200 rounded-2xl p-6 mb-8">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-teal-600 rounded-full flex items-center justify-center">
                  <Trophy className="w-8 h-8 text-white" />
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Overall Progress</p>
                  <div className="flex items-center gap-3">
                    <div className="h-3 w-64 bg-gray-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-teal-500 to-teal-600"
                        style={{ width: `${(currentLevel / 10) * 100}%` }}
                      />
                    </div>
                    <span className="text-sm font-bold text-teal-700">{currentLevel * 10}%</span>
                  </div>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-600 mb-1">Next Unlock</p>
                <p className="text-lg font-bold text-gray-900">
                  {currentLevel < 10 ? `Level ${currentLevel + 1}` : 'All Unlocked!'}
                </p>
              </div>
            </div>
          </div>

          {/* Difficulty Ladder */}
          <div className="space-y-4">
            {DIFFICULTY_LEVELS.map((levelData) => {
              const isCompleted = levelData.level <= currentLevel;
              const isCurrent = levelData.level === currentLevel + 1;
              const isLocked = levelData.level > currentLevel + 1;
              const score = bestScores[levelData.level];

              return (
                <div
                  key={levelData.level}
                  className={`bg-white border-2 rounded-2xl p-6 transition-all ${
                    isCompleted
                      ? 'border-teal-600 shadow-sm'
                      : isCurrent
                      ? 'border-teal-600 shadow-lg ring-4 ring-teal-100'
                      : 'border-gray-200 opacity-60'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    
                    {/* Left - Level Info */}
                    <div className="flex items-center gap-6 flex-1">
                      
                      {/* Level Number */}
                      <div className={`w-16 h-16 rounded-full flex items-center justify-center font-bold text-2xl ${levelData.color} text-white flex-shrink-0 relative`}>
                        {isCompleted && (
                          <CheckCircle className="absolute -top-1 -right-1 w-6 h-6 text-green-600 bg-white rounded-full" />
                        )}
                        {isLocked && (
                          <Lock className="w-6 h-6" />
                        )}
                        {!isLocked && levelData.level}
                      </div>

                      {/* Details */}
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-xl font-bold text-gray-900">
                            {levelData.name}
                          </h3>
                          <Badge className={`${getDifficultyColor(levelData.difficulty)} border`}>
                            {levelData.difficulty}
                          </Badge>
                          {isCurrent && (
                            <Badge className="bg-teal-600 text-white flex items-center gap-1">
                              <Zap className="w-3 h-3" />
                              Next Challenge
                            </Badge>
                          )}
                        </div>
                        
                        <p className="text-sm text-gray-600 mb-3">
                          {levelData.description}
                        </p>

                        {/* Traits */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {levelData.traits.map((trait) => (
                            <span
                              key={trait}
                              className="text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded-full"
                            >
                              {trait}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Right - Score & Action */}
                    <div className="flex items-center gap-6">
                      
                      {/* Best Score */}
                      {isCompleted && score && (
                        <div className="text-center">
                          <p className="text-xs text-gray-600 mb-1">Best Score</p>
                          <div className="flex items-center gap-1">
                            <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
                            <span className="text-2xl font-bold text-gray-900">{score}</span>
                            <span className="text-sm text-gray-600">/100</span>
                          </div>
                        </div>
                      )}

                      {/* Action Button */}
                      <Button
                        onClick={() => handleStartLevel(levelData.level)}
                        disabled={isLocked}
                        className={`rounded-full px-8 py-6 font-bold flex items-center gap-2 ${
                          isLocked
                            ? 'bg-gray-300 cursor-not-allowed'
                            : isCurrent
                            ? 'bg-gradient-to-r from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 text-white shadow-lg'
                            : 'bg-teal-600 hover:bg-teal-700 text-white'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-5 h-5" />
                            Locked
                          </>
                        ) : isCompleted ? (
                          <>
                            <Play className="w-5 h-5" />
                            Replay
                          </>
                        ) : (
                          <>
                            <Play className="w-5 h-5" />
                            Start Level
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Tip */}
          <div className="mt-8 bg-teal-50 border-2 border-teal-200 rounded-xl p-4">
            <p className="text-sm text-teal-900">
              <span className="font-bold">💡 Pro Tip:</span> Each level requires 70%+ score to unlock the next. 
              Practice makes perfect - replay any level to improve your score!
            </p>
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}