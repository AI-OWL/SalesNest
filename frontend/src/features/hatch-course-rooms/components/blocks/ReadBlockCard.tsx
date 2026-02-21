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
}

export function ReadBlockCard({ block, isCompleted, onMarkComplete }: ReadBlockCardProps) {
  const [examplesOpen, setExamplesOpen] = useState(false);
  const [conceptIndex, setConceptIndex] = useState(0);
  const concepts = block.content.concepts ?? [];
  const examples = block.content.examples ?? [];
  const hasConcepts = concepts.length > 0;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<BookOpen className="w-5 h-5 text-primary" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Body text in accent card */}
      <div className="rounded-2xl p-6 bg-primary/5 border border-primary/10">
        <p className="text-[15px] leading-[1.75] max-w-2xl text-muted-foreground">
          {block.content.body}
        </p>
      </div>

      {/* Prospect Dossier */}
      {block.content.prospectDossier && (block.content.prospectDossier.name || block.content.prospectDossier.role || block.content.prospectDossier.company || block.content.prospectDossier.context) && (
        <div className="rounded-2xl overflow-hidden shadow-xl border-[1.5px] border-primary/20">
          {/* Gradient top bar */}
          <div
            className="h-1"
            style={{ background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.6), hsl(var(--primary)))' }}
          />

          <div className="bg-card p-8 relative">
            {/* Decorative gradient blob */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-primary/10 to-primary/5 rounded-bl-full opacity-50" />

            <div className="relative">
              {/* Header */}
              <div className="flex items-center gap-3 mb-6">
                <div
                  className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
                  }}
                >
                  <User className="w-6 h-6 text-primary-foreground" />
                </div>
                <h2 className="text-xl font-bold text-primary">PROSPECT INTEL</h2>
              </div>

              {/* Info Grid */}
              <div className="grid grid-cols-2 gap-6">
                {block.content.prospectDossier.name && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-primary">Name</label>
                    <p className="text-lg font-bold text-foreground">{block.content.prospectDossier.name}</p>
                  </div>
                )}
                {block.content.prospectDossier.role && (
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wide text-primary">Role</label>
                    <p className="text-lg font-bold text-foreground">{block.content.prospectDossier.role}</p>
                  </div>
                )}
              </div>

              {block.content.prospectDossier.company && (
                <div className="mt-6 space-y-2">
                  <label className="text-xs font-semibold uppercase tracking-wide text-primary">Company</label>
                  <p className="text-lg font-bold text-foreground">{block.content.prospectDossier.company}</p>
                </div>
              )}

              {block.content.prospectDossier.context && (
                <div className="mt-6 p-4 rounded-xl bg-primary/5 border border-primary/10">
                  <label className="text-xs font-semibold uppercase tracking-wide mb-2 block text-primary">Context</label>
                  <p className="leading-relaxed text-muted-foreground">{block.content.prospectDossier.context}</p>
                </div>
              )}

              <button className="mt-4 text-sm font-medium flex items-center gap-2 group transition-all hover:gap-3 text-primary">
                <span>View full profile</span>
                <ChevronRight className="w-4 h-4 transition-transform" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pain Signals */}
      {block.content.painSignals && block.content.painSignals.length > 0 && (
        <div className="rounded-2xl overflow-hidden shadow-xl border-[1.5px] border-accent/20">
          <div
            className="h-1"
            style={{ background: 'linear-gradient(90deg, hsl(var(--accent)), hsl(var(--accent) / 0.6), hsl(var(--accent)))' }}
          />

          <div className="bg-card p-8">
            <div className="flex items-center gap-3 mb-6">
              <div
                className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
                style={{
                  background: 'linear-gradient(135deg, hsl(var(--accent)), hsl(var(--accent) / 0.8))',
                }}
              >
                <AlertTriangle className="w-6 h-6 text-accent-foreground" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-accent">PAIN SIGNALS</h2>
                <p className="text-sm text-muted-foreground">Listen for these key indicators</p>
              </div>
            </div>

            <div className="space-y-3">
              {block.content.painSignals.map((signal, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="p-4 rounded-xl border-l-4 transition-all duration-300 cursor-pointer group hover:translate-x-2 bg-accent/5 border-accent"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 bg-accent">
                      <Zap className="w-4 h-4 text-accent-foreground" />
                    </div>
                    <div className="flex-1">
                      <p className="leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-foreground">{signal}</span>
                      </p>
                      <div className="mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                        <span className="inline-block px-2 py-1 bg-muted rounded text-xs font-medium text-muted-foreground">
                          Dig deeper into this
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Pro Tip */}
            <div className="mt-6 p-4 rounded-xl bg-primary/5 border border-primary/10">
              <div className="flex items-start gap-3">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{ background: 'hsl(var(--primary))' }}
                >
                  <Lightbulb className="w-5 h-5 text-primary-foreground" />
                </div>
                <div>
                  <h4 className="font-semibold mb-1 text-primary">Pro Tip</h4>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    Pain signals are invitations to go deeper. Don't just note them — explore the underlying business impact.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Concept Carousel */}
      {hasConcepts && (
        <div className="rounded-2xl shadow-lg overflow-hidden bg-card border border-border">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">KEY CONCEPTS</h3>
                <p className="text-lg font-bold mt-1 text-primary">{conceptIndex + 1}/{concepts.length}</p>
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
                  className="p-6 rounded-2xl border-2 bg-primary/5 border-primary/20"
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center"
                      style={{
                        background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))',
                      }}
                    >
                      <Lightbulb className="w-6 h-6 text-primary-foreground" />
                    </div>
                    <h4 className="text-lg font-bold text-foreground">{concepts[conceptIndex]}</h4>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="flex items-center justify-between mt-6">
                <NavBtn
                  onClick={() => setConceptIndex(Math.max(0, conceptIndex - 1))}
                  disabled={conceptIndex === 0}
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
                          ? 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.7))'
                          : 'hsl(var(--muted))',
                      }}
                    />
                  ))}
                </div>

                <NavBtn
                  onClick={() => setConceptIndex(Math.min(concepts.length - 1, conceptIndex + 1))}
                  disabled={conceptIndex === concepts.length - 1}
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
        <div className="rounded-2xl overflow-hidden border border-border bg-card">
          <button
            type="button"
            onClick={() => setExamplesOpen(!examplesOpen)}
            className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-primary/5"
          >
            <span className="flex items-center gap-2 font-bold text-foreground">
              <Lightbulb className="w-4 h-4 text-primary" />
              Examples
            </span>
            {examplesOpen ? <ChevronUp className="h-5 w-5 text-muted-foreground" /> : <ChevronDown className="h-5 w-5 text-muted-foreground" />}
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
                      className="flex items-start gap-3 p-4 rounded-xl bg-primary/5"
                    >
                      <span className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 bg-primary/10 text-primary">
                        {i + 1}
                      </span>
                      <span className="text-sm leading-relaxed text-muted-foreground">{ex}</span>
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
          className="rounded-2xl p-8 shadow-xl text-primary-foreground relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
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
              <Lightbulb className="w-7 h-7 text-accent animate-pulse" />
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wide mb-2 opacity-80">KEY TAKEAWAY</h3>
              <p className="text-xl font-bold leading-relaxed">{block.content.keyTakeaway}</p>
            </div>
          </div>

          {/* Decorative gradient orbs */}
          <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full opacity-20 blur-3xl" style={{ background: 'hsl(var(--accent))' }} />
          <div className="absolute -bottom-10 -left-10 w-40 h-40 rounded-full opacity-20 blur-3xl" style={{ background: 'hsl(var(--primary-hover))' }} />
        </div>
      )}

      {!isCompleted && <CTAButton onClick={onMarkComplete} label="I understand — Continue" />}
    </div>
  );
}

/* Helper Components */

function NavBtn({ onClick, disabled, children }: { onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="w-10 h-10 rounded-xl flex items-center justify-center transition-all hover:scale-110 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:scale-100 bg-primary/10 border-[1.5px] border-primary/20 text-primary disabled:bg-transparent disabled:border-transparent"
    >
      {children}
    </button>
  );
}

export function CTAButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full py-5 px-8 rounded-xl font-bold text-lg text-primary-foreground transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-3 group relative overflow-hidden"
      style={{
        background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
        boxShadow: '0 4px 24px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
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
