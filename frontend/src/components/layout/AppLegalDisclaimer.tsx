/**
 * Short legal / training disclaimer shown app-wide (see root layout).
 */
export function AppLegalDisclaimer() {
  return (
    <footer
      className="shrink-0 border-t border-border/40 bg-background px-4 py-2.5"
      role="contentinfo"
    >
      <p className="mx-auto max-w-4xl text-center text-[10px] leading-relaxed text-muted-foreground/90">
        SalesNest uses AI and simulated practice; information and feedback may be incomplete or inaccurate
        and are not legal, financial, tax, or professional advice. This application is for training purposes
        only. You are responsible for your use of SalesNest and for compliance with applicable laws,
        regulations, and your employer&apos;s policies.
      </p>
    </footer>
  )
}
