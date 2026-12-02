'use client';

type Props = {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  rows?: number;
};

export function ShortText({ value, onChange, disabled, rows = 4 }: Props) {
  return (
    <label className="flex flex-col gap-2 text-sn-sm text-[color:var(--t2)]">
      Explain in your own words
      <textarea
        value={value}
        disabled={disabled}
        rows={rows}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
      />
    </label>
  );
}
