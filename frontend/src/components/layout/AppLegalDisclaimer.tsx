import { cn } from '@/lib/utils';

/** Shared with routes that replace the root disclaimer (e.g. integrations). */
export const APP_LEGAL_FOOTER_SURFACE_CLASS = cn(
  'shrink-0 w-full rounded-none border-t border-[color:var(--line)]',
  'bg-muted/70 text-muted-foreground',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s1)] dark:text-[color:var(--t3)]',
)

export type AppLegalDisclaimerProps = {
  className?: string;
  /**
   * Wraps the copy. Default: centered `max-w-4xl`. Use onboarding shell classes when the page has a
   * fixed right rail so text lines up with the main column.
   */
  contentWrapperClassName?: string;
};

/**
 * Short legal / training disclaimer shown app-wide (see root layout).
 * Light: muted surface + readable body copy. Dark: #161c2c chrome aligned with training canvas.
 */
export function AppLegalDisclaimer({
  className,
  contentWrapperClassName,
}: AppLegalDisclaimerProps = {}) {
  return (
    <footer
      className={cn(APP_LEGAL_FOOTER_SURFACE_CLASS, 'relative z-10 px-4 py-3.5 sm:px-6', className)}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div
        className={cn(
          'mx-auto max-w-4xl text-center',
          contentWrapperClassName
        )}
      >
        <p className="text-[11px] leading-relaxed text-[color:var(--t3)] sm:text-xs">
          <span className="font-semibold text-[color:var(--t2)]">Training notice.</span>{' '}
          SalesNest uses artificial intelligence and simulated conversations. Feedback and scores may be
          incomplete, approximate, or inaccurate. Nothing here is legal, financial, tax, medical, or other
          professional advice. The product is for practice and skill development only. You are responsible
          for how you use SalesNest and for following applicable laws, regulations, and your
          organization&apos;s policies.
        </p>
      </div>
    </footer>
  );
}
