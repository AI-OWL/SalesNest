'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ConversationalWizard } from '@/features/hatch-course/components/ConversationalWizard';
import { DnaCourseGeneratePanel } from '@/features/hatch-course/components/DnaCourseGeneratePanel';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeroHeadline,
  SetupChapterProgressBars,
  SegmentedControl,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getCourseCreateCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { CourseAudienceContextBanner } from '@/features/hatch-admin/components/CourseAudienceContextBanner';

type CreateMode = 'dna' | 'wizard';

export default function CreateCoursePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { reset } = useHatchCourseStore();
  const [mode, setMode] = useState<CreateMode>('wizard');

  useEffect(() => {
    reset();
  }, [reset]);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Suspense fallback={null}>
        <CourseAudienceContextBanner />
      </Suspense>
      {/* Intro: no second background — inherits setup shell */}
      <div className="space-y-4 text-center">
        <ChapterLabel>Chapter four</ChapterLabel>
        <SetupHeroHeadline className="mt-1">Create your course</SetupHeroHeadline>
        <p className="mx-auto max-w-[560px] text-[13px] font-normal leading-snug text-muted-foreground">
          Generate a tailored module path from Company DNA, or walk through a short guided wizard—then polish
          in the course editor.
        </p>
        <div className="flex justify-center pt-1">
          <SetupChapterProgressBars activeIndex={3} className="max-w-[180px]" />
        </div>
        <div className="mx-auto max-w-[560px] pt-3">
          <SetupAiCoachBanner>{getCourseCreateCoachInsight()}</SetupAiCoachBanner>
        </div>
        <div className="flex justify-center pt-2">
          <SegmentedControl<CreateMode>
            value={mode}
            onChange={setMode}
            options={[
              { value: 'wizard', label: 'Use guided wizard' },
              { value: 'dna', label: 'Generate from DNA' },
            ]}
          />
        </div>
      </div>

      {/* Single content surface — avoids stacked muted/elevated/deep boxes */}
      <div className="rounded-xl border border-border bg-card px-5 py-5 shadow-sm sm:px-6 sm:py-6">
        {mode === 'dna' ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold tracking-tight text-foreground">Fast path</p>
            <p className="text-[13px] font-normal leading-snug text-muted-foreground">
              Creates six modules from your saved DNA, then runs the standard AI content pass.
            </p>
            <DnaCourseGeneratePanel />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold tracking-tight text-foreground">Guided wizard</p>
              <p className="mt-1 text-[13px] font-normal leading-snug text-muted-foreground">
                Answer a few questions—we&apos;ll draft your course structure from your replies.
              </p>
            </div>
            <div className="border-t border-border pt-4">
              <ConversationalWizard />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="outline" onClick={() => router.push(paths.configure)}>
          Back
        </Button>
        <button
          type="button"
          onClick={() => router.push(paths.courseOverview)}
          className="text-left text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          Course management
        </button>
      </div>
    </div>
  );
}
