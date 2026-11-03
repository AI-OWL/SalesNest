'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchRepHomeEnrolledCourses } from '@/features/home/repHomeEnrolledCourses';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';
import {
  getStoredRepHomeEnrollmentId,
  setStoredRepHomeEnrollmentId,
} from '@/features/home/repHomeQueries';

export type RepCourseEnrollmentOption = {
  enrollmentId: string;
  title: string;
};

export function useRepCourseEnrollmentPicker(userId: string | undefined, enabled: boolean) {
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string | null>(null);

  const { data: enrollments, isPending } = useQuery({
    queryKey: ['course-analytics-enrollments', userId],
    queryFn: async () => {
      const rows = await fetchRepHomeEnrolledCourses();
      return rows
        .filter((row) => Boolean(row.enrollmentId))
        .map((row) => ({
          enrollmentId: row.enrollmentId,
          title: formatLibraryCourseTitle(row.course.title || 'Training program'),
        }));
    },
    enabled,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!enrollments?.length) return;
    const stored = getStoredRepHomeEnrollmentId(userId);
    const match =
      (selectedEnrollmentId && enrollments.some((row) => row.enrollmentId === selectedEnrollmentId)
        ? selectedEnrollmentId
        : null) ??
      (stored && enrollments.some((row) => row.enrollmentId === stored) ? stored : null) ??
      enrollments[0]?.enrollmentId;
    if (match && match !== selectedEnrollmentId) setSelectedEnrollmentId(match);
  }, [enrollments, selectedEnrollmentId, userId]);

  const selectEnrollment = (id: string) => {
    setSelectedEnrollmentId(id);
    if (userId) setStoredRepHomeEnrollmentId(userId, id);
  };

  return {
    enrollments: enrollments ?? [],
    selectedEnrollmentId,
    selectEnrollment,
    showSelect: (enrollments?.length ?? 0) > 1,
    ready: !isPending,
  };
}
