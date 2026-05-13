'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { HatchLearnHomeSkeleton } from '@/components/hatch/HatchFullPageSkeleton';
import {
  getMyEnrollments,
  getProgress,
  type MyEnrollmentSummary,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import { HatchCourseLandingPage } from '@/features/hatch-learning/components/HatchCourseLandingPage';

export default function HatchLearnCourseDetailPage() {
  const params = useParams();
  const courseId = typeof params.courseId === 'string' ? params.courseId : params.courseId?.[0] ?? '';

  const enrollmentsQuery = useQuery({
    queryKey: ['hatch-my-enrollments', courseId],
    queryFn: async () => {
      const res = await getMyEnrollments();
      return (res.data ?? []) as MyEnrollmentSummary[];
    },
    enabled: Boolean(courseId),
    staleTime: 60_000,
  });

  const progressQuery = useQuery({
    queryKey: ['hatch-learn-progress', courseId],
    queryFn: async () => {
      const res = await getProgress(courseId);
      if (res.error || !res.data) throw new Error(res.error || 'Course not found');
      return res.data as ProgressOverview;
    },
    enabled: Boolean(courseId),
    staleTime: 30_000,
  });

  const progress = progressQuery.data ?? null;

  const sortedModules = useMemo(
    () => [...(progress?.modules ?? [])].sort((a, b) => a.order_index - b.order_index),
    [progress?.modules],
  );

  const assignedList: MyEnrollmentSummary[] = useMemo(() => {
    const list = enrollmentsQuery.data ?? [];
    if (list.length) return list;
    if (progress?.course_id) {
      return [
        {
          enrollment_id: progress.enrollment_id,
          course_id: progress.course_id,
          course_title: progress.course_title,
          course_description: progress.course_description ?? null,
          status: progress.status,
          completed_modules: progress.completed_modules,
          total_modules: progress.total_modules,
          progress_percent: progress.progress_percent,
          resume_module_id: null,
        },
      ];
    }
    return [];
  }, [enrollmentsQuery.data, progress]);

  const resumeModuleId = assignedList.find((c) => c.course_id === courseId)?.resume_module_id;

  if (!courseId) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <p className="text-sm text-muted-foreground">Invalid course.</p>
      </HatchLearnDashboardShell>
    );
  }

  const showSkeleton = enrollmentsQuery.isPending || progressQuery.isPending;

  if (showSkeleton) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <HatchLearnHomeSkeleton />
      </HatchLearnDashboardShell>
    );
  }

  if (progressQuery.isError || !progress) {
    return (
      <HatchLearnDashboardShell innerClassName="py-6">
        <div className="max-w-lg space-y-4">
          <p className="text-sm text-destructive">
            {(progressQuery.error as Error)?.message || 'This course is not available for your account.'}
          </p>
          <Link href="/hatch/learn" className="text-sm font-semibold text-[color:var(--blue)] hover:underline">
            Back to courses
          </Link>
        </div>
      </HatchLearnDashboardShell>
    );
  }

  return (
    <HatchLearnDashboardShell innerClassName="!px-10 pb-16">
      <HatchCourseLandingPage
        courseId={courseId}
        progress={progress}
        sortedModules={sortedModules}
        assignedList={assignedList}
        resumeModuleId={resumeModuleId}
        dueDate={
          progress.due_date
            ? new Date(progress.due_date).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })
            : undefined
        }
        courseTag={progress.course_tag ?? undefined}
        managerNote={progress.manager_note ?? undefined}
        moduleSteps={progress.module_steps ?? {}}
      />
    </HatchLearnDashboardShell>
  );
}
