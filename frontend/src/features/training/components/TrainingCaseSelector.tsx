'use client';

export type TrainingCallCase = 'worst_case' | 'typical' | 'best_case';

type Props = {
  value: TrainingCallCase;
  onChange: (v: TrainingCallCase) => void;
  idPrefix?: string;
  className?: string;
};

export function TrainingCaseSelector({
  value,
  onChange,
  idPrefix = 'training-case',
  className = '',
}: Props) {
  return (
    <fieldset className={`space-y-2 ${className}`}>
      <legend className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Call difficulty
      </legend>
      <p className="text-xs leading-snug text-muted-foreground">
        Worst case = red-team (faster frustration, less patience). Typical = balanced. Best case = more
        cooperative client while keeping real objections — good for practicing structure and discovery.
      </p>
      <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
        <label
          htmlFor={`${idPrefix}-worst`}
          className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === 'worst_case'
              ? 'border-destructive/40 bg-destructive/5 ring-1 ring-destructive/15'
              : 'border-border bg-card hover:bg-muted/30'
          }`}
        >
          <input
            id={`${idPrefix}-worst`}
            type="radio"
            name={`${idPrefix}-mode`}
            className="mt-1"
            checked={value === 'worst_case'}
            onChange={() => onChange('worst_case')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Worst case</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              Enterprise red-team: higher baseline tension, faster emotional escalation on weak answers.
            </span>
          </span>
        </label>
        <label
          htmlFor={`${idPrefix}-typical`}
          className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === 'typical'
              ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
              : 'border-border bg-card hover:bg-muted/30'
          }`}
        >
          <input
            id={`${idPrefix}-typical`}
            type="radio"
            name={`${idPrefix}-mode`}
            className="mt-1"
            checked={value === 'typical'}
            onChange={() => onChange('typical')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Typical</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              Standard realism — matches scenario difficulty and persona profile.
            </span>
          </span>
        </label>
        <label
          htmlFor={`${idPrefix}-best`}
          className={`flex flex-1 cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
            value === 'best_case'
              ? 'border-emerald-600/40 bg-emerald-500/5 ring-1 ring-emerald-600/15'
              : 'border-border bg-card hover:bg-muted/30'
          }`}
        >
          <input
            id={`${idPrefix}-best`}
            type="radio"
            name={`${idPrefix}-mode`}
            className="mt-1"
            checked={value === 'best_case'}
            onChange={() => onChange('best_case')}
          />
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Best case</span>
            <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
              More open counterpart; still raises real concerns — ideal for drilling talk tracks.
            </span>
          </span>
        </label>
      </div>
    </fieldset>
  );
}
