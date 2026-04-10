/** Uppercase section label — aligned with Hatch admin page headers (e.g. Team Progress). */
export function ChapterLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </p>
  );
}
