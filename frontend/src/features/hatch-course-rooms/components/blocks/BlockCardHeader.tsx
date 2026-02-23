'use client';

import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BlockCardHeaderProps {
  icon: React.ReactNode;
  iconBg: string;
  iconBorder: string;
  title: string;
  subtitle?: string;
  isCompleted: boolean;
  darkMode?: boolean;
  accentColor?: string;
}

export function BlockCardHeader({
  icon,
  iconBg,
  iconBorder,
  title,
  subtitle,
  isCompleted,
  darkMode = false,
  accentColor,
}: BlockCardHeaderProps) {
  return (
    <header className="flex items-start justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <div
          className={cn(
            'shrink-0 w-12 h-12 rounded-xl flex items-center justify-center border transition-shadow',
            darkMode ? 'shadow-lg' : 'shadow-sm'
          )}
          style={{
            background: iconBg,
            borderColor: iconBorder,
          }}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-foreground leading-tight">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-muted-foreground tabular-nums mt-0.5">{subtitle}</p>
          )}
        </div>
      </div>
      {isCompleted && (
        <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold bg-success/15 text-success border border-success/30">
          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={2.5} />
          Done
        </span>
      )}
    </header>
  );
}
