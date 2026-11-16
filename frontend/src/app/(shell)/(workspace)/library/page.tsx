'use client';

import { libraryGetModules, libraryGetTracks } from '@/lib/library/libraryMockStore';
import { LibraryPageGate } from '@/components/library/LibraryPageGate';
import { useOwnerTrainingHubRedirect } from '@/components/owner/OwnerWorkspaceLegacyRedirect';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { isOwnerRole } from '@/lib/auth/roles';

/** Client-only shell — avoids `force-dynamic` RSC + Supabase on every sidebar click. */
export default function LibraryPage() {
  const role = useAuthRole();
  useOwnerTrainingHubRedirect('courses', isOwnerRole(role));
  if (isOwnerRole(role)) return null;
  return (
    <LibraryPageGate
      initialModules={libraryGetModules()}
      initialTracks={libraryGetTracks()}
      initialCourses={[]}
    />
  );
}
