'use client';

import { Sparkles, ChevronRight, Zap } from 'lucide-react';
import type { IntroBlock as IntroBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';

interface IntroBlockCardProps {
  block: IntroBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function IntroBlockCard({ block, isCompleted, onMarkComplete }: IntroBlockCardProps) {
  const { body, whatYoullDo } = block.content;

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<Sparkles className="w-5 h-5 text-primary" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Body text */}
      <div className="rounded-2xl p-6 bg-primary/5 border border-primary/10">
        <p className="text-[15px] leading-[1.75] max-w-2xl text-muted-foreground">
          {body}
        </p>
      </div>

      {whatYoullDo && whatYoullDo.length > 0 && (
        <div className="rounded-2xl overflow-hidden max-w-2xl transition-all duration-300 hover:shadow-xl bg-card border-[1.5px] border-border shadow-lg">
          {/* Gradient accent bar */}
          <div
            className="h-1.5"
            style={{
              background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.6), hsl(var(--primary)))',
            }}
          />

          <div className="p-6">
            {/* Section header with icon */}
            <div className="flex items-center gap-2.5 mb-5">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary/10 border border-primary/20">
                <Zap className="w-4 h-4 text-primary" />
              </div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-primary">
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
                  <span className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-sm font-bold transition-all duration-200 group-hover:scale-110 bg-primary/10 text-primary border-[1.5px] border-primary/20 shadow-sm">
                    {i + 1}
                  </span>

                  <span className="text-sm leading-[1.7] pt-1.5 flex-1 text-foreground">
                    {item}
                  </span>

                  <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity duration-200 mt-2 text-muted-foreground" />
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
          className="w-full max-w-md py-4 px-8 rounded-xl font-bold text-base text-primary-foreground transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl active:scale-[0.98] flex items-center justify-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 group relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
            boxShadow: '0 4px 24px hsl(var(--primary) / 0.4), inset 0 1px 0 rgba(255,255,255,0.2)',
          }}
        >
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
