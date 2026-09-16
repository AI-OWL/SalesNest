import { cn } from '@/lib/utils';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';

/** Typography + canvas text default — matches `LearningAnalyticsClient` / workspace operator pages. */
export const ENTERPRISE_PAGE_TYPOGRAPHY =
  'antialiased [font-family:var(--font-inter),system-ui,sans-serif] text-[color:var(--t1)]';

/**
 * Centered column for enterprise pages.
 * Scroll lives on AppShell `mainInner` — do not add overflow-y-auto here or wheel
 * events get trapped in a nested flex child and the page appears unscrollable.
 */
export const ENTERPRISE_MAIN_SCROLL_CLASS = cn(
  'mx-auto flex w-full flex-col gap-9 px-5 pb-10 pt-7 sm:px-7 sm:pb-12 sm:pt-8 lg:gap-10',
  WORKSPACE_CONTENT_MAX,
);

/** Primary card / panel surface on enterprise pages. */
export const ENTERPRISE_SURFACE_PANEL = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(16,24,40,0.05)]',
  'dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
  'transition-[border-color,box-shadow] duration-200',
  'hover:border-[color:var(--line)]',
  'dark:hover:border-[color:rgba(255,255,255,0.12)] dark:hover:shadow-[0_4px_18px_rgba(0,0,0,0.28)]',
);

/** Same surface weight without hover lift (lists, static regions). */
export const ENTERPRISE_SURFACE_STATIC = cn(
  'rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]',
  'shadow-[0_1px_2px_rgba(16,24,40,0.05)]',
  'dark:bg-[color:var(--s3)] dark:shadow-[0_2px_12px_rgba(0,0,0,0.22)]',
);
