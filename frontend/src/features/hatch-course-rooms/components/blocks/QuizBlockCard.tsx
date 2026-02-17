'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, RotateCcw, Brain, ChevronRight, AlertCircle, Sparkles } from 'lucide-react';
import type { QuizBlock as QuizBlockType, QuizQuestion } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface QuizBlockCardProps {
  block: QuizBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

function normalizeQuestions(block: QuizBlockType): QuizQuestion[] {
  if (block.content.questions && block.content.questions.length > 0) return block.content.questions;
  const { scenario, options, correctIndex, feedbackRight, feedbackWrong } = block.content;
  if (scenario && options && correctIndex !== undefined) 
    return [{ scenario, options, correctIndex, feedbackRight, feedbackWrong }];
  return [];
}

export function QuizBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: QuizBlockCardProps) {
  const questions = useMemo(() => normalizeQuestions(block), [block]);
  const [qIdx, setQIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);

  const q = questions[qIdx];
  const isMulti = questions.length > 1;
  const isCorrect = q && selected === q.correctIndex;
  const isLast = qIdx === questions.length - 1;

  const textPri = darkMode ? '#e2d6ff' : '#1e1b3a';
  const textSec = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const border = darkMode ? '#2a2555' : '#e6e0f5';
  const surfaceBg = darkMode ? '#0d0b22' : '#f3f1fa';

  const handleSelect = (i: number) => { 
    if (showFeedback || !q) return; 
    setSelected(i); 
    setShowFeedback(true); 
  };
  
  const handleRetry = () => { 
    setSelected(null); 
    setShowFeedback(false); 
  };
  
  const handleNext = () => { 
    if (isLast) { 
      onMarkComplete(); 
    } else { 
      setQIdx((i) => i + 1); 
      setSelected(null); 
      setShowFeedback(false); 
    } 
  };

  if (questions.length === 0) return null;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Brain className="w-5 h-5" style={{ color: '#f59e0b' }} />}
        iconBg={darkMode ? 'rgba(245,158,11,0.12)' : '#fffbeb'}
        iconBorder={darkMode ? 'rgba(245,158,11,0.25)' : '#fde68a'}
        title={block.title}
        subtitle={isMulti ? `Question ${qIdx + 1} of ${questions.length}` : undefined}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="#f59e0b"
      />

      {/* Progress bar for multi-question */}
      {isMulti && (
        <div className="flex gap-2">
          {questions.map((_, i) => (
            <div 
              key={i} 
              className="flex-1 h-2 rounded-full transition-all duration-500" 
              style={{ 
                background: i < qIdx 
                  ? '#10b981' 
                  : i === qIdx 
                  ? 'linear-gradient(90deg, #f59e0b, #fbbf24)' 
                  : (darkMode ? '#1e1b3a' : '#e8e4f0'),
                boxShadow: i === qIdx ? '0 0 12px rgba(245,158,11,0.4)' : 'none',
              }} 
            />
          ))}
        </div>
      )}

      {/* Instructions */}
      <div 
        className="rounded-xl p-4 flex items-center gap-3"
        style={{
          background: darkMode ? 'rgba(245,158,11,0.05)' : '#fffbeb',
          border: `1px solid ${darkMode ? 'rgba(245,158,11,0.15)' : '#fef3c7'}`,
        }}
      >
        <AlertCircle className="w-5 h-5 flex-shrink-0" style={{ color: '#f59e0b' }} />
        <p className="text-sm font-semibold" style={{ color: textPri }}>Choose the best reply</p>
      </div>

      {/* Scenario quote - Enhanced */}
      <div 
        className="rounded-2xl p-6 relative overflow-hidden shadow-sm"
        style={{ 
          background: darkMode 
            ? 'linear-gradient(135deg, rgba(245,158,11,0.08) 0%, rgba(245,158,11,0.03) 100%)'
            : 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
          border: `1.5px solid ${darkMode ? 'rgba(245,158,11,0.2)' : '#fde68a'}`,
        }}
      >
        {/* Quote mark decoration */}
        <div 
          className="absolute top-4 left-4 text-7xl font-serif leading-none select-none opacity-20"
          style={{ color: '#f59e0b' }}
        >
          "
        </div>
        
        <div className="relative pl-8">
          <p className="text-sm italic leading-relaxed" style={{ color: textSec }}>
            {q.scenario}
          </p>
        </div>
        
        {/* Decorative element */}
        <div className="absolute bottom-0 right-0 w-24 h-24 bg-gradient-to-tl from-orange-200/20 to-transparent rounded-tl-full" />
      </div>

      {/* Options - Enhanced */}
      <div className="space-y-3">
        {q.options.map((opt, i) => {
          const isSel = selected === i;
          const isCorr = showFeedback && i === q.correctIndex;
          const isWrong = showFeedback && isSel && !isCorrect;
          const dimmed = showFeedback && !isSel && !isCorr;

          let bdr = border, bg = 'transparent', shadow = 'none';
          if (isCorr) { 
            bdr = '#10b981'; 
            bg = darkMode ? 'rgba(16,185,129,0.12)' : 'linear-gradient(135deg, #f0fdf8, #d1fae5)';
            shadow = '0 0 0 3px rgba(16,185,129,0.15)';
          }
          else if (isWrong) { 
            bdr = '#ef4444'; 
            bg = darkMode ? 'rgba(239,68,68,0.12)' : 'linear-gradient(135deg, #fef2f2, #fee2e2)';
            shadow = '0 0 0 3px rgba(239,68,68,0.15)';
          }
          else if (isSel && !showFeedback) { 
            bdr = '#f59e0b'; 
            bg = darkMode ? 'rgba(245,158,11,0.12)' : 'linear-gradient(135deg, #fffbeb, #fef3c7)';
            shadow = '0 0 0 3px rgba(245,158,11,0.15)';
          }

          return (
            <motion.button
              key={i}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: dimmed ? 0.4 : 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              type="button" 
              onClick={() => handleSelect(i)} 
              disabled={showFeedback}
              className="w-full text-left rounded-xl px-5 py-4 transition-all duration-300 hover:scale-[1.01]"
              style={{ 
                border: `2px solid ${bdr}`, 
                background: bg,
                boxShadow: shadow,
                cursor: showFeedback ? 'default' : 'pointer',
              }}
            >
              <span className="flex items-center gap-4">
                <span 
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 transition-all"
                  style={{ 
                    background: isCorr 
                      ? 'linear-gradient(135deg, #10b981, #059669)' 
                      : isWrong 
                      ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                      : (darkMode ? '#1e1b3a' : '#f0edf8'), 
                    color: isCorr || isWrong ? 'white' : (isSel ? '#f59e0b' : textMuted),
                    boxShadow: (isCorr || isWrong) ? '0 2px 8px rgba(0,0,0,0.2)' : 'none',
                  }}
                >
                  {isCorr ? (
                    <CheckCircle2 className="w-5 h-5" strokeWidth={3} />
                  ) : isWrong ? (
                    <XCircle className="w-5 h-5" strokeWidth={3} />
                  ) : (
                    String.fromCharCode(65 + i)
                  )}
                </span>
                <span className="font-medium flex-1" style={{ color: textPri }}>{opt}</span>
                {isCorr && <Sparkles className="w-4 h-4" style={{ color: '#10b981' }} />}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Feedback - Enhanced */}
      {showFeedback && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, type: 'spring' }}
          className="rounded-2xl p-6 shadow-xl"
          style={{
            background: isCorrect 
              ? (darkMode ? 'rgba(16,185,129,0.12)' : 'linear-gradient(135deg, #f0fdf8, #d1fae5)')
              : (darkMode ? 'rgba(239,68,68,0.12)' : 'linear-gradient(135deg, #fef2f2, #fee2e2)'),
            border: `2px solid ${isCorrect 
              ? (darkMode ? 'rgba(16,185,129,0.3)' : '#a7f3d0')
              : (darkMode ? 'rgba(239,68,68,0.3)' : '#fecaca')}`,
          }}
        >
          <div className="flex items-start gap-4">
            <div 
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 shadow-lg"
              style={{
                background: isCorrect 
                  ? 'linear-gradient(135deg, #10b981, #059669)'
                  : 'linear-gradient(135deg, #ef4444, #dc2626)',
              }}
            >
              {isCorrect ? (
                <CheckCircle2 className="w-6 h-6 text-white" strokeWidth={3} />
              ) : (
                <XCircle className="w-6 h-6 text-white" strokeWidth={3} />
              )}
            </div>
            
            <div className="flex-1">
              <p className="text-lg font-bold mb-2" style={{ color: isCorrect ? '#059669' : '#dc2626' }}>
                {isCorrect ? '✓ Correct!' : '✗ Not quite'}
              </p>
              <p className="text-sm leading-relaxed" style={{ color: textSec }}>
                {isCorrect ? (q.feedbackRight ?? 'Well done!') : (q.feedbackWrong ?? 'Try a different approach.')}
              </p>
              
              {!isCorrect && (
                <button
                  onClick={handleRetry}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl font-bold transition-all hover:scale-105 active:scale-95 shadow-sm"
                  style={{ 
                    background: darkMode ? 'rgba(245,158,11,0.15)' : '#fffbeb',
                    color: '#d97706',
                    border: `1.5px solid ${darkMode ? 'rgba(245,158,11,0.25)' : '#fde68a'}`,
                  }}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="text-sm">Try again</span>
                </button>
              )}
            </div>
          </div>
        </motion.div>
      )}

      {/* Continue Button */}
      {!isCompleted && showFeedback && isCorrect && (
        <button
          type="button"
          onClick={handleNext}
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-white transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-3 group relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #10b981, #059669)',
            boxShadow: '0 4px 24px rgba(16,185,129,0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          <div 
            className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
            }}
          />
          <span className="relative">{isLast ? '✓ Continue' : 'Next question'}</span>
          {!isLast && <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform relative" />}
        </button>
      )}
    </div>
  );
}