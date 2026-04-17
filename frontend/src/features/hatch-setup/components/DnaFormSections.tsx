'use client';

import type { ReactNode } from 'react';
import { Lightbulb, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

const VARIANT_RING: Record<'attention' | 'optional' | 'ai', string> = {
  attention:
    'border-l-[3px] border-l-amber-500/85 bg-gradient-to-br from-amber-500/[0.07] via-transparent to-transparent dark:border-amber-400/70 dark:from-amber-500/12',
  optional:
    'border-l-[3px] border-l-sky-500/75 bg-gradient-to-br from-sky-500/[0.06] via-transparent to-transparent dark:border-sky-400/60 dark:from-sky-500/10',
  ai: 'border-l-[3px] border-l-violet-500/70 bg-gradient-to-br from-violet-500/[0.07] via-transparent to-transparent dark:border-violet-400/55 dark:from-violet-500/11',
};

/**
 * Groups fields with a clear visual “why this block matters” — reduces scan time vs one flat card.
 */
export function DnaFormSection({
  title,
  subtitle,
  variant = 'attention',
  icon = 'none',
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  variant?: keyof typeof VARIANT_RING;
  icon?: 'none' | 'sparkles' | 'lightbulb';
  children: ReactNode;
  className?: string;
}) {
  const Icon = icon === 'sparkles' ? Sparkles : icon === 'lightbulb' ? Lightbulb : null;
  return (
    <section
      className={cn(
        'rounded-xl border border-border/60 p-4 shadow-sm outline-none dark:border-white/[0.07]',
        VARIANT_RING[variant],
        className,
      )}
    >
      <div className="mb-3 flex items-start gap-2.5">
        {Icon ? (
          <span
            className={cn(
              'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
              variant === 'attention' && 'bg-amber-500/15 text-amber-700 dark:text-amber-200',
              variant === 'optional' && 'bg-sky-500/15 text-sky-800 dark:text-sky-200',
              variant === 'ai' && 'bg-violet-500/15 text-violet-800 dark:text-violet-200',
            )}
            aria-hidden
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h3 className="text-[13px] font-semibold leading-tight tracking-tight text-foreground">{title}</h3>
          {subtitle ? (
            <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>
      <div className="space-y-3.5">{children}</div>
    </section>
  );
}

/** Compact live tips — deterministic copy, reads as “assistant” without blocking the form. */
export function DnaLiveAiTips({
  title = 'Suggestions for this step',
  lines,
  className,
}: {
  title?: string;
  lines: string[];
  className?: string;
}) {
  if (!lines.length) return null;
  return (
    <div
      className={cn(
        'rounded-xl border border-violet-500/25 bg-violet-500/[0.06] px-3.5 py-3 dark:border-violet-400/20 dark:bg-violet-500/[0.09]',
        className,
      )}
      role="status"
    >
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-violet-900 dark:text-violet-100">
        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {title}
      </div>
      <ul className="mt-2 space-y-1.5 text-[13px] leading-snug text-foreground/90">
        {lines.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet-500/70" aria-hidden />
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
