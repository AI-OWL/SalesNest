'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ConversationalWizard } from '@/features/hatch-course/components/ConversationalWizard';

export default function CreateCoursePage() {
  const router = useRouter();
  const { reset } = useHatchCourseStore();

  // Reset store state on mount to ensure clean wizard start
  useEffect(() => {
    reset();
  }, [reset]);

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/hatch/admin/course')}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        <h1 className="text-2xl font-bold">Create Course</h1>
      </div>

      {/* Conversational Wizard */}
      <ConversationalWizard />
    </div>
  );
}
