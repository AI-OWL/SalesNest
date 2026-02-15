'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Target, Lightbulb, Check, Briefcase, Building } from 'lucide-react';
import type { IcpProfileHighlightBlock } from '../../types';

interface IcpProfileHighlightCardProps {
  block: IcpProfileHighlightBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function IcpProfileHighlightCard({ 
  block, 
  isCompleted, 
  onMarkComplete, 
  darkMode = false 
}: IcpProfileHighlightCardProps) {
  const { instruction, profile, keyPointOptions, suggestedKeys } = block.content;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);

  const toggle = (opt: string) => {
    if (submitted) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(opt)) next.delete(opt);
      else next.add(opt);
      return next;
    });
  };

  const handleContinue = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  const hasSuggested = suggestedKeys && suggestedKeys.length > 0;
  const { name, role, company, quote, bullets } = profile;

  return (
    <div className={`min-h-screen flex items-center justify-center p-6 ${
      darkMode ? 'bg-gray-900' : 'bg-gradient-to-br from-blue-50 via-purple-50 to-pink-50'
    }`}>
      <div className="w-full max-w-6xl">
        {/* Header */}
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-blue-100 border border-blue-200 mb-3">
            <Target className="w-3.5 h-3.5 text-blue-600" />
            <span className="text-xs font-bold text-blue-600 uppercase tracking-wide">
              ICP Profile
            </span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{block.title}</h1>
          <p className="text-sm text-gray-600">{instruction}</p>
        </div>

        {/* Two Column Layout */}
        <div className="grid grid-cols-2 gap-6">
          {/* LEFT: Profile Card */}
          <div className="space-y-4">
            {/* Profile Header - Compact */}
            <div className="bg-gradient-to-r from-blue-500 to-purple-500 rounded-2xl p-6 relative overflow-hidden">
              <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full" />
              
              <div className="flex items-start gap-4 relative z-10">
                <div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-xl border-2 border-white/30 flex items-center justify-center shrink-0">
                  <User className="w-8 h-8 text-white" />
                </div>
                
                <div className="flex-1 min-w-0">
                  <h2 className="text-2xl font-bold text-white mb-2">{name}</h2>
                  <div className="flex flex-wrap gap-2">
                    {role && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/20 backdrop-blur-sm rounded-lg border border-white/30">
                        <Briefcase className="w-3.5 h-3.5 text-white" />
                        <span className="text-xs font-medium text-white">{role}</span>
                      </div>
                    )}
                    {company && (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-white/20 backdrop-blur-sm rounded-lg border border-white/30">
                        <Building className="w-3.5 h-3.5 text-white" />
                        <span className="text-xs font-medium text-white">{company}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {quote && (
                <div className="mt-4 bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl p-3 relative">
                  <p className="text-white/95 italic text-sm relative z-10">{quote}</p>
                </div>
              )}
            </div>

            {/* Key Details - Compact */}
            {bullets && bullets.length > 0 && (
              <div className="bg-white rounded-xl shadow-md border border-gray-100 p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
                  Key Details
                </h3>
                <div className="space-y-2">
                  {bullets.map((bullet, i) => (
                    <div key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <Check className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                      <span>{bullet}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Selection Area */}
          <div className="space-y-4">
            {/* Selection Card */}
            <div className="bg-white rounded-2xl shadow-md border border-gray-100 p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
                  <Target className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    What key points do you see?
                  </h3>
                  <p className="text-xs text-gray-500">Select all that apply</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {keyPointOptions.map((opt, i) => {
                  const isSelected = selected.has(opt);
                  const isCorrect = submitted && suggestedKeys?.includes(opt);
                  const isWrong = submitted && isSelected && !suggestedKeys?.includes(opt);

                  return (
                    <button
                      key={opt}
                      onClick={() => toggle(opt)}
                      disabled={submitted}
                      className={`
                        px-3 py-2 rounded-lg font-medium text-xs transition-all border-2
                        ${submitted
                          ? isCorrect
                            ? 'bg-green-50 border-green-300 text-green-700'
                            : isWrong
                            ? 'bg-red-50 border-red-300 text-red-700'
                            : 'bg-gray-50 border-gray-200 text-gray-500 opacity-50'
                          : isSelected
                          ? 'bg-purple-50 border-purple-300 text-purple-700'
                          : 'bg-white border-gray-200 text-gray-700 hover:border-purple-200'
                        }
                        ${!submitted && 'hover:scale-105'}
                      `}
                    >
                      <div className="flex items-center gap-1.5">
                        {isSelected && <Check className="w-3 h-3" />}
                        {opt}
                      </div>
                    </button>
                  );
                })}
              </div>

              {!submitted && selected.size > 0 && (
                <div className="mt-3 text-xs text-gray-500">
                  {selected.size} selected
                </div>
              )}
            </div>

            {/* Expert Feedback - Compact */}
            <AnimatePresence>
              {submitted && hasSuggested && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-gradient-to-br from-amber-50 to-orange-50 rounded-2xl border-2 border-amber-200 p-5"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-amber-400 to-orange-500 rounded-xl flex items-center justify-center shrink-0">
                      <Lightbulb className="w-5 h-5 text-white" fill="white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-amber-900 mb-2">
                        Expert Take
                      </h3>
                      <div className="space-y-2">
                        {suggestedKeys.map((key, i) => (
                          <div key={i} className="flex items-start gap-2 text-xs text-amber-900">
                            <Check className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{key}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        </div>

        {/* Action Button - Always Visible */}
        {!isCompleted && (
          <div className="mt-6">
            <button
              onClick={handleContinue}
              disabled={!submitted && selected.size === 0}
              className={`
                w-full max-w-md mx-auto block py-4 rounded-xl font-bold text-base text-white transition-all shadow-lg
                flex items-center justify-center gap-2
                ${!submitted && selected.size === 0
                  ? 'bg-gray-300 cursor-not-allowed opacity-50'
                  : submitted
                  ? 'bg-gradient-to-r from-green-600 to-green-500 hover:shadow-green-500/50 hover:scale-[1.02]'
                  : 'bg-gradient-to-r from-purple-600 to-purple-500 hover:shadow-purple-500/50 hover:scale-[1.02]'
                }
              `}
            >
              {submitted ? (
                <>
                  Continue
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14M12 5l7 7-7 7"/>
                  </svg>
                </>
              ) : (
                <>
                  Check my picks
                  <Check className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}