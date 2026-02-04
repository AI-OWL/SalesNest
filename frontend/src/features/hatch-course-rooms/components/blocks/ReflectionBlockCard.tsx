'use client';

import { useState } from 'react';
import { PenLine, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReflectionBlock as ReflectionBlockType } from '../../types';

interface ReflectionBlockCardProps {
  block: ReflectionBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
}

export function ReflectionBlockCard({ block, isCompleted, onMarkComplete }: ReflectionBlockCardProps) {
  const [value, setValue] = useState('');

  return (
    <Card
      className={cn(
        'rounded-2xl border shadow-soft overflow-hidden transition-all duration-200',
        isCompleted && 'border-success/30 bg-success/5'
      )}
    >
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-semibold text-foreground">{block.title}</h3>
          {isCompleted && (
            <span className="flex items-center gap-1.5 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" />
              Done
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-0">
        <p className="text-sm text-foreground">{block.content.prompt}</p>

        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={block.content.placeholder ?? 'What would you say differently?'}
          rows={4}
          className={cn(
            'w-full rounded-xl border border-input bg-background px-4 py-3 text-sm',
            'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2',
            'resize-y min-h-[100px]'
          )}
        />

        {/* AI feedback placeholders (short) */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Strength
            </p>
            <p className="text-sm text-foreground">—</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Improvement
            </p>
            <p className="text-sm text-foreground">—</p>
          </div>
          <div className="rounded-xl border border-border bg-muted/20 p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
              Next action
            </p>
            <p className="text-sm text-foreground">—</p>
          </div>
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
