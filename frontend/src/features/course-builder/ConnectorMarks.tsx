export function ConnectorMark({ provider }: { provider: string }) {
  const label = provider.replace('_', ' ')
  return (
    <span
      aria-hidden
      className="inline-flex size-7 items-center justify-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s1)] text-[10px] font-bold uppercase tracking-wide text-[color:var(--t2)]"
      title={label}
    >
      {provider === 'google_drive'
        ? 'Dr'
        : provider === 'notion'
          ? 'N'
          : provider === 'confluence'
            ? 'Cf'
            : provider === 'sharepoint'
              ? 'Sp'
              : provider === 'salesforce'
                ? 'Sf'
                : 'Go'}
    </span>
  )
}
