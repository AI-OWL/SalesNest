export { DealershipSwitcher } from './DealershipSwitcher';
export { OwnerBranchChrome } from './OwnerBranchChrome';
export { OwnerBranchGate } from './OwnerBranchGate';
export { OwnerNoBranchesEmpty } from './OwnerNoBranchesEmpty';
export {
  OWNER_BRANCH_SCOPED_QUERY_PREFIXES,
  OWNER_DEALERSHIPS_QUERY_KEY,
  PORTFOLIO_ALL_ID,
  resolveActiveBranchId,
  useOwnerActiveBranch,
  useOwnerDealerships,
} from './useOwnerBranch';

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
