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
    <div className="mx-auto w-full max-w-2xl space-y-6">
      {/* Intro: no second background — inherits setup shell */}
      <div className="space-y-4 text-center">
        <ChapterLabel>Chapter four</ChapterLabel>
        <SetupHeroHeadline className="mt-1">Create your course</SetupHeroHeadline>
        <p
          className="mx-auto max-w-[560px] text-[13px] font-normal leading-snug"
          style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
        >
          Generate a tailored module path from Company DNA, or walk through a short guided wizard—then polish
          in the course editor.
        </p>
        <div className="flex justify-center pt-1">
          <SetupChapterProgressBars activeIndex={3} className="max-w-[180px]" />
        </div>
        <div className="flex justify-center pt-2">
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

      {/* Single content surface — avoids stacked muted/elevated/deep boxes */}
      <div className="rounded-xl border border-border bg-card px-5 py-5 shadow-sm dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)] sm:px-6 sm:py-6">
        {mode === 'dna' ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold tracking-tight text-foreground">Fast path</p>
            <p
              className="text-[13px] font-normal leading-snug"
              style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
            >
              Creates six modules from your saved DNA, then runs the standard AI content pass.
            </p>
            <DnaCourseGeneratePanel />
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold tracking-tight text-foreground">Guided wizard</p>
              <p
                className="mt-1 text-[13px] font-normal leading-snug"
                style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
              >
                Answer a few questions—we&apos;ll draft your course structure from your replies.
              </p>
            </div>
            <div className="border-t border-border/80 pt-4 dark:border-white/[0.06]">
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
          className="text-left text-[13px] font-medium text-foreground/70 transition-colors hover:text-foreground dark:text-[var(--sn-text-2)] dark:hover:text-[var(--sn-text-1)]"
        >
          Course management
        </button>
      </div>
    </div>
  );
}
