'use client';

import { Flame, Scale, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

export type TrainingCallCase = 'worst_case' | 'typical' | 'best_case';

type Props = {
  value: TrainingCallCase;
  onChange: (v: TrainingCallCase) => void;
  idPrefix?: string;
  className?: string;
};

const OPTIONS: {
  id: TrainingCallCase;
  title: string;
  description: string;
  Icon: typeof Flame;
  selectedClass: string;
  iconSelected: string;
  iconIdle: string;
  dotClass: string;
}[] = [
  {
    id: 'worst_case',
    title: 'Worst case',
    description:
      'Enterprise red-team: higher baseline tension, faster emotional escalation on weak answers.',
    Icon: Flame,
    selectedClass: 'border-destructive/45 bg-destructive/[0.06] shadow-sm ring-1 ring-destructive/15',
    iconSelected: 'border-destructive/30 bg-destructive/15 text-destructive',
    iconIdle: 'border-border/80 bg-background/80 text-muted-foreground group-hover:text-foreground',
    dotClass: 'bg-destructive',
  },
  {
    id: 'typical',
    title: 'Typical',
    description: 'Standard realism — matches scenario difficulty and persona profile.',
    Icon: Scale,
    selectedClass: 'border-primary/45 bg-primary/[0.07] shadow-sm ring-1 ring-primary/15',
    iconSelected: 'border-primary/25 bg-primary/15 text-primary',
    iconIdle: 'border-border/80 bg-background/80 text-muted-foreground group-hover:text-foreground',
    dotClass: 'bg-primary',
  },
  {
    id: 'best_case',
    title: 'Best case',
    description:
      'More open counterpart; still raises real concerns — ideal for drilling talk tracks.',
    Icon: Sparkles,
    selectedClass: 'border-emerald-600/40 bg-emerald-500/[0.07] shadow-sm ring-1 ring-emerald-600/15',
    iconSelected: 'border-emerald-600/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
    iconIdle: 'border-border/80 bg-background/80 text-muted-foreground group-hover:text-foreground',
    dotClass: 'bg-emerald-600 dark:bg-emerald-500',
  },
];

function RadioDot({ selected, dotClass }: { selected: boolean; dotClass: string }) {
  return (
    <div
      className={cn(
        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
        selected ? cn('border-transparent', dotClass) : 'border-muted-foreground/35 bg-background'
      )}
      aria-hidden
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full bg-primary-foreground transition-opacity',
          selected ? 'opacity-100' : 'opacity-0'
        )}
      />
    </div>
  );
}

export function TrainingCaseSelector({
  value,
  onChange,
  idPrefix = 'training-case',
  className = '',
}: Props) {
  return (
    <fieldset className={cn('space-y-3', className)}>
      <legend className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">
        <span className="h-3 w-0.5 shrink-0 rounded-full bg-primary" aria-hidden />
        Call difficulty
      </legend>
      <p className="w-full text-[13px] leading-relaxed text-muted-foreground">
        Worst case = red-team (faster frustration, less patience). Typical = balanced. Best case = more
        cooperative client while keeping real objections — good for practicing structure and discovery.
      </p>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))] sm:gap-4">
        {OPTIONS.map(({ id, title, description, Icon, selectedClass, iconSelected, iconIdle, dotClass }) => {
          const selected = value === id;
          return (
            <label
              key={id}
              htmlFor={`${idPrefix}-${id}`}
              className={cn(
                'group flex cursor-pointer gap-4 rounded-2xl border p-4 transition-all duration-150 sm:p-5',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
                selected ? selectedClass : 'border-border/90 bg-muted/20 hover:border-border hover:bg-muted/35 dark:bg-muted/10'
              )}
            >
              <input
                id={`${idPrefix}-${id}`}
                type="radio"
                name={`${idPrefix}-mode`}
                className="sr-only"
                checked={selected}
                onChange={() => onChange(id)}
              />
              <div
                className={cn(
                  'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors sm:h-11 sm:w-11',
                  selected ? iconSelected : iconIdle
                )}
                aria-hidden
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-foreground">{title}</span>
                  <RadioDot selected={selected} dotClass={dotClass} />
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
