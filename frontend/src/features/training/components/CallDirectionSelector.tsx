'use client';

export type CallDirection = 'inbound' | 'outbound';

type Props = {
  value: CallDirection;
  onChange: (v: CallDirection) => void;
  /** For nested forms / multiple instances */
  idPrefix?: string;
  className?: string;
};

export function CallDirectionSelector({
  value,
  onChange,
  idPrefix = 'call-direction',
  className = '',
}: Props) {
  return (
    <fieldset className={`space-y-2 ${className}`}>
      <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Practice call type
      </legend>
      <p className="text-xs leading-snug text-muted-foreground">
        Outbound: you dialed them (cold or warm). Inbound: they called you after your marketing or a referral.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
        <label
          htmlFor={`${idPrefix}-outbound`}
          className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === 'outbound'
              ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
              : 'border-border bg-card hover:bg-muted/30'
          }`}
        >
          <input
            id={`${idPrefix}-outbound`}
            type="radio"
            name={`${idPrefix}-mode`}
            className="mt-1"
            checked={value === 'outbound'}
            onChange={() => onChange('outbound')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Outbound</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              Prospect answers your call — guarded, time-pressed, may ask who is calling.
            </span>
          </span>
        </label>
        <label
          htmlFor={`${idPrefix}-inbound`}
          className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === 'inbound'
              ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
              : 'border-border bg-card hover:bg-muted/30'
          }`}
        >
          <input
            id={`${idPrefix}-inbound`}
            type="radio"
            name={`${idPrefix}-mode`}
            className="mt-1"
            checked={value === 'inbound'}
            onChange={() => onChange('inbound')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Inbound</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              Prospect reached out to you — they have intent; still play your full persona.
            </span>
          </span>
        </label>
      </div>
    </fieldset>
  );
}
