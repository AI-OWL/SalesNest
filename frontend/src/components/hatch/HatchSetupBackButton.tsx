'use client';

import { usePathname } from 'next/navigation';
import { BackButton } from '@/components/navigation/BackButton';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

/**
 * Setup wizard: previous step, or dashboard on first step.
 */
export function HatchSetupBackButton() {
  const pathname = usePathname() || '';
  const paths = useHatchSetupPaths();

  if (!paths.isSetup) {
    return null;
  }

  const order = [
    paths.dna,
    paths.messaging,
    paths.configure,
    paths.courseCreate,
    paths.invite,
  ];
  const idx = order.indexOf(pathname);
  if (idx <= 0) {
    return <BackButton overrideTo="/dashboard" label="Back" />;
  }
  return <BackButton overrideTo={order[idx - 1]} label="Back" />;
}
