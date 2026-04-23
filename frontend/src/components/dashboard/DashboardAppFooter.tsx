'use client';

/**
 * Full-width program footer — border-top only (no boxed card).
 * Used under Hatch admin canvas so legal copy is not a floating rounded panel.
 */
export function DashboardAppFooter() {
  return (
    <footer
      className="w-full shrink-0 border-t border-border/50 bg-background/95 px-4 py-3 text-muted-foreground sm:px-6"
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div className="mx-auto flex max-w-[1400px] flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">SalesNest</span>
            <span className="text-muted-foreground/90">© {new Date().getFullYear()} SalesNest, Inc.</span>
          </div>
          <nav className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Footer links">
            {['Privacy', 'Terms', 'Help', 'Status', 'Security'].map((label) => (
              <span key={label} className="text-muted-foreground/80">
                {label}
              </span>
            ))}
          </nav>
        </div>
        <p className="m-0 max-w-[1000px] text-[10px] leading-relaxed text-muted-foreground sm:text-[11px]">
          <span className="font-semibold text-foreground/90">Training notice.</span> SalesNest uses artificial
          intelligence and simulated conversations. Feedback and scores may be incomplete, approximate, or
          inaccurate. Nothing here is legal, financial, tax, medical, or other professional advice. The product
          is for practice and skill development only. You are responsible for how you use SalesNest and for
          following applicable laws, regulations, and your organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
