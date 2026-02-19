'use client';

import { useState } from 'react';
import { Phone, Mic, MicOff, Lightbulb, ChevronDown, ChevronUp, Zap, Volume2 } from 'lucide-react';
import type { InteractiveCallBlock as InteractiveCallBlockType, CallPhase, EmotionPill } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

const emotionMeta: Record<EmotionPill, { label: string; emoji: string; tokenClass: string; bgClass: string }> = {
  skeptical: { label: 'Skeptical', emoji: '🤨', tokenClass: 'text-accent', bgClass: 'bg-accent/10 border-accent/30' },
  curious: { label: 'Curious', emoji: '🧐', tokenClass: 'text-primary', bgClass: 'bg-primary/10 border-primary/30' },
  rushed: { label: 'Rushed', emoji: '⏱', tokenClass: 'text-destructive', bgClass: 'bg-destructive/10 border-destructive/30' },
  neutral: { label: 'Neutral', emoji: '😐', tokenClass: 'text-muted-foreground', bgClass: 'bg-muted border-border' },
};

const PHASES: CallPhase[] = ['discovery', 'pitch', 'objection', 'close'];

export interface InteractiveCallBlockCardProps {
  block: InteractiveCallBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function InteractiveCallBlockCard({ block, isCompleted, onMarkComplete }: InteractiveCallBlockCardProps) {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [callStarted, setCallStarted] = useState(false);
  const [hintsOpen, setHintsOpen] = useState(false);

  const phases = block.content.phases ?? PHASES;
  const coachingHints = block.content.coachingHints ?? [];
  const emotion = block.content.emotion ?? 'neutral';
  const em = emotionMeta[emotion];

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Phone className="w-5 h-5 text-success" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Scenario */}
      {block.content.scenario && (
        <div className="rounded-2xl p-6 bg-success/5 border border-success/10">
          <div className="flex items-start gap-3 mb-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-success/10">
              <Zap className="w-4 h-4 text-success" />
            </div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.15em] text-success">
              Call Scenario
            </h3>
          </div>
          <p className="text-[15px] leading-[1.7] pl-11 text-muted-foreground">
            {block.content.scenario}
          </p>
        </div>
      )}

      {/* Emotion */}
      <div className="flex items-center gap-3 flex-wrap">
        <span
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold shadow-sm border-[1.5px] ${em.bgClass} ${em.tokenClass}`}
        >
          <span className="text-base">{em.emoji}</span>
          Prospect mood: {em.label}
        </span>
      </div>

      {/* Coaching hints accordion */}
      {coachingHints.length > 0 && (
        <div className="rounded-2xl overflow-hidden shadow-sm border border-border">
          <button
            type="button"
            onClick={() => setHintsOpen(!hintsOpen)}
            className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors bg-accent/5 text-foreground"
          >
            <span className="flex items-center gap-2.5 font-bold">
              <Lightbulb className="w-5 h-5 text-accent" />
              <span>Coaching hints</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-accent/10 text-accent">
                {coachingHints.length}
              </span>
            </span>
            {hintsOpen ? (
              <ChevronUp className="w-5 h-5 text-muted-foreground" />
            ) : (
              <ChevronDown className="w-5 h-5 text-muted-foreground" />
            )}
          </button>

          {hintsOpen && (
            <div className="px-6 pb-5 space-y-2.5">
              {coachingHints.map((hint, i) => (
                <div
                  key={i}
                  className="flex items-start gap-3 rounded-xl px-4 py-3.5 bg-muted"
                >
                  <span className="text-base flex-shrink-0 mt-0.5">💡</span>
                  <span className="text-sm leading-relaxed text-muted-foreground">{hint}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Call phases */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-muted-foreground">
            Call Phases
          </span>
          <span className="text-xs font-bold tabular-nums text-success">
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
                    ? 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))'
                    : past
                    ? 'hsl(var(--success) / 0.1)'
                    : 'hsl(var(--muted))',
                  color: cur ? 'hsl(var(--success-foreground))' : past ? 'hsl(var(--success))' : 'hsl(var(--muted-foreground))',
                  border: cur ? '1.5px solid hsl(var(--success))' : past ? '1.5px solid hsl(var(--success) / 0.3)' : '1.5px solid hsl(var(--border))',
                  boxShadow: cur ? '0 4px 16px hsl(var(--success) / 0.3)' : 'none',
                }}
              >
                {phase}
                {past && !cur && (
                  <div className="absolute -top-1 -right-1 w-4 h-4 bg-success rounded-full flex items-center justify-center">
                    <span className="text-[8px] text-success-foreground">✓</span>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Progress bar */}
        <div className="w-full h-2 rounded-full mt-3 overflow-hidden bg-muted">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${((phaseIndex + 1) / phases.length) * 100}%`,
              background: 'linear-gradient(90deg, hsl(var(--success)), hsl(var(--success) / 0.7))',
              boxShadow: '0 0 12px hsl(var(--success) / 0.4)',
            }}
          />
        </div>
      </div>

      {/* Call interface */}
      {!callStarted ? (
        <div className="rounded-2xl p-10 text-center bg-success/5 border-2 border-dashed border-success/20">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-5 shadow-xl"
            style={{
              background: 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))',
            }}
          >
            <Mic className="w-10 h-10 text-success-foreground" />
          </div>

          <h3 className="text-lg font-bold mb-2 text-foreground">
            Ready to practice?
          </h3>
          <p className="text-sm mb-6 max-w-xs mx-auto text-muted-foreground">
            You'll speak with an AI prospect. Stay in character and apply what you've learned.
          </p>

          <button
            type="button"
            onClick={() => setCallStarted(true)}
            className="px-8 py-4 rounded-xl font-bold text-base text-success-foreground transition-all hover:scale-105 active:scale-95 shadow-xl inline-flex items-center gap-2"
            style={{
              background: 'linear-gradient(135deg, hsl(var(--success)), hsl(var(--success) / 0.8))',
              boxShadow: '0 4px 24px hsl(var(--success) / 0.4), inset 0 1px 0 rgba(255,255,255,0.2)',
            }}
          >
            <Phone className="w-5 h-5" />
            Start practice call
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Waveform */}
          <div
            className="flex items-center justify-center gap-1 py-8 rounded-2xl relative overflow-hidden bg-success/5 border border-success/20"
            style={{ minHeight: 80 }}
          >
            {/* Pulsing indicator */}
            <div className="absolute top-4 right-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-destructive/10 border border-destructive/30">
              <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-xs font-bold text-destructive">LIVE</span>
            </div>

            {Array.from({ length: 40 }, (_, i) => (
              <div
                key={i}
                className="w-1 rounded-full transition-all"
                style={{
                  background: 'hsl(var(--success))',
                  height: `${8 + Math.sin(i * 0.4) * 16 + Math.random() * 10}px`,
                  opacity: 0.5 + Math.random() * 0.5,
                  animation: `waveform 0.7s ease-in-out ${i * 0.04}s infinite alternate`,
                }}
              />
            ))}
            <style>{`@keyframes waveform { from { transform: scaleY(0.6); } to { transform: scaleY(1.4); } }`}</style>
          </div>

          {/* Transcript */}
          <div className="rounded-2xl overflow-hidden shadow-lg border border-border">
            <div className="px-5 py-3 flex items-center justify-between bg-muted border-b border-border">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-bold text-muted-foreground">
                  Live Transcript
                </span>
              </div>
              <div className="w-2 h-2 rounded-full bg-destructive animate-pulse" />
            </div>

            <div className="p-5 space-y-4 text-sm" style={{ minHeight: 120 }}>
              <div className="flex items-start gap-3">
                <span className="text-xs font-bold shrink-0 mt-0.5 px-2 py-0.5 rounded bg-primary/10 text-primary">
                  You
                </span>
                <span className="text-foreground">How does that sound so far?</span>
              </div>

              <div className="flex items-start gap-3">
                <span className="text-xs font-bold shrink-0 mt-0.5 px-2 py-0.5 rounded bg-muted text-muted-foreground">
                  Lead
                </span>
                <span className="italic text-muted-foreground">
                  I'm not sure we have budget this quarter.
                </span>
              </div>

              <p className="text-xs italic pl-12 text-muted-foreground">
                — Transcript updates in real-time during the call.
              </p>
            </div>
          </div>

          {/* Coaching hint */}
          <div className="rounded-xl px-5 py-4 flex items-start gap-3 bg-success/5 border border-success/10">
            <Lightbulb className="w-5 h-5 flex-shrink-0 mt-0.5 text-success" />
            <p className="text-xs leading-relaxed text-success">
              They mentioned budget concerns — try acknowledging before pivoting to value.
            </p>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-4 pt-2">
            <button className="w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-110 bg-muted border-[1.5px] border-border">
              <MicOff className="w-5 h-5 text-muted-foreground" />
            </button>

            <button
              onClick={() => setCallStarted(false)}
              className="px-8 py-3 rounded-full font-bold text-sm text-destructive-foreground transition-all hover:scale-105 active:scale-95 shadow-xl"
              style={{
                background: 'linear-gradient(135deg, hsl(var(--destructive)), hsl(var(--destructive) / 0.8))',
                boxShadow: '0 4px 16px hsl(var(--destructive) / 0.3)',
              }}
            >
              End Call
            </button>

            <button className="w-12 h-12 rounded-full flex items-center justify-center transition-all hover:scale-110 bg-muted border-[1.5px] border-border">
              <span className="text-lg">📝</span>
            </button>
          </div>
        </div>
      )}

      {!isCompleted && !callStarted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full py-4 rounded-xl font-bold text-base text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
            boxShadow: '0 4px 20px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
          Mark complete
        </button>
      )}
    </div>
  );
}
