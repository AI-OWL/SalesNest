'use client';

import type { ReactNode } from 'react';
import { PhoneIncoming, PhoneOutgoing } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CallDirection = 'inbound' | 'outbound';

type Props = {
  value: CallDirection;
  onChange: (v: CallDirection) => void;
  /** For nested forms / multiple instances */
  idPrefix?: string;
  className?: string;
  /**
   * `stacked` keeps outbound/inbound in one column (use beside TrainingCaseSelector in a 2-col layout).
   * `responsive` uses two columns from `md` up.
   */
  cardLayout?: 'responsive' | 'stacked';
};

function SectionRule({ children }: { children: ReactNode }) {
  return (
    <p className="text-[13px] font-semibold text-[color:var(--t1)]">{children}</p>
  );
}

function DirectionCard({
  selected,
  id,
  name,
  title,
  description,
  icon: Icon,
  onSelect,
}: {
  selected: boolean;
  id: string;
  name: string;
  title: string;
  description: string;
  icon: typeof PhoneOutgoing;
  onSelect: () => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex h-full min-h-0 cursor-pointer flex-col rounded-xl p-4 pr-12 transition-all duration-150',
        selected
          ? 'bg-[color:color-mix(in_oklab,var(--blue)_10%,var(--s3))] ring-1 ring-inset ring-[color:var(--blue)]/35'
          : 'bg-[color:var(--s3)]/45 ring-1 ring-inset ring-white/[0.06] hover:bg-[color:var(--s3)]/70',
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      {/* Top-right radio affordance */}
      <span
        className={cn(
          'pointer-events-none absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full ring-1 ring-inset transition-colors',
          selected
            ? 'bg-[color:var(--blue)] ring-[color:var(--blue)]'
            : 'bg-[color:var(--s2)] ring-white/[0.12]',
        )}
        aria-hidden
      >
        {selected ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
      </span>

      <div className="flex min-h-0 flex-1 items-start gap-3.5">
        <div
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
            selected
              ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] text-[color:var(--blue)]'
              : 'bg-[color:var(--s2)] text-[color:var(--t3)]',
          )}
        >
          <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
        </div>
        <div className="min-w-0 pt-0.5">
          <span className="block text-[13px] font-semibold text-[color:var(--t1)]">{title}</span>
          <span className="mt-1 block text-[12px] leading-relaxed text-[color:var(--t3)]">{description}</span>
        </div>
      </div>
    </label>
  );
}

export function CallDirectionSelector({
  value,
  onChange,
  idPrefix = 'call-direction',
  className = '',
  cardLayout = 'responsive',
}: Props) {
  const name = `${idPrefix}-mode`;

  return (
    <fieldset className={cn('space-y-2', className)}>
      <SectionRule>Practice call type</SectionRule>
      <p className="text-[12px] leading-relaxed text-[color:var(--t3)]">
        Outbound: you call the scenario persona (they answer the phone). Inbound: the persona calls you (they open
        with their reason).
      </p>
      <div
        className={cn(
          'mt-3 grid gap-3 md:gap-4',
          cardLayout === 'stacked' ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2',
        )}
      >
        <DirectionCard
          id={`${idPrefix}-outbound`}
          name={name}
          selected={value === 'outbound'}
          title="Outbound"
          description="You dial the persona in this scenario — they pick up (brief hello, who is this)."
          icon={PhoneOutgoing}
          onSelect={() => onChange('outbound')}
        />
        <DirectionCard
          id={`${idPrefix}-inbound`}
          name={name}
          selected={value === 'inbound'}
          title="Inbound"
          description="The persona in this scenario calls you — they open with why they reached out."
          icon={PhoneIncoming}
          onSelect={() => onChange('inbound')}
        />
      </div>
    </fieldset>
  );
}
