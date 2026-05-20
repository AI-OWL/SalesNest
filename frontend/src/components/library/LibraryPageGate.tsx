'use client';

import type { LearningTrack, TrainingModule, LibraryCourse } from '@/types/module';
import { useAuthStore } from '@/store/authStore';
import { LibraryBody } from '@/components/library/LibraryBody';
import { SalesRepLibraryPage } from '@/features/module-library/SalesRepLibraryPage';

type LibraryPageGateProps = {
  initialModules: TrainingModule[];
  initialTracks: LearningTrack[];
  initialCourses: LibraryCourse[];
};

export function LibraryPageGate({ initialModules, initialTracks, initialCourses }: LibraryPageGateProps) {
  const role = useAuthStore((s) => s.role);
  if (role === 'salesrep') {
    return <SalesRepLibraryPage initialCourses={initialCourses} />;
  }
  return <LibraryBody initialModules={initialModules} initialTracks={initialTracks} initialCourses={initialCourses} />;
}
