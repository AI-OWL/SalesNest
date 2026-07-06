import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';

/** Routes where the rep “continue learning” strip can appear (role-agnostic). */
export function repHomeLearningResumeStripRoute(pathname: string): boolean {
  return (
    !pathname.startsWith('/auth') &&
    !pathname.startsWith('/onboarding') &&
    !pathname.startsWith('/invite') &&
    !pathname.startsWith('/home/call-insights') &&
    pathname !== '/hatch/learn' &&
    !hatchLearnIsImmersivePathname(pathname)
  );
}

/** Same route rules as {@link RepHomeLearningResumeStrip} (sales rep global continue bar). */
export function repHomeLearningResumeStripVisible(
  pathname: string,
  role: string | null | undefined,
): boolean {
  if (role !== 'salesrep') return false;
  return repHomeLearningResumeStripRoute(pathname);
}

/** Hide floating notification/settings so they do not overlap the resume strip (incl. analytics). */
export function hideGlobalChromeForResumeStripRoute(pathname: string): boolean {
  return repHomeLearningResumeStripRoute(pathname);
}
