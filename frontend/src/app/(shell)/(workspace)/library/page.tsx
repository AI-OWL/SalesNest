'use client';

import { libraryGetModules, libraryGetTracks } from '@/lib/library/libraryMockStore';
import { LibraryPageGate } from '@/components/library/LibraryPageGate';

/** Client-only shell — avoids `force-dynamic` RSC + Supabase on every sidebar click. */
export default function LibraryPage() {
  return (
    <LibraryPageGate
      initialModules={libraryGetModules()}
      initialTracks={libraryGetTracks()}
      initialCourses={[]}
    />
  );
}
