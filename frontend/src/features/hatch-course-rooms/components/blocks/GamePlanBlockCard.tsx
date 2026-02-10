'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Target, ThumbsDown, ThumbsUp, ChevronDown, Eye, Sparkles } from 'lucide-react';
import type { GamePlanBlock as GamePlanBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';
import { CTAButton } from './ReadBlockCard';

interface GamePlanBlockCardProps {
  block: GamePlanBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function GamePlanBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: GamePlanBlockCardProps) {
  const [revealedSet, setRevealedSet] = useState<Set<number>>(new Set());
  const comparisons = block.content.comparisons ?? [];

  const textPri = darkMode ? '#e2d6ff' : '#1e1b3a';
  const textSec = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const border = darkMode ? '#2a2555' : '#e6e0f5';

  const allRevealed = revealedSet.size >= comparisons.length;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Target className="w-5 h-5" style={{ color: '#d946ef' }} />}
        iconBg={darkMode ? 'rgba(217,70,239,0.12)' : '#fdf4ff'}
        iconBorder={darkMode ? 'rgba(217,70,239,0.25)' : '#f5d0fe'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="#d946ef"
      />

      {/* Intro text with icon */}
      <div 
        className="rounded-2xl p-6 flex items-start gap-4"
        style={{
          background: darkMode ? 'rgba(217,70,239,0.05)' : '#fdf4ff',
          border: `1px solid ${darkMode ? 'rgba(217,70,239,0.1)' : '#fae8ff'}`,
        }}
      >
        <div 
          className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{
            background: darkMode ? 'rgba(217,70,239,0.15)' : '#fae8ff',
            border: `1px solid ${darkMode ? 'rgba(217,70,239,0.2)' : '#f5d0fe'}`,
          }}
        >
          <Eye className="w-5 h-5" style={{ color: '#d946ef' }} />
        </div>
        <p className="text-[15px] leading-[1.7] pt-1" style={{ color: textSec }}>
          Compare weak vs strong replies. Tap each to reveal the better approach.
        </p>
      </div>

      <div className="space-y-5">
        {comparisons.map((comp, i) => {
          const revealed = revealedSet.has(i);
          return (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
              className="rounded-2xl overflow-hidden shadow-lg"
              style={{ 
                border: `1.5px solid ${border}`,
                background: darkMode ? '#13102a' : 'white',
              }}
            >
              {/* Bad reply section */}
              <div 
                className="px-6 py-5 flex items-start gap-4"
                style={{ 
                  background: darkMode ? 'rgba(239,68,68,0.08)' : '#fef2f2',
                  borderBottom: revealed ? `1px solid ${border}` : 'none',
                }}
              >
                <div 
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm"
                  style={{ 
                    background: darkMode ? 'rgba(239,68,68,0.15)' : '#fee2e2',
                    border: `1px solid ${darkMode ? 'rgba(239,68,68,0.25)' : '#fecaca'}`,
                  }}
                >
                  <ThumbsDown className="w-5 h-5" style={{ color: '#ef4444' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: '#dc2626' }}>
                      Weak reply
                    </p>
                    <div className="h-1 flex-1 rounded-full" style={{ background: darkMode ? 'rgba(239,68,68,0.2)' : '#fecaca' }} />
                  </div>
                  <p className="text-sm leading-relaxed italic" style={{ color: textPri }}>
                    "{comp.badReply}"
                  </p>
                </div>
              </div>

              {/* Good reply section */}
              <div 
                className={`px-6 py-5 flex items-start gap-4 transition-all duration-300 ${revealed ? '' : 'cursor-pointer hover:bg-opacity-80'}`}
                style={{ 
                  background: revealed 
                    ? (darkMode ? 'rgba(16,185,129,0.08)' : '#f0fdf8')
                    : (darkMode ? '#0d0b22' : '#fafafe'),
                  borderLeft: revealed ? '4px solid #10b981' : 'none',
                }}
                onClick={() => !revealed && setRevealedSet((s) => new Set([...s, i]))}
              >
                <div 
                  className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-sm transition-all"
                  style={{ 
                    background: revealed 
                      ? (darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5')
                      : (darkMode ? '#1e1b3a' : '#f0edf8'),
                    border: `1px solid ${revealed ? (darkMode ? 'rgba(16,185,129,0.25)' : '#a7f3d0') : border}`,
                  }}
                >
                  <ThumbsUp className="w-5 h-5" style={{ color: revealed ? '#10b981' : textMuted }} />
                </div>
                
                <div className="flex-1 min-w-0">
                  {revealed ? (
                    <AnimatePresence>
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4 }}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.15em]" style={{ color: '#059669' }}>
                            Strong reply
                          </p>
                          <div className="h-1 flex-1 rounded-full" style={{ background: darkMode ? 'rgba(16,185,129,0.2)' : '#a7f3d0' }} />
                          <Sparkles className="w-3 h-3" style={{ color: '#10b981' }} />
                        </div>
                        <p className="text-sm leading-relaxed italic mb-3" style={{ color: textPri }}>
                          "{comp.goodReply}"
                        </p>
                        {comp.why && (
                          <div 
                            className="p-3 rounded-xl mt-3"
                            style={{ 
                              background: darkMode ? 'rgba(16,185,129,0.05)' : '#f0fdf8',
                              border: `1px solid ${darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5'}`,
                            }}
                          >
                            <p className="text-xs leading-relaxed flex items-start gap-2" style={{ color: textSec }}>
                              <span className="text-sm flex-shrink-0">💡</span>
                              <span>{comp.why}</span>
                            </p>
                          </div>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  ) : (
                    <button
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl font-bold transition-all hover:scale-105 active:scale-95 shadow-sm"
                      style={{ 
                        background: darkMode 
                          ? 'linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.1))'
                          : 'linear-gradient(135deg, #d1fae5, #a7f3d0)',
                        color: '#059669',
                        border: `1.5px solid ${darkMode ? 'rgba(16,185,129,0.25)' : '#6ee7b7'}`,
                      }}
                    >
                      <ChevronDown className="w-4 h-4" />
                      <span className="text-sm">Reveal strong reply</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Progress indicator */}
      {!allRevealed && (
        <div 
          className="rounded-xl p-4 flex items-center justify-between"
          style={{
            background: darkMode ? 'rgba(217,70,239,0.05)' : '#fdf4ff',
            border: `1px solid ${darkMode ? 'rgba(217,70,239,0.15)' : '#fae8ff'}`,
          }}
        >
          <span className="text-sm font-medium" style={{ color: textSec }}>
            {revealedSet.size} of {comparisons.length} revealed
          </span>
          <div className="flex gap-1.5">
            {comparisons.map((_, i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-full transition-all"
                style={{
                  background: revealedSet.has(i) ? '#10b981' : (darkMode ? '#2a2555' : '#e6e0f5'),
                }}
              />
            ))}
          </div>
        </div>
      )}

      {!isCompleted && (
        <CTAButton 
          onClick={onMarkComplete} 
          label={allRevealed ? 'Got it — Continue' : 'Skip & Continue'} 
          gradient="linear-gradient(135deg, #d946ef, #c026d3)" 
          shadow="rgba(217,70,239,0.35)" 
        />
      )}
    </div>
  );
}