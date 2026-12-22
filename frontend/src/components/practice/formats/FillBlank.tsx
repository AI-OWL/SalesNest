'use client';

type Props = {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
};

export function FillBlank({ value, onChange, disabled }: Props) {
  return (
    <label className="flex flex-col gap-2 text-sn-sm text-[color:var(--t2)]">
      Your answer
      <input
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 text-[color:var(--t1)] outline-none focus:border-[color:var(--blue)]"
        autoComplete="off"
      />
    </label>
  );
}
