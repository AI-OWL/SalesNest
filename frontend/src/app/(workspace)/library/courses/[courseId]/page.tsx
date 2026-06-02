'use client';

import { useParams } from 'next/navigation';
import { LibraryCourseDetailClient } from '@/components/library/LibraryCourseDetailClient';

export default function LibraryCourseDetailPage() {
  const params = useParams();
  const courseId = typeof params?.courseId === 'string' ? params.courseId : '';
  if (!courseId) return null;
  return <LibraryCourseDetailClient courseId={courseId} />;
}
