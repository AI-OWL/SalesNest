/** 11px uppercase — mirrors home `.sn-dashboard .section-label` on every route */
export function ChapterLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mb-0 text-[11px] font-semibold uppercase tracking-[0.08em]"
      style={{ color: 'var(--sn-dash-text-tertiary, hsl(var(--muted-foreground)))' }}
    >
      {children}
    </p>
  );
}
