import { ownerSurfaceLabel } from '@/features/owner-portfolio/branch/ownerSurfaceLabel';

export type OwnerPageChrome = {
  eyebrow: string;
  title: string;
  /** Short label for inline copy, e.g. "Cost Analysis". */
  surfaceName: string;
};

/** Page chrome for owner routes — used when the full page body is not ready yet. */
export function ownerPageFromPath(pathname: string, section: string | null): OwnerPageChrome {
  const path = pathname.split('?')[0] ?? pathname;
  const surfaceName = ownerSurfaceLabel(path, section);

  if (path.startsWith('/owner/people')) {
    return { eyebrow: 'Executive Suite', title: 'People Readiness', surfaceName };
  }
  if (path.startsWith('/owner/coaching')) {
    return { eyebrow: 'Executive Suite', title: 'Coaching & Actions', surfaceName };
  }
  if (path.startsWith('/owner/benchmarking')) {
    return { eyebrow: 'Executive Suite', title: 'Benchmarking', surfaceName };
  }
  if (path.startsWith('/owner/briefing')) {
    return { eyebrow: 'Executive Suite', title: 'Agent Briefing', surfaceName };
  }
  if (path.startsWith('/owner/training-dna')) {
    return { eyebrow: 'Executive Suite', title: 'Training & Company Information', surfaceName };
  }
  if (path.startsWith('/owner/leaderboards')) {
    return { eyebrow: 'Executive Suite', title: 'Leaderboards', surfaceName };
  }
  if (path.startsWith('/owner/cost-analysis')) {
    return { eyebrow: 'Analytics', title: 'Cost Analysis', surfaceName };
  }
  if (path.startsWith('/owner/managers')) {
    return { eyebrow: 'Operations', title: 'Team & Managers', surfaceName };
  }
  if (path.startsWith('/owner/locations')) {
    return { eyebrow: 'Stores', title: 'Stores & locations', surfaceName };
  }
  if (path === '/owner' || path === '/owner/') {
    return { eyebrow: 'Portfolio', title: 'Portfolio Health', surfaceName };
  }
  if (path.startsWith('/settings')) {
    return { eyebrow: 'Settings', title: 'Settings', surfaceName };
  }
  if (path.startsWith('/billing')) {
    return { eyebrow: 'Billing', title: 'Billing', surfaceName };
  }

  return { eyebrow: 'Owner', title: surfaceName, surfaceName };
}
