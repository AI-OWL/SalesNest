'use client';

import type { LearningTrack, TrainingModule, LibraryCourse } from '@/types/module';
import { useAuthStore } from '@/store/authStore';
import { LibraryBody } from '@/components/library/LibraryBody';
import { SalesRepLibraryPage } from '@/features/module-library/SalesRepLibraryPage';

type LibraryPageGateProps = {
  initialModules: TrainingModule[];
  initialTracks: LearningTrack[];
  initialCourses: LibraryCourse[];
  embedded?: boolean;
};

export function LibraryPageGate({
  initialModules,
  initialTracks,
  initialCourses,
  embedded = false,
}: LibraryPageGateProps) {
  const role = useAuthStore((s) => s.role);
  if (role === 'salesrep') {
    return <SalesRepLibraryPage initialCourses={initialCourses} />;
  }
  return (
    <LibraryBody
      embedded={embedded}
      initialModules={initialModules}
      initialTracks={initialTracks}
      initialCourses={initialCourses}
    />
  );
}
