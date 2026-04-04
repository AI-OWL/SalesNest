'use client';

import { PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CallDirection = 'inbound' | 'outbound';

type Props = {
  value: CallDirection;
  onChange: (v: CallDirection) => void;
  /** For nested forms / multiple instances */
  idPrefix?: string;
  className?: string;
};

const OPTIONS: {
  id: CallDirection;
  title: string;
  description: string;
  Icon: typeof PhoneOutgoing;
}[] = [
  {
    id: 'outbound',
    title: 'Outbound',
    description: 'Prospect answers your call — guarded, time-pressed, may ask who is calling.',
    Icon: PhoneOutgoing,
  },
  {
    id: 'inbound',
    title: 'Inbound',
    description: 'Prospect reached out to you — they have intent; still play your full persona.',
    Icon: PhoneIncoming,
  },
];

function RadioDot({ selected, className }: { selected: boolean; className?: string }) {
  return (
    <div
      className={cn(
        'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
        selected ? cn('border-transparent', className) : 'border-muted-foreground/35 bg-background'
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

export function CallDirectionSelector({
  value,
  onChange,
  idPrefix = 'call-direction',
  className = '',
}: Props) {
  return (
    <fieldset className={cn('space-y-3', className)}>
      <legend className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">
        <span className="h-3 w-0.5 shrink-0 rounded-full bg-primary" aria-hidden />
        Practice call type
      </legend>
      <p className="w-full text-[13px] leading-relaxed text-muted-foreground">
        Outbound: you dialed them (cold or warm). Inbound: they called you after your marketing or a referral.
      </p>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,17rem),1fr))] sm:gap-4">
        {OPTIONS.map(({ id, title, description, Icon }) => {
          const selected = value === id;
          return (
            <label
              key={id}
              htmlFor={`${idPrefix}-${id}`}
              className={cn(
                'group flex cursor-pointer gap-4 rounded-2xl border p-4 transition-all duration-150 sm:p-5',
                'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background',
                selected
                  ? 'border-primary/45 bg-primary/[0.07] shadow-sm ring-1 ring-primary/15'
                  : 'border-border/90 bg-muted/20 hover:border-border hover:bg-muted/35 dark:bg-muted/10'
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
                  selected
                    ? 'border-primary/25 bg-primary/15 text-primary'
                    : 'border-border/80 bg-background/80 text-muted-foreground group-hover:text-foreground'
                )}
                aria-hidden
              >
                <Icon className="h-5 w-5" strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-foreground">{title}</span>
                  <RadioDot selected={selected} className="bg-primary" />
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
