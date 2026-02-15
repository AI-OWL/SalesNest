'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Check, X, Zap, ArrowRight } from 'lucide-react';
import type { SignalMatchBlock } from '../../types';

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

interface SignalMatchCardProps {
  block: SignalMatchBlock;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function SignalMatchCard({ 
  block, 
  isCompleted, 
  onMarkComplete, 
  darkMode = false 
}: SignalMatchCardProps) {
  const { instruction, pairs } = block.content;
  const meaningOptions = useMemo(() => shuffle(Array.from(new Set(pairs.map((p) => p.meaning)))), [pairs]);
  const [selectedStatementIndex, setSelectedStatementIndex] = useState<number | null>(null);
  const [selections, setSelections] = useState<Record<number, string>>({});
  const [submitted, setSubmitted] = useState(false);

  const allSelected = pairs.every((_, i) => selections[i] != null && selections[i] !== '');
  const results = useMemo(
    () => (submitted ? pairs.map((p, i) => ({ correct: selections[i] === p.meaning })) : null),
    [submitted, pairs, selections]
  );
  const allCorrect = results?.every((r) => r.correct) ?? false;
  const correctCount = results?.filter(r => r.correct).length ?? 0;

  const handleSelectMeaning = (meaning: string) => {
    if (selectedStatementIndex === null) return;
    setSelections((prev) => ({ ...prev, [selectedStatementIndex]: meaning }));
    setSelectedStatementIndex(null);
  };

  const handleSubmit = () => {
    if (!submitted) {
      setSubmitted(true);
      return;
    }
    onMarkComplete();
  };

  return (
    <div className={`min-h-screen flex items-center justify-center p-6 ${
      darkMode ? 'bg-gray-900' : 'bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50'
    }`}>
      <div className="w-full max-w-6xl">
        {/* Header */}
        <div className="mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-purple-100 border border-purple-200 mb-3">
            <Zap className="w-3.5 h-3.5 text-purple-600" />
            <span className="text-xs font-bold text-purple-600 uppercase tracking-wide">
              Signal Match
            </span>
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">{block.title}</h1>
          <p className="text-sm text-gray-600">{instruction}</p>
        </div>

        {/* Main Matching Interface */}
        <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
          <div className="grid grid-cols-2 divide-x divide-gray-100">
            {/* LEFT: Prospect Statements */}
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Prospect Statements
                </h3>
                {!submitted && selectedStatementIndex !== null && (
                  <div className="text-xs text-purple-600 font-medium animate-pulse">
                    → Select a signal type
                  </div>
                )}
              </div>
              
              <div className="space-y-2">
                {pairs.map((pair, i) => {
                  const isSelected = selectedStatementIndex === i;
                  const hasSelection = selections[i] != null;
                  const isCorrect = submitted && results?.[i]?.correct;
                  const isWrong = submitted && results && !results[i].correct;

                  return (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                    >
                      <button
                        onClick={() => !submitted && setSelectedStatementIndex(isSelected ? null : i)}
                        disabled={submitted}
                        className={`
                          w-full text-left rounded-xl px-4 py-3 transition-all border-2 relative
                          ${submitted
                            ? isCorrect
                              ? 'bg-green-50 border-green-300 cursor-default'
                              : isWrong
                              ? 'bg-red-50 border-red-300 cursor-default'
                              : 'bg-gray-50 border-gray-200 cursor-default'
                            : isSelected
                            ? 'bg-purple-50 border-purple-400 shadow-md scale-105'
                            : hasSelection
                            ? 'bg-blue-50 border-blue-300'
                            : 'bg-white border-gray-200 hover:border-purple-200 hover:bg-purple-50/50'
                          }
                        `}
                      >
                        <div className="flex items-start gap-3">
                          {/* Number badge */}
                          <div className={`
                            w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0
                            ${submitted
                              ? isCorrect
                                ? 'bg-green-500 text-white'
                                : isWrong
                                ? 'bg-red-500 text-white'
                                : 'bg-gray-300 text-gray-600'
                              : isSelected
                              ? 'bg-purple-500 text-white'
                              : hasSelection
                              ? 'bg-blue-500 text-white'
                              : 'bg-gray-200 text-gray-600'
                            }
                          `}>
                            {submitted ? (isCorrect ? '✓' : '✗') : i + 1}
                          </div>
                          
                          {/* Statement text */}
                          <div className="flex-1">
                            <p className="text-sm text-gray-900 leading-relaxed">
                              "{pair.signal}"
                            </p>
                            
                            {/* Show selected meaning */}
                            {hasSelection && !submitted && (
                              <div className="mt-2 flex items-center gap-2 text-xs text-blue-600 font-medium">
                                <ArrowRight className="w-3 h-3" />
                                {selections[i]}
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Signal Types */}
            <div className="p-6 bg-gray-50">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-4">
                Buying Signal Types
              </h3>
              
              <div className="space-y-2">
                {meaningOptions.map((meaning, i) => {
                  const isUsed = Object.values(selections).includes(meaning);
                  const isCorrectAnswer = submitted && pairs.some(p => p.meaning === meaning);

                  return (
                    <motion.button
                      key={meaning}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.1 }}
                      onClick={() => !submitted && handleSelectMeaning(meaning)}
                      disabled={submitted || selectedStatementIndex === null}
                      className={`
                        w-full text-left rounded-xl px-4 py-3 transition-all border-2
                        ${submitted
                          ? 'bg-white border-gray-200 cursor-default opacity-60'
                          : selectedStatementIndex === null
                          ? 'bg-white border-gray-200 cursor-not-allowed opacity-40'
                          : isUsed
                          ? 'bg-gray-200 border-gray-300 opacity-50'
                          : 'bg-white border-gray-300 hover:border-purple-400 hover:bg-purple-50 hover:scale-105 cursor-pointer'
                        }
                      `}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`
                          w-6 h-6 rounded-lg flex items-center justify-center shrink-0
                          ${isUsed && !submitted ? 'bg-blue-500' : 'bg-gray-300'}
                        `}>
                          {isUsed && !submitted && (
                            <Check className="w-4 h-4 text-white" />
                          )}
                        </div>
                        <span className="text-sm font-medium text-gray-900">
                          {meaning}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>

              {/* Helper text */}
              {!submitted && (
                <div className="mt-4 p-3 bg-purple-50 border border-purple-100 rounded-lg">
                  <div className="flex items-start gap-2">
                    <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-purple-700 leading-relaxed">
                      Click a statement on the left, then click its matching signal type here
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Results Panel */}
          <AnimatePresence>
            {submitted && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="border-t border-gray-100"
              >
                <div className={`p-6 ${
                  allCorrect 
                    ? 'bg-gradient-to-r from-green-50 to-emerald-50' 
                    : 'bg-gradient-to-r from-orange-50 to-amber-50'
                }`}>
                  <div className="flex items-start gap-4">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                      allCorrect 
                        ? 'bg-green-500' 
                        : 'bg-orange-500'
                    }`}>
                      {allCorrect ? (
                        <Check className="w-6 h-6 text-white" />
                      ) : (
                        <Sparkles className="w-6 h-6 text-white" />
                      )}
                    </div>
                    <div className="flex-1">
                      <h3 className={`text-lg font-bold mb-2 ${
                        allCorrect ? 'text-green-900' : 'text-orange-900'
                      }`}>
                        {allCorrect 
                          ? 'Perfect! You nailed it!' 
                          : `${correctCount} out of ${pairs.length} correct`}
                      </h3>
                      <p className={`text-sm leading-relaxed ${
                        allCorrect ? 'text-green-700' : 'text-orange-700'
                      }`}>
                        {allCorrect
                          ? "You've got a sharp eye for patterns. Use this on real calls to read the room."
                          : 'Review the correct matches above. Recognizing these signals helps you adapt on live calls.'}
                      </p>
                    </div>
                  </div>

                  {/* Show correct answers */}
                  {!allCorrect && (
                    <div className="mt-4 pt-4 border-t border-orange-200">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-orange-900 mb-3">
                        Correct Matches:
                      </h4>
                      <div className="space-y-2">
                        {pairs.map((pair, i) => (
                          <div key={i} className="flex items-start gap-3 text-xs">
                            <div className="w-5 h-5 bg-green-500 rounded-lg flex items-center justify-center text-white font-bold shrink-0">
                              {i + 1}
                            </div>
                            <div className="flex-1">
                              <span className="text-gray-700">"{pair.signal}"</span>
                              <span className="mx-2 text-orange-600">→</span>
                              <span className="font-medium text-green-700">{pair.meaning}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Action Button */}
        {!isCompleted && (
          <div className="mt-6">
            <button
              onClick={handleSubmit}
              disabled={!submitted && !allSelected}
              className={`
                w-full max-w-md mx-auto block py-4 rounded-xl font-bold text-base text-white transition-all shadow-lg
                flex items-center justify-center gap-2
                ${!submitted && !allSelected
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
                  <ArrowRight className="w-5 h-5" />
                </>
              ) : (
                <>
                  Check my matches
                  <Check className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}