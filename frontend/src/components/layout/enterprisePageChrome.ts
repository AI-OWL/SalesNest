import { cn } from '@/lib/utils';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';

/**
 * Typography + canvas text default for enterprise/dashboard pages.
 * Page titles (h1 / .sn-page-title) use Inter roman semibold — same face as
 * empty titles like “No teammates yet” and dashboard greetings.
 */
export const ENTERPRISE_PAGE_TYPOGRAPHY =
  'antialiased font-sans text-[color:var(--t1)] [&_h1]:font-sans [&_h1]:not-italic [&_h1]:font-semibold [&_.sn-page-title]:font-sans [&_.sn-page-title]:not-italic [&_.sn-page-title]:font-semibold';

/**
 * Full-width column for enterprise pages (matches Overview fit).
 * Scroll lives on AppShell `mainInner` — do not add overflow-y-auto here or wheel
 * events get trapped in a nested flex child and the page appears unscrollable.
 */
export const ENTERPRISE_MAIN_SCROLL_CLASS = cn(
  'mx-auto flex w-full min-w-0 flex-col gap-6 px-4 pb-10 pt-5 sm:gap-8 sm:px-7 sm:pb-12 sm:pt-7 lg:gap-9',
  WORKSPACE_CONTENT_MAX,
);

/** Primary card / panel surface on enterprise pages. */
export const ENTERPRISE_SURFACE_PANEL = cn(
  'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.04)]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s3)] dark:shadow-sm',
  'transition-[border-color,box-shadow] duration-200',
  'hover:shadow-[0_2px_6px_rgba(15,23,42,0.05),0_8px_22px_rgba(15,23,42,0.06)]',
  'dark:hover:border-[color:var(--bb)] dark:hover:shadow-md',
);

/** Same surface weight without hover lift (lists, static regions). */
export const ENTERPRISE_SURFACE_STATIC = cn(
  'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.04)]',
  'dark:border-[color:var(--line)] dark:bg-[color:var(--s3)] dark:shadow-sm',
);
