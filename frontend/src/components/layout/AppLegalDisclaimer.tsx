import { cn } from '@/lib/utils';

/**
 * Short legal / training disclaimer shown app-wide (see root layout).
 * Light: muted surface + readable body copy. Dark: #161c2c chrome aligned with training canvas.
 */
export function AppLegalDisclaimer() {
  return (
    <footer
      className={cn(
        'shrink-0 border-t px-4 py-3.5 sm:px-6',
        'border-border bg-muted/70 text-muted-foreground',
        'dark:border-white/10 dark:bg-[#161c2c] dark:text-zinc-400',
      )}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <p className="mx-auto max-w-4xl text-center text-[11px] leading-relaxed sm:text-xs">
        <span className="font-semibold text-foreground dark:text-zinc-300">Training notice.</span>{' '}
        SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be
        incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
        professional advice. The product is for practice and skill development only. You are responsible
        for how you use SalesNest and for following applicable laws, regulations, and your
        organization&apos;s policies.
      </p>
    </footer>
  )
}
