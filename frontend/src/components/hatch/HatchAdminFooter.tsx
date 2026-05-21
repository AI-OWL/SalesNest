'use client';

import { cn } from '@/lib/utils';

type HatchAdminFooterProps = {
  className?: string;
};

/**
 * Admin-side disclaimer bar — always visible at the bottom of the admin panel.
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
      aria-label="Hatch-generated content disclaimer"
    >
      <p className="m-0 truncate text-[10px] leading-relaxed text-[color:color-mix(in_oklab,var(--t3)_75%,transparent)]">
        <span className="font-medium text-[color:var(--t3)]">Hatch-generated content —</span>{' '}
        Training modules and materials are created with Hatch assistance and may contain errors or
        inaccuracies. Review and validate all content before deployment. Not professional advice.
      </p>
    </footer>
  );
}
