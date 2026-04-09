/**
 * Short legal / training disclaimer shown app-wide (see root layout).
 * Styled as a subtle strip so it reads as notice text, not body copy.
 */
export function AppLegalDisclaimer() {
  return (
    <footer
      className="shrink-0 border-t border-border bg-card/85 px-4 py-3 shadow-[inset_0_1px_0_0_hsl(var(--border)/0.35)] backdrop-blur-[2px] sm:px-6"
      role="contentinfo"
      aria-label="Legal notice"
    >
      <p className="mx-auto max-w-4xl text-center text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
        <span className="font-medium text-muted-foreground">Training notice.</span>{' '}
        SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be
        incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
        professional advice. The product is for practice and skill development only. You are responsible
        for how you use SalesNest and for following applicable laws, regulations, and your
        organization&apos;s policies.
      </p>
    </footer>
  )
}
