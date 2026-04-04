'use client';

import { cn } from '@/lib/utils';

type Props = {
  children: React.ReactNode;
  className?: string;
};

/** Groups call direction + difficulty controls inside the AI practice hero. */
export function TrainingSessionSetupPanel({ children, className }: Props) {
  return (
    <div
      className={cn(
        'w-full rounded-xl border border-border/70 bg-card/90 p-5 shadow-sm sm:p-7',
        'dark:border-border dark:bg-card/40',
        className
      )}
    >
      <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        Session setup
      </p>
      <div className="space-y-6">{children}</div>
    </div>
  );
}
