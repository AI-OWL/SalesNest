'use client';

import { useState } from 'react';
import { Phone, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import type { InteractiveCallBlock as InteractiveCallBlockType, CallPhase, EmotionPill } from '../../types';

const PHASES: CallPhase[] = ['discovery', 'pitch', 'objection', 'close'];
const emotionLabel: Record<EmotionPill, string> = {
  skeptical: 'Skeptical',
  curious: 'Curious',
  rushed: 'Rushed',
  neutral: 'Neutral',
};

export interface InteractiveCallBlockCardProps {
  block: InteractiveCallBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function InteractiveCallBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: InteractiveCallBlockCardProps) {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const phases = block.content.phases ?? PHASES;
  const emotion = block.content.emotion ?? 'neutral';

  return (
    <Card
      className={cn(
        'rounded-2xl border shadow-soft overflow-hidden transition-all duration-200',
        isCompleted && !darkMode && 'border-violet-200 bg-card',
        isCompleted && darkMode && 'border-violet-200',
        darkMode && 'bg-white border-slate-200 text-slate-900'
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className={cn('text-lg font-semibold', darkMode ? 'text-slate-900' : 'text-foreground')}>{block.title}</h3>
          {isCompleted && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-violet-600">
              <CheckCircle2 className="h-4 w-4" />
              Done
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        {block.content.scenario && (
          <p className={cn('text-sm', darkMode ? 'text-slate-600' : 'text-muted-foreground')}>{block.content.scenario}</p>
        )}

        {/* Emotion pill (from block metadata or mocked) */}
        <div className="flex flex-wrap gap-2">
          <span
            className={cn(
              'inline-flex items-center rounded-full px-3 py-1 text-xs font-medium',
              'bg-muted text-muted-foreground'
            )}
          >
            {emotionLabel[emotion]}
          </span>
        </div>

        {/* Call phase progress bar (UI only) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">Call phase</p>
          <div className="flex gap-1">
            {phases.map((phase, i) => (
              <button
                key={phase}
                type="button"
                onClick={() => setPhaseIndex(i)}
                className={cn(
                  'flex-1 rounded-lg py-2 text-xs font-medium capitalize transition-colors',
                  phaseIndex === i
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-muted/80'
                )}
              >
                {phase}
              </button>
            ))}
          </div>
          <Progress value={((phaseIndex + 1) / phases.length) * 100} className="h-1.5 rounded-full" />
        </div>

        {/* Transcript panel placeholder (rep vs lead styling) */}
        <div className="rounded-xl border border-border overflow-hidden">
          <div className="bg-muted/50 px-3 py-2 text-xs font-medium text-muted-foreground border-b border-border">
            Transcript
          </div>
          <div className="p-4 space-y-3 text-sm">
            <p className="text-primary font-medium">Rep: How does that sound so far?</p>
            <p className="text-muted-foreground italic">Lead: I’m not sure we have budget this quarter.</p>
            <p className="text-muted-foreground text-xs">— Use the voice component when integrated.</p>
          </div>
        </div>

        {/* Stub: reuse existing voice call component if available; otherwise placeholder */}
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center">
          <Phone className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground mb-2">
            TODO: Wire to existing voice call component when available.
          </p>
          <Button variant="outline" size="sm" className="rounded-lg" disabled>
            Start call
          </Button>
        </div>

        {!isCompleted && (
          <Button className="w-full rounded-xl" onClick={onMarkComplete}>
            Mark complete
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
