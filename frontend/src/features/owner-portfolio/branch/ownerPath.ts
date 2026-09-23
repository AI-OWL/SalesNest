/** Path helpers for owner branch gating. */
export function isOwnerPortfolioHomePath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  const p = pathname.split('?')[0] ?? pathname;
  return p === '/owner' || p === '/owner/';
}

export function isOwnerLocationsPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith('/owner/locations');
}

export function isOwnerBranchSetupPath(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return pathname.startsWith('/owner/locations/setup');
}

/** Routes that stay available without a selected branch. */
export function ownerPathAllowsWithoutBranch(pathname: string | null | undefined): boolean {
  return isOwnerPortfolioHomePath(pathname) || isOwnerLocationsPath(pathname);
}

/** Branch switcher includes “All portfolio” on routes that support portfolio-wide scope. */
export function ownerPathShowsPortfolioAll(pathname: string | null | undefined): boolean {
  return ownerPathAllowsWithoutBranch(pathname);
}
