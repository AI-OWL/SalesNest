'use client';

import { useState } from 'react';
import { PenLine, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReflectionBlock as ReflectionBlockType } from '../../types';

export interface ReflectionBlockCardProps {
  block: ReflectionBlockType;
  isCompleted: boolean;
  onMarkComplete: () => void;
  darkMode?: boolean;
}

export function ReflectionBlockCard({ block, isCompleted, onMarkComplete, darkMode = false }: ReflectionBlockCardProps) {
  const [value, setValue] = useState('');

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
        <p className={cn('text-sm', darkMode ? 'text-slate-900' : 'text-foreground')}>{block.content.prompt}</p>

        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={block.content.placeholder ?? 'What would you say differently?'}
          rows={4}
          className={cn(
            'w-full rounded-xl border px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 resize-y min-h-[100px]',
            darkMode ? 'border-slate-200 bg-white placeholder:text-slate-400 text-slate-900' : 'border-input bg-background placeholder:text-muted-foreground'
          )}
        />

        {/* AI feedback placeholders (short) */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={cn('rounded-xl border p-3', darkMode ? 'border-slate-200 bg-slate-50' : 'border-border bg-muted/20')}>
            <p className={cn('text-xs font-semibold uppercase tracking-wider mb-1', darkMode ? 'text-slate-500' : 'text-muted-foreground')}>
              Strength
            </p>
            <p className={cn('text-sm', darkMode ? 'text-slate-900' : 'text-foreground')}>—</p>
          </div>
          <div className={cn('rounded-xl border p-3', darkMode ? 'border-slate-200 bg-slate-50' : 'border-border bg-muted/20')}>
            <p className={cn('text-xs font-semibold uppercase tracking-wider mb-1', darkMode ? 'text-slate-500' : 'text-muted-foreground')}>
              Improvement
            </p>
            <p className={cn('text-sm', darkMode ? 'text-slate-900' : 'text-foreground')}>—</p>
          </div>
          <div className={cn('rounded-xl border p-3', darkMode ? 'border-slate-200 bg-slate-50' : 'border-border bg-muted/20')}>
            <p className={cn('text-xs font-semibold uppercase tracking-wider mb-1', darkMode ? 'text-slate-500' : 'text-muted-foreground')}>
              Next action
            </p>
            <p className={cn('text-sm', darkMode ? 'text-slate-900' : 'text-foreground')}>—</p>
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
