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
      <section className="relative overflow-hidden rounded-[10px] border border-border bg-muted px-6 py-8 sm:py-10 dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)]">
        <div className="mx-auto max-w-3xl text-center">
          <ChapterLabel>Chapter four</ChapterLabel>
          <SetupHeroHeadline className="mt-2">Create your course</SetupHeroHeadline>
          <p
            className="mx-auto mt-3 max-w-[600px] text-[13px] font-normal leading-snug text-muted-foreground"
            style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
          >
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
        <div className="rounded-[10px] border border-border bg-muted p-6 sm:p-8 dark:border-white/[0.08] dark:bg-[var(--sn-bg-elevated)]">
          {mode === 'dna' ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold tracking-tight text-foreground">Fast path</p>
              <p
                className="text-[13px] font-normal leading-snug text-muted-foreground"
                style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
              >
                Creates six modules from your saved DNA, then runs the standard AI content pass.
              </p>
              <DnaCourseGeneratePanel />
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm font-semibold tracking-tight text-foreground">Guided wizard</p>
              <p
                className="text-[13px] font-normal leading-snug text-muted-foreground"
                style={{ color: 'var(--sn-text-2, hsl(var(--muted-foreground)))' }}
              >
                Answer a few questions—we&apos;ll draft your course structure from your replies.
              </p>
              <div className="min-h-[200px] rounded-[10px] border border-border bg-background p-4 dark:border-white/10 dark:bg-[var(--sn-bg-deep)]">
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
