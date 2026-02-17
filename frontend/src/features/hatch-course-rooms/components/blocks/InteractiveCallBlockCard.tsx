'use client';

import { useState } from 'react';
import { Phone, Mic, MicOff, Lightbulb, ChevronDown, ChevronUp, Zap, Volume2 } from 'lucide-react';
import type { InteractiveCallBlock as InteractiveCallBlockType, CallPhase, EmotionPill } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

const emotionMeta: Record<EmotionPill, { label: string; emoji: string; color: string; bgLight: string; bgDark: string }> = {
  skeptical: { label: 'Skeptical', emoji: '🤨', color: '#f59e0b', bgLight: '#fffbeb', bgDark: 'rgba(245,158,11,0.12)' },
  curious: { label: 'Curious', emoji: '🧐', color: '#8b5cf6', bgLight: '#faf5ff', bgDark: 'rgba(139,92,246,0.12)' },
  rushed: { label: 'Rushed', emoji: '⏱', color: '#ef4444', bgLight: '#fef2f2', bgDark: 'rgba(239,68,68,0.12)' },
  neutral: { label: 'Neutral', emoji: '😐', color: '#6b7280', bgLight: '#f9fafb', bgDark: 'rgba(107,114,128,0.12)' },
};

const PHASES: CallPhase[] = ['discovery', 'pitch', 'objection', 'close'];

export interface InteractiveCallBlockCardProps {
  block: InteractiveCallBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function InteractiveCallBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: InteractiveCallBlockCardProps) {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [callStarted, setCallStarted] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);
  
  const phases = block.content.phases ?? PHASES;
  const coachingHints = block.content.coachingHints ?? [];
  const emotion = block.content.emotion ?? 'neutral';
  const em = emotionMeta[emotion];

  const textPri = darkMode ? '#e2d6ff' : '#1e1b3a';
  const textSec = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const border = darkMode ? '#2a2555' : '#e6e0f5';
  const surfaceBg = darkMode ? '#0d0b22' : '#f3f1fa';
  const green = '#10b981';

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Phone className="w-5 h-5" style={{ color: green }} />}
        iconBg={darkMode ? 'rgba(16,185,129,0.12)' : '#ecfdf5'}
        iconBorder={darkMode ? 'rgba(16,185,129,0.25)' : '#a7f3d0'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor={green}
      />

      {/* Scenario - Enhanced */}
      {block.content.scenario && (
        <div 
          className="rounded-2xl p-6"
          style={{ 
            background: darkMode ? 'rgba(16,185,129,0.05)' : '#f0fdf8',
            border: `1px solid ${darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5'}`,
          }}
        >
          <div className="flex items-start gap-3 mb-3">
            <div 
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{
                background: darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5',
              }}
            >
              <Zap className="w-4 h-4" style={{ color: green }} />
            </div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.15em]" style={{ color: green }}>
              Call Scenario
            </h3>
          </div>
          <p className="text-[15px] leading-[1.7] pl-11" style={{ color: textSec }}>
            {block.content.scenario}
          </p>
        </div>
      )}

      {/* Emotion + Hints */}
      <div className="flex items-center gap-3 flex-wrap">
        <span 
          className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold shadow-sm"
          style={{ 
            background: darkMode ? em.bgDark : em.bgLight,
            color: em.color,
            border: `1.5px solid ${em.color}40`,
          }}
        >
          <span className="text-base">{em.emoji}</span>
          Prospect mood: {em.label}
        </span>
      </div>

      {/* Coaching hints accordion - Enhanced */}
      {coachingHints.length > 0 && (
        <div 
          className="rounded-2xl overflow-hidden shadow-sm"
          style={{ border: `1px solid ${border}` }}
        >
          <button
            type="button"
            onClick={() => setHintsOpen(!hintsOpen)}
            className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors"
            style={{ 
              background: darkMode ? 'rgba(245,158,11,0.05)' : '#fffbeb',
              color: textPri,
            }}
          >
            <span className="flex items-center gap-2.5 font-bold">
              <Lightbulb className="w-5 h-5" style={{ color: '#f59e0b' }} />
              <span>Coaching hints</span>
              <span 
                className="text-xs px-2 py-0.5 rounded-full"
                style={{
                  background: darkMode ? 'rgba(245,158,11,0.15)' : '#fef3c7',
                  color: '#d97706',
                }}
              >
                {coachingHints.length}
              </span>
            </span>
            {hintsOpen ? (
              <ChevronUp className="w-5 h-5" style={{ color: textMuted }} />
            ) : (
              <ChevronDown className="w-5 h-5" style={{ color: textMuted }} />
            )}
          </button>
          
          {hintsOpen && (
            <div className="px-6 pb-5 space-y-2.5">
              {coachingHints.map((hint, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 rounded-xl px-4 py-3.5"
                  style={{ background: surfaceBg }}
                >
                  <span className="text-base flex-shrink-0 mt-0.5">💡</span>
                  <span className="text-sm leading-relaxed" style={{ color: textSec }}>{hint}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Call phases - Enhanced */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: textMuted }}>
            Call Phases
          </span>
          <span className="text-xs font-bold tabular-nums" style={{ color: green }}>
            {phaseIndex + 1} / {phases.length}
          </span>
        </div>
        
        <div className="grid grid-cols-4 gap-2">
          {phases.map((phase, i) => {
            const cur = phaseIndex === i;
            const past = i < phaseIndex;
            
            return (
              <button
                key={phase}
                type="button"
                onClick={() => setPhaseIndex(i)}
                className="relative rounded-xl py-3 text-xs font-bold capitalize transition-all hover:scale-105"
                style={{
                  background: cur 
                    ? `linear-gradient(135deg, ${green}, #059669)`
                    : past 
                    ? (darkMode ? 'rgba(16,185,129,0.12)' : '#d1fae5')
                    : surfaceBg,
                  color: cur ? '#fff' : past ? green : textMuted,
                  border: `1.5px solid ${cur ? green : past ? `${green}50` : border}`,
                  boxShadow: cur ? `0 4px 16px ${green}30` : 'none',
                }}
              >
                {phase}
                {past && !cur && (
                  <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-500 rounded-full flex items-center justify-center">
                    <span className="text-[8px] text-white">✓</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
        
        {/* Progress bar */}
        <div 
          className="w-full h-2 rounded-full mt-3 overflow-hidden"
          style={{ background: darkMode ? '#1e1b3a' : '#e8e4f0' }}
        >
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${((phaseIndex + 1) / phases.length) * 100}%`,
              background: `linear-gradient(90deg, ${green}, #34d399)`,
              boxShadow: `0 0 12px ${green}40`,
            }}
          />
        </div>
      </div>

      {/* Call interface */}
      {!callStarted ? (
        <div 
          className="rounded-2xl p-10 text-center"
          style={{ 
            background: darkMode ? 'rgba(16,185,129,0.06)' : '#f0fdf8',
            border: `2px dashed ${darkMode ? 'rgba(16,185,129,0.25)' : '#a7f3d0'}`,
          }}
        >
          <div 
            className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-xl"
            style={{ 
              background: `linear-gradient(135deg, ${green}, #059669)`,
            }}
          >
            <Mic className="w-10 h-10 text-white" />
          </div>
          
          <h3 className="text-lg font-bold mb-2" style={{ color: textPri }}>
            Ready to practice?
          </h3>
          <p className="text-sm mb-6 max-w-xs mx-auto" style={{ color: textMuted }}>
            You'll speak with an AI prospect. Stay in character and apply what you've learned.
          </p>
          
          <button
            type="button"
            onClick={() => setCallStarted(true)}
            className="px-8 py-4 rounded-xl font-bold text-base text-white transition-all hover:scale-105 active:scale-95 shadow-xl inline-flex items-center gap-2"
            style={{ 
              background: `linear-gradient(135deg, ${green}, #059669)`,
              boxShadow: `0 4px 24px ${green}40, 0 1px 0 inset rgba(255,255,255,0.2)`,
            }}
          >
            <Phone className="w-5 h-5" />
            Start practice call
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Waveform - Enhanced */}
          <div 
            className="flex items-center justify-center gap-1 py-8 rounded-2xl relative overflow-hidden"
            style={{ 
              background: darkMode 
                ? 'linear-gradient(135deg, rgba(16,185,129,0.08), rgba(16,185,129,0.03))'
                : 'linear-gradient(135deg, #f0fdf8, #d1fae5)',
              border: `1px solid ${darkMode ? 'rgba(16,185,129,0.2)' : '#a7f3d0'}`,
              minHeight: 80,
            }}
          >
            {/* Pulsing indicator */}
            <div 
              className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 rounded-full"
              style={{
                background: darkMode ? 'rgba(239,68,68,0.15)' : '#fee2e2',
                border: '1px solid rgba(239,68,68,0.3)',
              }}
            >
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-xs font-bold text-red-600">LIVE</span>
            </div>
            
            {Array.from({ length: 40 }, (_, i) => (
              <div
                key={i}
                className="w-1 rounded-full transition-all"
                style={{
                  background: green,
                  height: `${8 + Math.sin(i * 0.4) * 16 + Math.random() * 10}px`,
                  opacity: 0.5 + Math.random() * 0.5,
                  animation: `waveform 0.7s ease-in-out ${i * 0.04}s infinite alternate`,
                }}
              />
            ))}
            <style>{`@keyframes waveform { from { transform: scaleY(0.6); } to { transform: scaleY(1.4); } }`}</style>
          </div>

          {/* Transcript - Enhanced */}
          <div 
            className="rounded-2xl overflow-hidden shadow-lg"
            style={{ border: `1px solid ${border}` }}
          >
            <div 
              className="px-5 py-3 flex items-center justify-between"
              style={{ 
                background: surfaceBg,
                borderBottom: `1px solid ${border}`,
              }}
            >
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4" style={{ color: textMuted }} />
                <span className="text-xs font-bold" style={{ color: textMuted }}>
                  Live Transcript
                </span>
              </div>
              <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            </div>
            
            <div className="p-5 space-y-4 text-sm" style={{ minHeight: 120 }}>
              <div className="flex items-start gap-3">
                <span className="text-xs font-bold shrink-0 mt-0.5 px-2 py-0.5 rounded" style={{ color: '#8b5cf6', background: darkMode ? 'rgba(139,92,246,0.15)' : '#ede9fe' }}>
                  You
                </span>
                <span style={{ color: textPri }}>How does that sound so far?</span>
              </div>
              
              <div className="flex items-start gap-3">
                <span className="text-xs font-bold shrink-0 mt-0.5 px-2 py-0.5 rounded" style={{ color: textMuted, background: darkMode ? 'rgba(107,114,128,0.15)' : '#f3f4f6' }}>
                  Lead
                </span>
                <span className="italic" style={{ color: textSec }}>
                  I'm not sure we have budget this quarter.
                </span>
              </div>
              
              <p className="text-xs italic pl-12" style={{ color: textMuted }}>
                — Transcript updates in real-time during the call.
              </p>
            </div>
          </div>

          {/* Coaching hint */}
          <div 
            className="rounded-xl px-5 py-4 flex items-start gap-3"
            style={{ 
              background: darkMode ? 'rgba(16,185,129,0.08)' : '#f0fdf8',
              border: `1px solid ${darkMode ? 'rgba(16,185,129,0.2)' : '#bbf7d0'}`,
            }}
          >
            <Lightbulb className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: green }} />
            <p className="text-xs leading-relaxed" style={{ color: darkMode ? '#6ee7b7' : '#065f46' }}>
              They mentioned budget concerns — try acknowledging before pivoting to value.
            </p>
          </div>

          {/* Controls - Enhanced */}
          <div className="flex items-center justify-center gap-4 pt-2">
            <button 
              className="w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{ 
                background: surfaceBg,
                border: `1.5px solid ${border}`,
              }}
            >
              <MicOff className="w-5 h-5" style={{ color: textMuted }} />
            </button>
            
            <button
              onClick={() => setCallStarted(false)}
              className="px-8 py-3 rounded-full font-bold text-sm text-white transition-all hover:scale-105 active:scale-95 shadow-xl"
              style={{ 
                background: 'linear-gradient(135deg, #dc2626, #b91c1c)',
                boxShadow: '0 4px 16px rgba(220,38,38,0.3)',
              }}
            >
              End Call
            </button>
            
            <button 
              className="w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{ 
                background: surfaceBg,
                border: `1.5px solid ${border}`,
              }}
            >
              <span className="text-lg">📝</span>
            </button>
          </div>
        </div>
      )}

      {!isCompleted && !callStarted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full py-4 rounded-xl font-bold text-base text-white transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl"
          style={{ 
            background: 'linear-gradient(135deg, #7c3aed, #6d28d9)',
            boxShadow: '0 4px 20px rgba(124,58,237,0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          Mark complete
        </button>
      )}
    </div>
  );
}