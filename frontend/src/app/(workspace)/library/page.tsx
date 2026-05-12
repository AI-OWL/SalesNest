import { Suspense } from 'react';
import { getLibraryPageData } from '@/lib/library/getLibraryPageData';
import { LibraryPageGate } from '@/components/library/LibraryPageGate';

export const dynamic = 'force-dynamic';

export default async function LibraryPage() {
  const { modules, tracks, courses } = await getLibraryPageData();
  return (
    <Suspense fallback={<div className="min-h-[50vh] bg-[color:var(--bg)]" aria-hidden />}>
      <LibraryPageGate initialModules={modules} initialTracks={tracks} initialCourses={courses} />
    </Suspense>
  );
}
