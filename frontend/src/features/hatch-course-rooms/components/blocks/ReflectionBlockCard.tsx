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
}

export function ReflectionBlockCard({ block, isCompleted, onMarkComplete }: ReflectionBlockCardProps) {
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const ready = value.trim().length > 10;

  const handleSubmit = () => {
    if (ready) setSubmitted(true);
  };

  const feedback = [
    { label: 'Strength', icon: TrendingUp, emoji: '💪', token: 'success', text: 'Shows good awareness of prospect needs' },
    { label: 'Improvement', icon: Target, emoji: '🎯', token: 'accent', text: 'Try addressing the timeline concern directly' },
    { label: 'Next Action', icon: Rocket, emoji: '🚀', token: 'primary', text: 'Practice reframing budget objections' },
  ];

  return (
    <div className="space-y-7">
      <BlockCardHeader
        icon={<MessageCircle className="w-5 h-5 text-primary" />}
        title={block.title}
        isCompleted={isCompleted}
      />

      {/* Prompt */}
      <div className="rounded-2xl p-6 bg-primary/5 border-[1.5px] border-primary/20">
        <div className="flex items-start gap-3 mb-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-primary/10">
            <MessageCircle className="w-4 h-4 text-primary" />
          </div>
          <h3 className="text-xs font-extrabold uppercase tracking-[0.15em] text-primary">
            Reflect on your approach
          </h3>
        </div>
        <p className="text-[15px] leading-[1.7] pl-11 text-foreground">
          {block.content.prompt}
        </p>
      </div>

      {/* Text area */}
      <div className="relative">
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={block.content.placeholder ?? 'What would you say differently?'}
          rows={6}
          disabled={submitted}
          className={`w-full rounded-2xl px-6 py-5 text-[15px] leading-[1.7] resize-y focus:outline-none transition-all shadow-sm bg-card text-foreground border-2 ${
            value.length > 0
              ? ready ? 'border-success' : 'border-primary/50'
              : 'border-border'
          } ${submitted ? 'opacity-70' : ''}`}
          style={{
            minHeight: 160,
            boxShadow: value.length > 0
              ? ready
                ? '0 0 0 3px hsl(var(--success) / 0.1)'
                : '0 0 0 3px hsl(var(--primary) / 0.1)'
              : 'none',
          }}
        />

        {/* Character counter */}
        {!submitted && (
          <div className="absolute bottom-4 right-5 flex items-center gap-2">
            {value.length > 0 && (
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  ready ? 'text-success bg-success/10' : 'text-muted-foreground bg-muted'
                }`}
              >
                {ready ? '✓ Ready' : `${Math.max(0, 11 - value.length)} more`}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Submit button */}
      {!submitted && !isCompleted && (
        <button
          onClick={handleSubmit}
          disabled={!ready}
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:scale-100 flex items-center justify-center gap-3 group relative overflow-hidden shadow-xl"
          style={{
            background: ready
              ? 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))'
              : 'hsl(var(--muted))',
            boxShadow: ready
              ? '0 4px 24px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)'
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

      {/* AI Feedback */}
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
                background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
                boxShadow: '0 4px 12px hsl(var(--primary) / 0.3)',
              }}
            >
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <h3 className="font-bold text-foreground">AI Coach Feedback</h3>
              <p className="text-xs text-muted-foreground">Based on your reflection</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {feedback.map((item, i) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.15, duration: 0.4 }}
                className="rounded-2xl p-5 shadow-lg bg-card"
                style={{
                  border: `1.5px solid hsl(var(--${item.token}) / 0.25)`,
                }}
              >
                <div className="flex items-center gap-2 mb-3">
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{
                      background: `hsl(var(--${item.token}) / 0.1)`,
                    }}
                  >
                    <item.icon className="w-4 h-4" style={{ color: `hsl(var(--${item.token}))` }} />
                  </div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.12em]" style={{ color: `hsl(var(--${item.token}))` }}>
                    {item.label}
                  </p>
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">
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
          className="w-full py-5 px-8 rounded-xl font-bold text-lg text-primary-foreground transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl flex items-center justify-center gap-3 group relative overflow-hidden"
          style={{
            background: 'linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary-hover)))',
            boxShadow: '0 4px 24px hsl(var(--primary) / 0.35), inset 0 1px 0 rgba(255,255,255,0.2)',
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
