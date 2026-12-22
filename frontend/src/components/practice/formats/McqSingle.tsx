'use client';

type Props = {
  options: string[];
  value: number | null;
  onChange: (index: number) => void;
  disabled?: boolean;
};

export function McqSingle({ options, value, onChange, disabled }: Props) {
  return (
    <div className="flex flex-col gap-2" role="radiogroup" aria-label="Answer choices">
      {options.map((opt, i) => {
        const selected = value === i;
        return (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(i)}
            className={`rounded-[14px] border px-4 py-3 text-left text-sn-sm transition-colors ${
              selected
                ? 'border-[color:var(--blue)] bg-[color-mix(in_oklab,var(--blue)_12%,var(--s1))] text-[color:var(--t1)]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)] text-[color:var(--t1)] hover:bg-[color:var(--s3)]/50'
            }`}
          >
            <span className="mr-2 tabular-nums text-[color:var(--t3)]">{i + 1}.</span>
            {opt}
          </button>
        );
      })}
    </div>
  );
}
