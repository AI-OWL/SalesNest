'use client';

import { CheckCircle2 } from 'lucide-react';

interface BlockCardHeaderProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  isCompleted: boolean;
}

export function BlockCardHeader({
  icon,
  title,
  subtitle,
  isCompleted,
}: BlockCardHeaderProps) {
  return (
    <div className="relative">
      {/* Accent stripe at top */}
      <div
        className="absolute -top-8 -left-8 -right-8 h-1 rounded-t-2xl opacity-60"
        style={{
          background: 'linear-gradient(90deg, hsl(var(--primary)), hsl(var(--primary) / 0.5), hsl(var(--primary)))',
        }}
      />

      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0 flex-1">
          {/* Icon */}
          <div className="relative shrink-0">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 hover:scale-105 bg-primary/10 border-2 border-primary/20 shadow-sm">
              {icon}
            </div>

            {/* Completion indicator */}
            {isCompleted && (
              <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full flex items-center justify-center shadow-lg animate-in fade-in zoom-in duration-300 bg-success border-[2.5px] border-card">
                <CheckCircle2 className="w-3.5 h-3.5 text-success-foreground" strokeWidth={3} />
              </div>
            )}
          </div>

          <div className="min-w-0 pt-1">
            <h2
              className="text-2xl font-extrabold tracking-tight leading-tight mb-1 text-foreground"
              style={{ letterSpacing: '-0.025em' }}
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-sm font-semibold tabular-nums flex items-center gap-2 text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {isCompleted && (
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-extrabold uppercase tracking-wide shadow-sm bg-success/10 text-success border-[1.5px] border-success/20">
            <CheckCircle2 className="w-3 h-3" strokeWidth={3} />
            Done
          </span>
        )}
      </div>
    </div>
  );
}
