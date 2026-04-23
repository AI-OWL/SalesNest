/** Shared routing helpers for program admin + learner links in the primary sidebar (URLs stay under /hatch/*). */

export type HatchProgramAdminNavItem = {
  key: string;
  label: string;
  href: string;
  match: 'exact' | 'prefix' | 'admin-course';
};

/** Order: strategy → context → DNA → content → measurement → people → onboarding → config */
export const HATCH_PROGRAM_ADMIN_NAV: readonly HatchProgramAdminNavItem[] = [
  { key: 'overview', label: 'Program overview', href: '/hatch/dashboard', match: 'exact' },
  { key: 'companyResearch', label: 'Company research', href: '/hatch/company-research', match: 'prefix' },
  { key: 'companyDna', label: 'Company DNA', href: '/hatch/admin/company-dna', match: 'prefix' },
  { key: 'course', label: 'Course', href: '/hatch/admin/course', match: 'admin-course' },
  { key: 'teamProgress', label: 'Team progress', href: '/hatch/team-progress', match: 'prefix' },
  { key: 'programTeam', label: 'Program team', href: '/hatch/admin/team', match: 'prefix' },
  { key: 'setup', label: 'Setup wizard', href: '/hatch/setup', match: 'prefix' },
  { key: 'settings', label: 'Program settings', href: '/hatch/admin/settings', match: 'prefix' },
] as const;

export function isHatchProgramAdminNavActive(
  pathname: string,
  item: Pick<HatchProgramAdminNavItem, 'href' | 'match'>,
): boolean {
  if (item.match === 'admin-course') {
    return pathname.startsWith('/hatch/admin/course') || pathname.includes('/hatch/admin/preview/');
  }
  if (item.href === '/hatch/team-progress') return pathname.startsWith('/hatch/team-progress');
  if (item.href === '/hatch/company-research') return pathname.startsWith('/hatch/company-research');
  if (item.href === '/hatch/admin/company-dna') return pathname.startsWith('/hatch/admin/company-dna');
  if (item.href === '/hatch/dashboard') return pathname === '/hatch/dashboard';
  if (item.match === 'exact') return pathname === item.href;
  return pathname.startsWith(item.href);
}

export type HatchLearnNavItem = {
  key: string;
  label: string;
  href: string;
  /** If true, active only when pathname === href */
  end: boolean;
};

export const HATCH_LEARN_NAV_BASE: readonly HatchLearnNavItem[] = [
  { key: 'learnOverview', label: 'Learning home', href: '/hatch/learn', end: true },
  { key: 'myTraining', label: 'My assignments', href: '/hatch/learn/training', end: false },
  { key: 'history', label: 'History & scores', href: '/hatch/learn/history', end: false },
] as const;

export const HATCH_LEARN_NAV_REP_LEADERBOARD: HatchLearnNavItem = {
  key: 'learnLb',
  label: 'Cohort leaderboard',
  href: '/hatch/learn/leaderboard',
  end: false,
};

export function isHatchLearnNavActive(pathname: string, item: HatchLearnNavItem): boolean {
  return item.end ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}
