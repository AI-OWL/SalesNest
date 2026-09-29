import { AI_CONTENT_DISCLAIMER } from '@/lib/branding/productCopy';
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
      className={cn(
        APP_LEGAL_FOOTER_SURFACE_CLASS,
        'sn-app-footer-rail relative z-10 flex flex-col px-[18px] pb-[14px] pt-[14px]',
        className
      )}
      role="contentinfo"
      aria-label="Legal notice"
    >
      <div
        className={cn(
          'mx-auto flex min-h-0 w-full max-w-4xl flex-col justify-center px-1 text-center',
          contentWrapperClassName
        )}
      >
        <p className="m-0 text-sn-xs leading-relaxed text-[color:color-mix(in_oklab,var(--t2)_42%,var(--t1)_58%)] sm:text-sn-xs">
          {AI_CONTENT_DISCLAIMER.body}{' '}
          <span className="whitespace-nowrap">{AI_CONTENT_DISCLAIMER.copyright}</span>
        </p>
      </div>
    </footer>
  );
}
