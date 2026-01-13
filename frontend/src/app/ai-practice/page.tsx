'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell } from '@/components/layout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { 
  ArrowLeft,
  Phone,
  Shield,
  MessageCircle,
  Target,
  Users,
  DollarSign,
  CheckCircle,
  XCircle,
  Lock,
  Trophy,
  Zap
} from 'lucide-react';

// Skill definitions
const SKILLS = [
  {
    id: 'cold-call-opening',
    name: 'Cold Call Opening',
    description: 'Master the art of breaking the ice and capturing attention in the first 15 seconds',
    icon: Phone,
    color: 'bg-blue-500',
    totalLevels: 10,
  },
  {
    id: 'objection-handling',
    name: 'Objection Handling',
    description: 'Turn objections into opportunities by addressing concerns with confidence',
    icon: Shield,
    color: 'bg-red-500',
    totalLevels: 10,
  },
  {
    id: 'discovery-questions',
    name: 'Discovery Questions',
    description: 'Uncover pain points and needs through strategic questioning',
    icon: MessageCircle,
    color: 'bg-purple-500',
    totalLevels: 10,
  },
  {
    id: 'closing-techniques',
    name: 'Closing Techniques',
    description: 'Seal the deal with proven closing strategies and confident asks',
    icon: Target,
    color: 'bg-green-500',
    totalLevels: 10,
  },
  {
    id: 'building-rapport',
    name: 'Building Rapport',
    description: 'Create genuine connections and trust with prospects quickly',
    icon: Users,
    color: 'bg-orange-500',
    totalLevels: 10,
  },
  {
    id: 'price-negotiation',
    name: 'Price Negotiation',
    description: 'Navigate pricing conversations and defend your value proposition',
    icon: DollarSign,
    color: 'bg-yellow-500',
    totalLevels: 10,
  },
];

export default function SkillSelectionPage() {
  const router = useRouter();
  const [skillProgress, setSkillProgress] = useState<Record<string, number>>({});

  // Mock: Load user's progress from API/localStorage
  useEffect(() => {
    const mockProgress = {
      'cold-call-opening': 3,
      'objection-handling': 5,
      'discovery-questions': 1,
      'closing-techniques': 0,
      'building-rapport': 2,
      'price-negotiation': 0,
    };
    setSkillProgress(mockProgress);
  }, []);

  const handleSkillClick = (skillId: string) => {
    router.push(`/ai-practice/${skillId}`);
  };

  const getCompletionPercentage = (skillId: string, totalLevels: number) => {
    const completed = skillProgress[skillId] || 0;
    return Math.round((completed / totalLevels) * 100);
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
                onClick={() => router.push('/training')}
                className="rounded-full w-12 h-12 bg-teal-600 hover:bg-teal-700 text-white"
              >
                <ArrowLeft className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold text-teal-700">SKILL PLAYGROUND</h1>
                <p className="text-gray-600 text-sm mt-1">
                  Practice one skill at a time. Progress through 10 difficulty levels.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="bg-white border-2 border-teal-600 rounded-full px-6 py-3">
                <div className="flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-teal-600" />
                  <div>
                    <p className="text-xs text-gray-600">Total Skills Mastered</p>
                    <p className="text-xl font-bold text-gray-900">
                      {Object.values(skillProgress).filter(v => v === 10).length}/{SKILLS.length}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Info Banner */}
          <div className="bg-gradient-to-r from-teal-50 to-cyan-50 border-2 border-teal-200 rounded-2xl p-6 mb-8">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-teal-600 rounded-full flex items-center justify-center flex-shrink-0">
                <Zap className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-teal-900 mb-2">How It Works</h3>
                <ul className="space-y-1 text-sm text-gray-700">
                  <li>• Choose a skill to practice (e.g., Cold Call Opening, Objection Handling)</li>
                  <li>• Start at Level 1 with a friendly buyer and progress to Level 10 expert negotiators</li>
                  <li>• Complete short 2-3 minute focused conversations (not full calls)</li>
                  <li>• Score 70%+ to unlock the next level and advance your skills</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Skills Grid */}
          <div className="grid grid-cols-3 gap-6">
            {SKILLS.map((skill) => {
              const Icon = skill.icon;
              const currentLevel = skillProgress[skill.id] || 0;
              const completionPercentage = getCompletionPercentage(skill.id, skill.totalLevels);
              const isMastered = currentLevel === skill.totalLevels;

              return (
                <button
                  key={skill.id}
                  onClick={() => handleSkillClick(skill.id)}
                  className="bg-white border-2 border-gray-200 hover:border-teal-600 rounded-2xl p-6 text-left transition-all hover:shadow-lg group"
                >
                  {/* Icon & Badge */}
                  <div className="flex items-start justify-between mb-4">
                    <div className={`w-14 h-14 ${skill.color} rounded-xl flex items-center justify-center`}>
                      <Icon className="w-7 h-7 text-white" />
                    </div>
                    {isMastered && (
                      <Badge className="bg-yellow-500 hover:bg-yellow-600 text-white flex items-center gap-1">
                        <Trophy className="w-3 h-3" />
                        Mastered
                      </Badge>
                    )}
                  </div>

                  {/* Title & Description */}
                  <h3 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-teal-700 transition-colors">
                    {skill.name}
                  </h3>
                  <p className="text-sm text-gray-600 mb-4 line-clamp-2">
                    {skill.description}
                  </p>

                  {/* Progress */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Progress</span>
                      <span className="font-bold text-teal-700">
                        Level {currentLevel}/{skill.totalLevels}
                      </span>
                    </div>
                    
                    {/* Progress Bar */}
                    <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-gradient-to-r from-teal-500 to-teal-600 transition-all duration-500"
                        style={{ width: `${completionPercentage}%` }}
                      />
                    </div>

                    {/* Level Pills */}
                    <div className="flex items-center gap-1 flex-wrap mt-3">
                      {Array.from({ length: 10 }).map((_, i) => {
                        const level = i + 1;
                        const isCompleted = level <= currentLevel;
                        const isCurrent = level === currentLevel + 1;
                        
                        return (
                          <div
                            key={level}
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                              isCompleted
                                ? 'bg-teal-600 text-white'
                                : isCurrent
                                ? 'bg-teal-100 text-teal-700 ring-2 ring-teal-600'
                                : 'bg-gray-100 text-gray-400'
                            }`}
                          >
                            {isCompleted ? (
                              <CheckCircle className="w-3 h-3" />
                            ) : isCurrent ? (
                              level
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </AppShell>
    </ProtectedRoute>
  );
}