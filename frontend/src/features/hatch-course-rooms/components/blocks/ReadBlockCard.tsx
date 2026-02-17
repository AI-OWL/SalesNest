'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, ChevronUp, BookOpen, Lightbulb, ChevronLeft, ChevronRight, User, AlertTriangle, Zap } from 'lucide-react';
import type { ReadBlock as ReadBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface ReadBlockCardProps {
  block: ReadBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ReadBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: ReadBlockCardProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [conceptIndex, setConceptIndex] = useState(0);
  const concepts = block.content.concepts ?? [];
  const examples = block.content.examples ?? [];
  const hasConcepts = concepts.length > 0;

  const D = tokens(darkMode);

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<BookOpen className="w-5 h-5" style={{ color: darkMode ? '#a78bfa' : '#7c3aed' }} />}
        iconBg={darkMode ? 'rgba(139,92,246,0.12)' : '#ede9fe'}
        iconBorder={darkMode ? 'rgba(139,92,246,0.25)' : '#c4b5fd'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="#8b5cf6"
      />

      {/* Body text in accent card */}
      <div 
        className="rounded-2xl p-6"
        style={{
          background: darkMode ? 'rgba(139,92,246,0.05)' : '#faf8ff',
          border: `1px solid ${darkMode ? 'rgba(139,92,246,0.1)' : '#ede9fe'}`,
        }}
      >
        <p className="text-[15px] leading-[1.75] max-w-2xl" style={{ color: D.textSec }}>
          {block.content.body}
        </p>
      </div>

      {/* Prospect Dossier - Enhanced Card */}
      {block.content.prospectDossier && (block.content.prospectDossier.name || block.content.prospectDossier.role || block.content.prospectDossier.company || block.content.prospectDossier.context) && (
        <div className="rounded-2xl overflow-hidden shadow-xl" style={{ border: `1.5px solid ${darkMode ? 'rgba(139,92,246,0.2)' : '#ddd6fe'}` }}>
          {/* Gradient top bar */}
          <div className="h-1" style={{ background: 'linear-gradient(90deg, #8b5cf6, #a78bfa, #8b5cf6)' }} />
          
          <div className="bg-white dark:bg-gray-900 p-8 relative">
            {/* Decorative gradient blob */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-100 to-pink-100 dark:from-purple-900/20 dark:to-pink-900/20 rounded-bl-full opacity-50" />
            
            <div className="relative">
              {/* Header */}
              <div className="flex items-center gap-3 mb-6">
                <div 
                  className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
                  style={{
                    background: darkMode ? 'rgba(139,92,246,0.15)' : 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
                  }}
                >
                  <User className="w-6 h-6" style={{ color: darkMode ? '#a78bfa' : 'white' }} />
                </div>
                <h2 className="text-xl font-bold" style={{ color: '#8b5cf6' }}>PROSPECT INTEL</h2>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-6">
                {block.content.prospectDossier.name && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#8b5cf6' }}>Name</label>
                    <p className="text-lg font-bold" style={{ color: D.textPri }}>{block.content.prospectDossier.name}</p>
                  </div>
                )}
                {block.content.prospectDossier.role && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#8b5cf6' }}>Role</label>
                    <p className="text-lg font-bold" style={{ color: D.textPri }}>{block.content.prospectDossier.role}</p>
                  </div>
                )}
              </div>

              {block.content.prospectDossier.company && (
                <div className="mt-6 space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wide" style={{ color: '#8b5cf6' }}>Company</label>
                  <p className="text-lg font-bold" style={{ color: D.textPri }}>{block.content.prospectDossier.company}</p>
                </div>
              )}

              {block.content.prospectDossier.context && (
                <div className="mt-6 p-4 rounded-xl" style={{ background: darkMode ? 'rgba(139,92,246,0.08)' : 'linear-gradient(90deg, #faf5ff, #fdf4ff)', border: `1px solid ${darkMode ? 'rgba(139,92,246,0.15)' : '#e9d5ff'}` }}>
                  <label className="text-xs font-semibold uppercase tracking-wide mb-2 block" style={{ color: '#8b5cf6' }}>Context</label>
                  <p className="leading-relaxed" style={{ color: D.textSec }}>{block.content.prospectDossier.context}</p>
                </div>
              )}

              {/* Interactive link */}
              <button className="mt-4 text-sm font-medium flex items-center gap-2 group transition-all hover:gap-3" style={{ color: '#8b5cf6' }}>
                <span>View full profile</span>
                <ChevronRight className="w-4 h-4 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pain Signals - Enhanced with hover effects */}
      {block.content.painSignals && block.content.painSignals.length > 0 && (
        <div className="rounded-2xl overflow-hidden shadow-xl" style={{ border: `1.5px solid ${darkMode ? 'rgba(245,158,11,0.2)' : '#fde68a'}` }}>
          <div className="h-1" style={{ background: 'linear-gradient(90deg, #f59e0b, #fbbf24, #f59e0b)' }} />
          
          <div className="bg-white dark:bg-gray-900 p-8">
            <div className="flex items-center gap-3 mb-6">
              <div 
                className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
                style={{
                  background: darkMode ? 'rgba(245,158,11,0.15)' : 'linear-gradient(135deg, #f59e0b, #d97706)',
                }}
              >
                <AlertTriangle className="w-6 h-6" style={{ color: darkMode ? '#fbbf24' : 'white' }} />
              </div>
              <div>
                <h2 className="text-xl font-bold" style={{ color: '#f59e0b' }}>PAIN SIGNALS</h2>
                <p className="text-sm" style={{ color: D.textMuted }}>Listen for these key indicators</p>
              </div>
            </div>

            <div className="space-y-3">
              {block.content.painSignals.map((signal, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="p-4 rounded-xl border-l-4 transition-all duration-300 cursor-pointer group hover:translate-x-2"
                  style={{
                    background: darkMode ? 'rgba(245,158,11,0.06)' : 'linear-gradient(90deg, #fffbeb, #fef3c7)',
                    borderLeftColor: '#f59e0b',
                    borderWidth: '4px',
                  }}
                >
                  <div className="flex items-start gap-3">
                    <div 
                      className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5"
                      style={{
                        background: '#f59e0b',
                      }}
                    >
                      <Zap className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1">
                      <p className="leading-relaxed" style={{ color: D.textSec }}>
                        <span className="font-semibold" style={{ color: D.textPri }}>{signal}</span>
                      </p>
                      <div className="mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="inline-block px-2 py-1 bg-white/70 dark:bg-gray-800/70 rounded text-xs font-medium" style={{ color: D.textSec }}>
                          💡 Dig deeper into this
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Pro Tip */}
            <div className="mt-6 p-4 rounded-xl" style={{ background: darkMode ? 'rgba(59,130,246,0.08)' : 'linear-gradient(90deg, #eff6ff, #dbeafe)', border: `1px solid ${darkMode ? 'rgba(59,130,246,0.2)' : '#bfdbfe'}` }}>
              <div className="flex items-start gap-3">
                <div 
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: '#3b82f6' }}
                >
                  <Lightbulb className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-semibold mb-1" style={{ color: darkMode ? '#60a5fa' : '#1e40af' }}>Pro Tip</h4>
                  <p className="text-sm leading-relaxed" style={{ color: darkMode ? '#93c5fd' : '#1e3a8a' }}>
                    Pain signals are invitations to go deeper. Don't just note them—explore the underlying business impact.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Concept Carousel - Enhanced */}
      {hasConcepts && (
        <div className="rounded-2xl shadow-lg overflow-hidden" style={{ background: darkMode ? D.surfaceBg : 'white', border: `1px solid ${D.border}` }}>
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wide" style={{ color: D.textMuted }}>KEY CONCEPTS</h3>
                <p className="text-lg font-bold mt-1" style={{ color: '#8b5cf6' }}>{conceptIndex + 1}/{concepts.length}</p>
              </div>
            </div>

            <div className="relative min-h-[180px]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={conceptIndex}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.3 }}
                  className="p-6 rounded-2xl border-2"
                  style={{
                    background: darkMode ? 'rgba(139,92,246,0.08)' : 'linear-gradient(135deg, #faf5ff, #fdf4ff)',
                    borderColor: darkMode ? 'rgba(139,92,246,0.2)' : '#e9d5ff',
                  }}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div 
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: darkMode ? 'rgba(139,92,246,0.15)' : 'linear-gradient(135deg, #8b5cf6, #a78bfa)',
                      }}
                    >
                      <Lightbulb className="w-6 h-6" style={{ color: darkMode ? '#a78bfa' : 'white' }} />
                    </div>
                    <h4 className="text-lg font-bold" style={{ color: D.textPri }}>{concepts[conceptIndex]}</h4>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="flex items-center justify-between mt-6">
                <NavBtn 
                  onClick={() => setConceptIndex(Math.max(0, conceptIndex - 1))} 
                  disabled={conceptIndex === 0} 
                  darkMode={darkMode}
                >
                  <ChevronLeft className="w-5 h-5" />
                </NavBtn>
                
                <div className="flex gap-2">
                  {concepts.map((_, i) => (
                    <button
                      key={i}
                      onClick={() => setConceptIndex(i)}
                      className="transition-all duration-300 rounded-full"
                      style={{
                        width: i === conceptIndex ? 32 : 8,
                        height: 8,
                        background: i === conceptIndex 
                          ? 'linear-gradient(90deg, #8b5cf6, #a78bfa)' 
                          : darkMode ? '#2e2855' : '#ddd6f0',
                      }}
                    />
                  ))}
                </div>
                
                <NavBtn 
                  onClick={() => setConceptIndex(Math.min(concepts.length - 1, conceptIndex + 1))} 
                  disabled={conceptIndex === concepts.length - 1} 
                  darkMode={darkMode}
                >
                  <ChevronRight className="w-5 h-5" />
                </NavBtn>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Examples Accordion */}
      {examples.length > 0 && (
        <div className="rounded-2xl overflow-hidden" style={{ border: `1px solid ${D.border}`, background: darkMode ? D.surfaceBg : 'white' }}>
          <button 
            type="button" 
            onClick={() => setExamplesOpen(!examplesOpen)} 
            className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-opacity-50"
            style={{ 
              color: D.textPri,
              background: examplesOpen ? (darkMode ? 'rgba(139,92,246,0.05)' : '#faf8ff') : 'transparent',
            }}
          >
            <span className="flex items-center gap-2 font-bold">
              <Lightbulb className="w-4 h-4" style={{ color: '#8b5cf6' }} />
              Examples
            </span>
            {examplesOpen ? <ChevronUp className="h-5 w-5" style={{ color: D.textMuted }} /> : <ChevronDown className="h-5 w-5" style={{ color: D.textMuted }} />}
          </button>
          
          <AnimatePresence>
            {examplesOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="px-6 pb-6 space-y-3">
                  {examples.map((ex, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className="flex items-start gap-3 p-4 rounded-xl"
                      style={{ background: darkMode ? '#1e1b3a' : '#f5f3ff' }}
                    >
                      <span 
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5"
                        style={{ 
                          background: darkMode ? 'rgba(139,92,246,0.15)' : '#ddd6fe', 
                          color: '#8b5cf6' 
                        }}
                      >
                        {i + 1}
                      </span>
                      <span className="text-sm leading-relaxed" style={{ color: D.textSec }}>{ex}</span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Key Takeaway - Gradient Card */}
      {block.content.keyTakeaway && (
        <div 
          className="rounded-2xl p-8 shadow-xl text-white relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, #7c3aed 0%, #8b5cf6 50%, #a855f7 100%)',
          }}
        >
          <div className="flex items-start gap-4 relative z-10">
            <div 
              className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{
                background: 'rgba(255,255,255,0.2)',
                backdropFilter: 'blur(10px)',
              }}
            >
              <Lightbulb className="w-7 h-7 text-yellow-300 animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide mb-2 text-purple-200">KEY TAKEAWAY</h3>
              <p className="text-xl font-bold leading-relaxed">{block.content.keyTakeaway}</p>
            </div>
          </div>
          
          {/* Decorative gradient orbs */}
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-pink-500 rounded-full opacity-20 blur-3xl" />
          <div className="absolute -bottom-10 -left-10 w-40 h-40 bg-purple-400 rounded-full opacity-20 blur-3xl" />
        </div>
      )}

      {!isCompleted && <CTAButton onClick={onMarkComplete} label="I understand — Continue" gradient="linear-gradient(135deg, #7c3aed, #6d28d9)" shadow="rgba(124,58,237,0.35)" />}
    </div>
  );
}

/* Helper Components */

function tokens(dark: boolean) {
  return {
    surfaceBg: dark ? '#0d0b22' : '#f3f1fa',
    border: dark ? '#2a2555' : '#e6e0f5',
    textPri: dark ? '#e2d6ff' : '#1e1b3a',
    textSec: dark ? '#a89dd4' : '#584d80',
    textMuted: dark ? '#6b5fad' : '#9b8ec4',
  };
}

function NavBtn({ onClick, disabled, darkMode, children }: { onClick: () => void; disabled: boolean; darkMode: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:scale-110 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:scale-100"
      style={{
        background: !disabled ? (darkMode ? 'rgba(139,92,246,0.12)' : '#ede9fe') : 'transparent',
        border: !disabled ? `1.5px solid ${darkMode ? 'rgba(139,92,246,0.25)' : '#ddd6fe'}` : '1px solid transparent',
        color: darkMode ? '#a78bfa' : '#7c3aed',
      }}
    >
      {children}
    </button>
  );
}

export function CTAButton({ onClick, label, gradient, shadow }: { onClick: () => void; label: string; gradient: string; shadow: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-5 px-8 rounded-xl font-bold text-lg text-white transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-3 group relative overflow-hidden"
      style={{
        background: gradient,
        boxShadow: `0 4px 24px ${shadow}, inset 0 1px 0 rgba(255,255,255,0.2)`,
      }}
    >
      {/* Shimmer effect */}
      <div 
        className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000"
        style={{
          background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent)',
        }}
      />
      <span className="relative">{label}</span>
      <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform relative" />
    </button>
  );
}