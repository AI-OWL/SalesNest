'use client';

import { useState } from 'react';
import { Mail, BarChart3, Target, CheckCircle2, TrendingUp } from 'lucide-react';
import type { DebriefBlock as DebriefBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface DebriefBlockCardProps {
  block: DebriefBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function DebriefBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: DebriefBlockCardProps) {
  const [commitment, setCommitment] = useState('');
  const { consequenceEmail, skillScores, commitmentPrompt, commitmentPlaceholder } = block.content;

  const textPri = darkMode ? '#e2d6ff' : '#1e1b3a';
  const textSec = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const border = darkMode ? '#2a2555' : '#e6e0f5';
  const surfaceBg = darkMode ? '#0d0b22' : '#f3f1fa';
  const scoreEntries = skillScores ? Object.entries(skillScores) : [];
  const canComplete = commitment.trim().length >= 10;

  const scoreColor = (v: number) => 
    v >= 80 ? '#10b981' : v >= 60 ? '#f59e0b' : '#ef4444';
  
  const scoreGrade = (v: number) =>
    v >= 80 ? 'Excellent' : v >= 60 ? 'Good' : 'Needs Work';

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Mail className="w-5 h-5" style={{ color: '#6366f1' }} />}
        iconBg={darkMode ? 'rgba(99,102,241,0.12)' : '#eef2ff'}
        iconBorder={darkMode ? 'rgba(99,102,241,0.25)' : '#c7d2fe'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="#6366f1"
      />

      {/* Consequence email - Enhanced */}
      <div 
        className="rounded-2xl overflow-hidden shadow-xl"
        style={{ 
          border: `1.5px solid ${darkMode ? 'rgba(99,102,241,0.25)' : '#c7d2fe'}`,
        }}
      >
        <div className="h-1.5" style={{ background: 'linear-gradient(90deg, #6366f1, #818cf8, #6366f1)' }} />
        
        <div className="p-6" style={{ background: darkMode ? 'rgba(99,102,241,0.05)' : '#f0f4ff' }}>
          <div className="flex items-center gap-3 mb-5">
            <div 
              className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm"
              style={{ 
                background: darkMode ? 'rgba(99,102,241,0.15)' : '#c7d2fe',
              }}
            >
              <Mail className="w-5 h-5" style={{ color: '#6366f1' }} />
            </div>
            <div>
              <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: '#6366f1' }}>
                What the prospect took away
              </h3>
              <p className="text-xs mt-0.5" style={{ color: textMuted }}>
                Based on your call performance
              </p>
            </div>
          </div>
          
          <div 
            className="p-5 rounded-xl"
            style={{
              background: darkMode ? '#13102a' : 'white',
              border: `1px solid ${darkMode ? 'rgba(99,102,241,0.15)' : '#e0e7ff'}`,
            }}
          >
            <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: textSec }}>
              {consequenceEmail}
            </p>
          </div>
        </div>
      </div>

      {/* Skill scores - Enhanced */}
      {scoreEntries.length > 0 && (
        <div 
          className="rounded-2xl overflow-hidden shadow-xl"
          style={{ 
            border: `1.5px solid ${darkMode ? 'rgba(16,185,129,0.25)' : '#a7f3d0'}`,
          }}
        >
          <div className="h-1.5" style={{ background: 'linear-gradient(90deg, #10b981, #34d399, #10b981)' }} />
          
          <div className="p-6" style={{ background: darkMode ? 'rgba(16,185,129,0.05)' : '#f0fdf8' }}>
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div 
                  className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm"
                  style={{ 
                    background: darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5',
                  }}
                >
                  <BarChart3 className="w-5 h-5" style={{ color: '#10b981' }} />
                </div>
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: '#10b981' }}>
                    Skill Scores
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: textMuted }}>
                    Your performance breakdown
                  </p>
                </div>
              </div>
              
              {/* Average score */}
              <div className="text-right">
                <div className="text-xs font-semibold" style={{ color: textMuted }}>Avg</div>
                <div className="text-2xl font-bold" style={{ 
                  color: scoreColor(scoreEntries.reduce((sum, [, v]) => sum + Number(v), 0) / scoreEntries.length) 
                }}>
                  {Math.round(scoreEntries.reduce((sum, [, v]) => sum + Number(v), 0) / scoreEntries.length)}%
                </div>
              </div>
            </div>
            
            <div className="space-y-4">
              {scoreEntries.map(([skill, score], i) => {
                const numScore = Number(score);
                const color = scoreColor(numScore);
                
                return (
                  <div 
                    key={skill}
                    className="p-4 rounded-xl"
                    style={{
                      background: darkMode ? '#13102a' : 'white',
                      border: `1px solid ${darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5'}`,
                    }}
                  >
                    <div className="flex items-center justify-between mb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold capitalize" style={{ color: textPri }}>
                          {skill.replace(/_/g, ' ')}
                        </span>
                        <span 
                          className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                          style={{
                            background: `${color}15`,
                            color: color,
                          }}
                        >
                          {scoreGrade(numScore)}
                        </span>
                      </div>
                      <span className="text-lg font-bold tabular-nums" style={{ color: color }}>
                        {score}%
                      </span>
                    </div>
                    
                    <div 
                      className="w-full h-2.5 rounded-full overflow-hidden"
                      style={{ background: darkMode ? '#1e1b3a' : '#e8e4f0' }}
                    >
                      <div
                        className="h-full rounded-full transition-all duration-1000 relative overflow-hidden"
                        style={{
                          width: `${score}%`,
                          background: `linear-gradient(90deg, ${color}, ${color}cc)`,
                        }}
                      >
                        {/* Shimmer effect */}
                        <div
                          className="absolute inset-0 animate-pulse"
                          style={{
                            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.3), transparent)',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Commitment - Enhanced */}
      {!isCompleted && (
        <>
          <div 
            className="rounded-2xl overflow-hidden shadow-xl"
            style={{ 
              border: `1.5px solid ${darkMode ? 'rgba(139,92,246,0.25)' : '#ddd6fe'}`,
            }}
          >
            <div className="h-1.5" style={{ background: 'linear-gradient(90deg, #8b5cf6, #a78bfa, #8b5cf6)' }} />
            
            <div className="p-6" style={{ background: darkMode ? 'rgba(139,92,246,0.05)' : '#faf5ff' }}>
              <div className="flex items-center gap-3 mb-5">
                <div 
                  className="w-10 h-10 rounded-xl flex items-center justify-center shadow-sm"
                  style={{ 
                    background: darkMode ? 'rgba(139,92,246,0.15)' : '#ddd6fe',
                  }}
                >
                  <Target className="w-5 h-5" style={{ color: '#8b5cf6' }} />
                </div>
                <div>
                  <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: '#8b5cf6' }}>
                    Real-world commitment
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: textMuted }}>
                    Apply what you learned
                  </p>
                </div>
              </div>
              
              <p className="text-sm mb-4 leading-relaxed" style={{ color: textPri }}>
                {commitmentPrompt}
              </p>
              
              <div className="relative">
                <textarea
                  value={commitment}
                  onChange={(e) => setCommitment(e.target.value)}
                  placeholder={commitmentPlaceholder ?? 'e.g. I will ask one discovery question before pitching in my next call.'}
                  rows={4}
                  className="w-full rounded-xl px-5 py-4 text-sm resize-y focus:outline-none transition-all shadow-sm"
                  style={{
                    background: darkMode ? '#13102a' : '#fff',
                    border: `2px solid ${commitment.length > 0 
                      ? (canComplete ? '#10b981' : (darkMode ? '#6d28d9' : '#c4b5fd'))
                      : border}`,
                    color: textPri,
                    boxShadow: commitment.length > 0 
                      ? (canComplete 
                        ? '0 0 0 3px rgba(16,185,129,0.15)'
                        : `0 0 0 3px ${darkMode ? 'rgba(109,40,217,0.15)' : 'rgba(196,181,253,0.2)'}`)
                      : 'none',
                  }}
                />
                
                {commitment.length > 0 && (
                  <div className="absolute bottom-3 right-4">
                    <span 
                      className="text-xs font-semibold px-2.5 py-1 rounded-full"
                      style={{
                        color: canComplete ? '#10b981' : textMuted,
                        background: canComplete 
                          ? (darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5')
                          : (darkMode ? 'rgba(107,91,173,0.15)' : '#f3f4f6'),
                      }}
                    >
                      {canComplete ? '✓ Ready' : `${11 - commitment.length} more`}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onMarkComplete}
            disabled={!canComplete}
            className="w-full py-5 px-8 rounded-xl font-bold text-lg text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 shadow-xl flex items-center justify-center gap-3 group relative overflow-hidden"
            style={{
              background: canComplete 
                ? 'linear-gradient(135deg, #6366f1, #4f46e5)'
                : (darkMode ? '#1e1b3a' : border),
              boxShadow: canComplete 
                ? '0 4px 24px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.2)'
                : 'none',
            }}
          >
            {canComplete && (
              <div 
                className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
                style={{
                  background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
                }}
              />
            )}
            <CheckCircle2 className="w-5 h-5 relative" />
            <span className="relative">Complete debrief</span>
          </button>
        </>
      )}
    </div>
  );
}