'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Sparkles, TrendingUp, Target, Rocket } from 'lucide-react';
import type { ReflectionBlock as ReflectionBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

export interface ReflectionBlockCardProps {
  block: ReflectionBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ReflectionBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: ReflectionBlockCardProps) {
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const textPri = darkMode ? '#e2d6ff' : '#1e1b3a';
  const textSec = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const border = darkMode ? '#2a2555' : '#e6e0f5';
  const surfaceBg = darkMode ? '#0d0b22' : '#f3f1fa';
  const ready = value.trim().length > 10;

  const handleSubmit = () => { 
    if (ready) setSubmitted(true); 
  };

  const feedback = [
    { label: 'Strength', icon: TrendingUp, emoji: '💪', color: '#10b981', text: 'Shows good awareness of prospect needs' },
    { label: 'Improvement', icon: Target, emoji: '🎯', color: '#f59e0b', text: 'Try addressing the timeline concern directly' },
    { label: 'Next Action', icon: Rocket, emoji: '🚀', color: '#8b5cf6', text: 'Practice reframing budget objections' },
  ];

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<MessageCircle className="w-5 h-5" style={{ color: '#6366f1' }} />}
        iconBg={darkMode ? 'rgba(99,102,241,0.12)' : '#eef2ff'}
        iconBorder={darkMode ? 'rgba(99,102,241,0.25)' : '#c7d2fe'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="#6366f1"
      />

      {/* Prompt - Enhanced */}
      <div 
        className="rounded-2xl p-6"
        style={{ 
          background: darkMode ? 'rgba(99,102,241,0.08)' : 'linear-gradient(135deg, #eef2ff, #e0e7ff)',
          border: `1.5px solid ${darkMode ? 'rgba(99,102,241,0.2)' : '#c7d2fe'}`,
        }}
      >
        <div className="flex items-start gap-3 mb-3">
          <div 
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{
              background: darkMode ? 'rgba(99,102,241,0.15)' : '#c7d2fe',
            }}
          >
            <MessageCircle className="w-4 h-4" style={{ color: '#6366f1' }} />
          </div>
          <h3 className="text-xs font-extrabold uppercase tracking-[0.15em]" style={{ color: '#6366f1' }}>
            Reflect on your approach
          </h3>
        </div>
        <p className="text-[15px] leading-[1.7] pl-11" style={{ color: textPri }}>
          {block.content.prompt}
        </p>
      </div>

      {/* Text area - Enhanced */}
      <div className="relative">
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={block.content.placeholder ?? 'What would you say differently?'}
          rows={6}
          disabled={submitted}
          className="w-full rounded-2xl px-6 py-5 text-[15px] leading-[1.7] resize-y focus:outline-none transition-all shadow-sm"
          style={{
            background: submitted 
              ? surfaceBg 
              : (darkMode ? '#13102a' : '#ffffff'),
            border: `2px solid ${value.length > 0 
              ? (ready ? '#10b981' : (darkMode ? '#4338ca' : '#a5b4fc'))
              : border}`,
            color: textPri,
            minHeight: 160,
            opacity: submitted ? 0.7 : 1,
            boxShadow: value.length > 0 
              ? (ready 
                ? '0 0 0 3px rgba(16,185,129,0.1)' 
                : `0 0 0 3px ${darkMode ? 'rgba(67,56,202,0.1)' : 'rgba(165,180,252,0.2)'}`)
              : 'none',
          }}
        />
        
        {/* Character counter */}
        {!submitted && (
          <div className="absolute bottom-4 right-5 flex items-center gap-2">
            {value.length > 0 && (
              <span 
                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{ 
                  color: ready ? '#10b981' : textMuted,
                  background: ready 
                    ? (darkMode ? 'rgba(16,185,129,0.15)' : '#d1fae5')
                    : (darkMode ? 'rgba(107,91,173,0.15)' : '#f3f4f6'),
                }}
              >
                {ready ? '✓ Ready' : `${Math.max(0, 11 - value.length)} more`}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Submit button - Enhanced */}
      {!submitted && !isCompleted && (
        <button
          onClick={handleSubmit}
          disabled={!ready}
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-white transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-3 group relative overflow-hidden shadow-xl"
          style={{
            background: ready 
              ? 'linear-gradient(135deg, #6366f1, #4f46e5)'
              : (darkMode ? '#1e1b3a' : '#e8e4f0'),
            boxShadow: ready 
              ? '0 4px 24px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.2)'
              : 'none',
          }}
        >
          {ready && (
            <div 
              className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
              }}
            />
          )}
          <Sparkles className={`w-5 h-5 ${ready ? 'animate-pulse' : ''}`} />
          <span className="relative">Get AI Feedback</span>
        </button>
      )}

      {/* AI Feedback - Enhanced */}
      {submitted && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-5"
        >
          <div className="flex items-center gap-3">
            <div 
              className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{
                background: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                boxShadow: '0 4px 12px rgba(139,92,246,0.3)',
              }}
            >
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold" style={{ color: textPri }}>AI Coach Feedback</h3>
              <p className="text-xs" style={{ color: textMuted }}>Based on your reflection</p>
            </div>
          </div>
          
          <div className="grid gap-4 sm:grid-cols-3">
            {feedback.map((item, i) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.15, duration: 0.4 }}
                className="rounded-2xl p-5 shadow-lg"
                style={{ 
                  background: darkMode ? `${item.color}08` : '#ffffff',
                  border: `1.5px solid ${darkMode ? `${item.color}25` : `${item.color}30`}`,
                }}
              >
                <div className="flex items-center gap-2 mb-3">
                  <div 
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{
                      background: `${item.color}15`,
                    }}
                  >
                    <item.icon className="w-4 h-4" style={{ color: item.color }} />
                  </div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em]" style={{ color: item.color }}>
                    {item.label}
                  </p>
                </div>
                <p className="text-sm leading-relaxed" style={{ color: textSec }}>
                  {item.text}
                </p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {/* Complete button */}
      {!isCompleted && submitted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-white transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl flex items-center justify-center gap-3 group relative overflow-hidden"
          style={{ 
            background: 'linear-gradient(135deg, #7c3aed, #6d28d9)',
            boxShadow: '0 4px 24px rgba(124,58,237,0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          <div 
            className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
            }}
          />
          <span className="relative">✓ Complete reflection</span>
        </button>
      )}
    </div>
  );
}