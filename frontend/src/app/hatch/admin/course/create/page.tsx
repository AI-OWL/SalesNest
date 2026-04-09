'use client';

import { useEffect, useState } from 'react';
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
} from '@/features/hatch-setup/components';

type CreateMode = 'dna' | 'wizard';

export default function CreateCoursePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { reset } = useHatchCourseStore();
  const [mode, setMode] = useState<CreateMode>('dna');

  useEffect(() => {
    reset();
  }, [reset]);

  return (
    <div className="w-full">
      <section className="relative overflow-hidden rounded-lg border border-border bg-muted/40 px-6 py-8 shadow-sm dark:bg-muted/20 sm:py-10">
        <div className="mx-auto max-w-3xl text-center">
          <ChapterLabel>Chapter four</ChapterLabel>
          <SetupHeroHeadline className="mt-2">Create your course</SetupHeroHeadline>
          <p className="mx-auto mt-3 max-w-[600px] text-sm text-muted-foreground sm:text-base">
            Generate a tailored module path from Company DNA, or walk through a short guided wizard—then polish
            in the course editor.
          </p>
          <div className="mx-auto mt-6 flex justify-center">
            <SetupChapterProgressBars activeIndex={3} />
          </div>
          <div className="mt-6 flex justify-center">
            <SegmentedControl<CreateMode>
              value={mode}
              onChange={setMode}
              options={[
                { value: 'dna', label: 'Generate from DNA' },
                { value: 'wizard', label: 'Use guided wizard' },
              ]}
            />
          </div>
        </div>
      </section>

      <div className="mx-auto mt-8 max-w-[700px]">
        <div className="rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
          {mode === 'dna' ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-foreground">Fast path</p>
              <p className="text-sm text-muted-foreground">
                Creates six modules from your saved DNA, then runs the standard AI content pass.
              </p>
              <DnaCourseGeneratePanel />
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-foreground">Guided wizard</p>
              <p className="text-sm text-muted-foreground">
                Answer a few questions—we&apos;ll draft your course structure from your replies.
              </p>
              <div className="min-h-[200px] rounded-lg border border-border bg-muted/30 p-4 dark:bg-muted/20">
                <ConversationalWizard />
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button variant="outline" onClick={() => router.push(paths.configure)}>
            Back
          </Button>
          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => router.push(paths.courseOverview)}>
            Course management
          </Button>
        </div>
      </div>
    </div>
  );
}
