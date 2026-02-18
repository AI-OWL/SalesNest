'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { MessageCircle, Sparkles, TrendingUp, Target, Rocket } from 'lucide-react';
import type { ReflectionBlock as ReflectionBlockType } from '../../types';
import { BlockCardHeader } from './BlockCardHeader';
import { cn } from '@/lib/utils';

export interface ReflectionBlockCardProps {
  block: ReflectionBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ReflectionBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: ReflectionBlockCardProps) {
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const ready = value.trim().length > 10;

  const handleSubmit = () => {
    if (ready) setSubmitted(true);
  };

  const feedback = [
    { label: 'Strength', icon: TrendingUp, text: 'Shows good awareness of prospect needs' },
    { label: 'Improvement', icon: Target, text: 'Try addressing the timeline concern directly' },
    { label: 'Next Action', icon: Rocket, text: 'Practice reframing budget objections' },
  ];

  return (
    <div className="space-y-8">
      <BlockCardHeader
        icon={<MessageCircle className="w-5 h-5 text-primary" />}
        iconBg={darkMode ? 'hsl(var(--primary) / 0.15)' : 'hsl(var(--primary) / 0.08)'}
        iconBorder={darkMode ? 'hsl(var(--primary) / 0.3)' : 'hsl(var(--primary) / 0.2)'}
        title={block.title}
        isCompleted={isCompleted}
        darkMode={darkMode}
        accentColor="hsl(var(--primary))"
      />

      <div className="p-6 bg-transparent border-0 shadow-none">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 border border-primary/20">
            <MessageCircle className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary mb-1.5">Reflect</p>
            <p className="text-[15px] leading-relaxed text-foreground">{block.content.prompt}</p>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <div className="relative">
          <textarea
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={block.content.placeholder ?? 'What would you say differently?'}
            rows={5}
            disabled={submitted}
            className={cn(
              'w-full rounded-2xl px-5 py-4 text-[15px] leading-relaxed resize-y border-2 border-border bg-transparent text-foreground transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-70',
              value.length > 0 && ready ? 'border-success/50' : 'border-border'
            )}
            style={{ minHeight: 160 }}
          />
          {!submitted && value.length > 0 && (
            <div className="absolute bottom-4 right-4">
              <span
                className={cn(
                  'text-xs font-semibold px-2.5 py-1 rounded-full',
                  ready ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'
                )}
              >
                {ready ? '✓ Ready' : `${Math.max(0, 11 - value.length)} more`}
              </span>
            </div>
          )}
        </div>

        {!submitted && (
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!ready}
            className="w-full py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Submit reflection
          </button>
        )}
      </div>

      {submitted && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-primary/15 border border-primary/25">
              <Sparkles className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h3 className="font-bold text-foreground">Feedback</h3>
              <p className="text-xs text-muted-foreground">Based on your reflection</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {feedback.map((item, i) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.08 }}
                className="p-4 bg-transparent border-0 shadow-none"
              >
                <div className="flex items-center gap-2 mb-2">
                  <item.icon className="w-4 h-4 text-primary" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">{item.label}</p>
                </div>
                <p className="text-sm leading-relaxed text-foreground">{item.text}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      )}

      {submitted && (
        <button
          type="button"
          onClick={onMarkComplete}
          className="w-full py-3.5 px-6 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Complete reflection
        </button>
      )}
    </div>
  );
}
