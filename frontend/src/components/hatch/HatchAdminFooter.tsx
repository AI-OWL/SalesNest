'use client';

import { AI_CONTENT_DISCLAIMER } from '@/lib/branding/productCopy';
import { cn } from '@/lib/utils';

type HatchAdminFooterProps = {
  className?: string;
};

/**
 * Workspace disclaimer bar , always visible at the bottom of the main panel
 * (flex sibling of the scrollable content, not position:fixed).
 * Intentionally minimal so it does not compete with page content.
 */
export function HatchAdminFooter({ className }: HatchAdminFooterProps) {
  return (
    <footer
      className={cn(
        'w-full shrink-0 border-t border-[color:var(--line)] bg-[var(--bg)] px-6 py-2',
        className,
      )}
      role="contentinfo"
      aria-label="AI-generated content disclaimer"
      data-hatch-admin-footer=""
    >
      <p className="m-0 text-[10px] leading-relaxed text-[color:color-mix(in_oklab,var(--t3)_75%,transparent)] sm:truncate">
        <span className="font-medium text-[color:var(--t3)]">{AI_CONTENT_DISCLAIMER.label} , </span>{' '}
        {AI_CONTENT_DISCLAIMER.body}
      </p>
    </footer>
  );
}
