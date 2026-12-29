export function VerifyBadge({ show }: { show: boolean }) {
  if (!show) return null
  return (
    <span className="inline-flex items-center rounded-md bg-[color:var(--at)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--a)]">
      Verify with OEM
    </span>
  )
}

export function SpecValue({ value, fallback = 'Unconfirmed' }: { value?: string | number | null; fallback?: string }) {
  const missing = value == null || value === ''
  return (
    <span className="inline-flex items-center gap-1.5">
      <span>{missing ? fallback : typeof value === 'number' ? `$${value.toLocaleString('en-US')}` : value}</span>
      <VerifyBadge show={missing} />
    </span>
  )
}
