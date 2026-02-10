'use client';

import { Sparkles, ChevronRight, Zap } from 'lucide-react';
import type { IntroBlock as IntroBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface IntroBlockCardProps {
  block: IntroBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function IntroBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: IntroBlockCardProps) {
  const { body, whatYoullDo } = block.content;
  
  // Enhanced color tokens
  const cardBg = darkMode 
    ? 'linear-gradient(135deg, rgba(19,16,42,0.6) 0%, rgba(13,11,34,0.8) 100%)'
    : 'linear-gradient(135deg, #fefbff 0%, #f8f7fc 100%)';
  const cardBorder = darkMode ? 'rgba(139,92,246,0.2)' : '#e8e4f0';
  const textSecondary = darkMode ? '#a89dd4' : '#584d80';
  const textMuted = darkMode ? '#6b5fad' : '#9b8ec4';
  const textPrimary = darkMode ? '#e2d6ff' : '#1e1b3a';
  const accentColor = '#8b5cf6';

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Sparkles className="w-5 h-5" style={{ color: accentColor }} />}
        iconBg={darkMode ? 'rgba(139,92,246,0.15)' : '#f5f0ff'}
        iconBorder={darkMode ? 'rgba(139,92,246,0.3)' : '#ddd6fe'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor={accentColor}
      />

      {/* Enhanced body text with better readability */}
      <div 
        className="rounded-2xl p-6"
        style={{
          background: darkMode ? 'rgba(139,92,246,0.05)' : '#faf8ff',
          border: `1px solid ${darkMode ? 'rgba(139,92,246,0.1)' : '#ede9fe'}`,
        }}
      >
        <p 
          className="text-[15px] leading-[1.75] max-w-2xl"
          style={{ color: textSecondary }}
        >
          {body}
        </p>
      </div>

      {whatYoullDo && whatYoullDo.length > 0 && (
        <div
          className="rounded-2xl overflow-hidden max-w-2xl transition-all duration-300 hover:shadow-xl"
          style={{
            background: cardBg,
            border: `1.5px solid ${cardBorder}`,
            boxShadow: darkMode 
              ? '0 4px 16px rgba(0,0,0,0.2), 0 0 0 1px rgba(139,92,246,0.1)' 
              : '0 4px 20px rgba(139,92,246,0.08), 0 1px 3px rgba(0,0,0,0.04)',
          }}
        >
          {/* Gradient accent bar */}
          <div 
            className="h-1.5"
            style={{
              background: `linear-gradient(90deg, ${accentColor}, #a78bfa, ${accentColor})`,
            }}
          />
          
          <div className="p-6">
            {/* Section header with icon */}
            <div className="flex items-center gap-2.5 mb-5">
              <div 
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{
                  background: darkMode ? 'rgba(139,92,246,0.15)' : '#ede9fe',
                  border: `1px solid ${darkMode ? 'rgba(139,92,246,0.2)' : '#ddd6fe'}`,
                }}
              >
                <Zap className="w-4 h-4" style={{ color: accentColor }} />
              </div>
              <p 
                className="text-[10px] font-extrabold uppercase tracking-[0.15em]" 
                style={{ color: accentColor }}
              >
                In this mission you'll
              </p>
            </div>

            <ul className="space-y-4">
              {whatYoullDo.map((item, i) => (
                <li 
                  key={i} 
                  className="flex items-start gap-4 group"
                  style={{
                    animation: `fadeInUp 0.4s ease-out ${i * 0.1}s both`,
                  }}
                >
                  {/* Enhanced step number with gradient */}
                  <span
                    className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold transition-all duration-200 group-hover:scale-110"
                    style={{
                      background: darkMode 
                        ? `linear-gradient(135deg, rgba(139,92,246,0.25), rgba(139,92,246,0.15))`
                        : `linear-gradient(135deg, #ede9fe, #f5f3ff)`,
                      color: accentColor,
                      border: `1.5px solid ${darkMode ? 'rgba(139,92,246,0.3)' : '#ddd6fe'}`,
                      boxShadow: darkMode 
                        ? '0 2px 8px rgba(139,92,246,0.15)' 
                        : '0 2px 8px rgba(139,92,246,0.1)',
                    }}
                  >
                    {i + 1}
                  </span>
                  
                  <span 
                    className="text-sm leading-[1.7] pt-1.5 flex-1" 
                    style={{ color: textPrimary }}
                  >
                    {item}
                  </span>
                  
                  {/* Subtle check icon on hover */}
                  <ChevronRight 
                    className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity duration-200 mt-2" 
                    style={{ color: textMuted }}
                  />
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {!isCompleted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full max-w-md py-4 px-8 rounded-xl font-bold text-base text-white transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 group relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 50%, #5b21b6 100%)',
            boxShadow: '0 4px 24px rgba(124,58,237,0.4), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          {/* Shimmer effect */}
          <div 
            className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
            style={{
              background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
            }}
          />
          
          <Sparkles className="w-5 h-5 group-hover:rotate-12 transition-transform duration-200" />
          <span className="relative">Start mission</span>
          <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform duration-200" />
        </button>
      )}

      <style jsx>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
      `}</style>
    </div>
  );
}