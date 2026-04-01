'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ConversationalWizard } from '@/features/hatch-course/components/ConversationalWizard';
import { DnaCourseGeneratePanel } from '@/features/hatch-course/components/DnaCourseGeneratePanel';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

export default function CreateCoursePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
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
          onClick={() => router.push(paths.courseOverview)}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back
        </Button>
        <h1 className="text-2xl font-bold">Create Course</h1>
      </div>

      <DnaCourseGeneratePanel />

      <div className="relative py-2">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" aria-hidden />
        <p className="relative text-center text-xs text-muted-foreground bg-background w-max mx-auto px-3">
          or use the guided wizard
        </p>
      </div>

      {/* Conversational Wizard */}
      <ConversationalWizard />
    </div>
  );
}
