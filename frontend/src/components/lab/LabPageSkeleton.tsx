'use client';

import { RouteMorphLoading } from '@/components/ui/route-morph-loading';

/** Lab route + client initial load — unified morph loading only. */
export function LabPageSkeleton() {
  return <RouteMorphLoading label="Loading workspace modules" />;
}
