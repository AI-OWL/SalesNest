/**
 * Short legal / training disclaimer shown app-wide (see root layout).
 * Dedicated surface color (#161c2c) — readable on dark chrome without pure black.
 */
export function AppLegalDisclaimer() {
  return (
    <footer
      className="shrink-0 border-t border-white/10 px-4 py-3.5 sm:px-6"
      style={{ backgroundColor: '#161c2c' }}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <p className="mx-auto max-w-4xl text-center text-[11px] leading-relaxed sm:text-xs text-zinc-400">
        <span className="font-semibold text-zinc-300">Training notice.</span>{' '}
        SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be
        incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
        professional advice. The product is for practice and skill development only. You are responsible
        for how you use SalesNest and for following applicable laws, regulations, and your
        organization&apos;s policies.
      </p>
    </footer>
  )
}
