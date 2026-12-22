'use client';

type Props = {
  value: boolean | null;
  onChange: (v: boolean) => void;
  disabled?: boolean;
};

export function TrueFalse({ value, onChange, disabled }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3" role="group" aria-label="True or false">
      {[true, false].map((v) => {
        const selected = value === v;
        return (
          <button
            key={String(v)}
            type="button"
            disabled={disabled}
            onClick={() => onChange(v)}
            className={`rounded-[14px] border px-4 py-4 text-sn-base font-medium transition-colors ${
              selected
                ? 'border-[color:var(--blue)] bg-[color-mix(in_oklab,var(--blue)_12%,var(--s1))]'
                : 'border-[color:var(--line2)] bg-[color:var(--s1)] hover:bg-[color:var(--s3)]/50'
            } text-[color:var(--t1)]`}
          >
            {v ? 'True' : 'False'}
          </button>
        );
      })}
    </div>
  );
}
