'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { ConversationalWizard } from '@/features/hatch-course/components/ConversationalWizard';
import { DnaCourseGeneratePanel } from '@/features/hatch-course/components/DnaCourseGeneratePanel';
import { appendQueryParam, useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeroHeadline,
  SegmentedControl,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getCourseCreateCoachInsight } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { CourseAudienceContextBanner } from '@/features/hatch-admin/components/CourseAudienceContextBanner';
import { HATCH_COMMAND_LIGHT_PANEL_CLASS } from '@/components/hatch/hatchUiTokens';

type CreateMode = 'dna' | 'wizard';

function CreateCourseContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const paths = useHatchSetupPaths();
  const isDnaPath = searchParams.get('source') === 'dna';

  const [mode, setMode] = useState<CreateMode>(isDnaPath ? 'dna' : 'wizard');

  useEffect(() => {
    if (isDnaPath) setMode('dna');
  }, [isDnaPath]);

  const goToGuidedWizard = () => {
    setMode('wizard');
    router.replace(pathname, { scroll: false });
  };

  const backHref = isDnaPath && mode === 'dna' ? appendQueryParam(paths.configure, 'fromDna', '1') : paths.configure;

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <Suspense fallback={null}>
        <CourseAudienceContextBanner />
      </Suspense>
      <div className="space-y-4 text-center">
        <ChapterLabel>Step 2 of 2</ChapterLabel>
        <SetupHeroHeadline className="mt-1">Create your course</SetupHeroHeadline>
        <p className="mx-auto max-w-[560px] text-[13px] font-normal leading-snug text-muted-foreground">
          {isDnaPath && mode === 'dna' ? (
            <>
              You&rsquo;re on the <strong>Company DNA</strong> path: we generate a module line from your saved
              profile — then you refine in the course editor. This is <strong>not</strong> the Q&amp;A guided flow
              (that&rsquo;s a separate way to shape a course from your answers to questions).
            </>
          ) : (
            <>
              Generate a tailored module path from Company DNA, or walk through a short guided wizard of
              questions — then polish in the course editor.
            </>
          )}
        </p>
        <div className="mx-auto max-w-[560px] pt-3">
          <SetupAiCoachBanner>{getCourseCreateCoachInsight()}</SetupAiCoachBanner>
        </div>
        {isDnaPath && mode === 'dna' ? (
          <p className="mx-auto max-w-[520px] pt-2 text-left text-[12px] leading-snug text-muted-foreground sm:text-center [text-wrap:pretty]">
            After modules are generated, you&rsquo;ll go straight to editing. Prefer to draft from interview-style
            questions?{' '}
            <button type="button" className="font-medium text-foreground underline underline-offset-2 hover:text-primary" onClick={goToGuidedWizard}>
              Switch to the guided Q&amp;A wizard
            </button>
            .
          </p>
        ) : (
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
        )}
      </div>

      <div className="px-1 py-1 sm:px-0 sm:py-0">
        {mode === 'dna' ? (
          <div className={HATCH_COMMAND_LIGHT_PANEL_CLASS}>
            <div className="space-y-3">
              <p className="text-sm font-semibold tracking-tight text-foreground">Modules from your DNA</p>
              <p className="text-[13px] font-normal leading-snug text-muted-foreground">
                Creates six modules from your saved Company DNA, then runs the standard AI content pass. You
                can edit modules and lessons next.
              </p>
              <DnaCourseGeneratePanel />
            </div>
          </div>
        ) : (
          <div className={HATCH_COMMAND_LIGHT_PANEL_CLASS}>
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold tracking-tight text-foreground">Guided Q&amp;A wizard</p>
                <p className="mt-1 text-[13px] font-normal leading-snug text-muted-foreground">
                  Answer a few questions — we&rsquo;ll draft your course structure from your replies (a different path
                  from one-click generation from Company DNA).
                </p>
              </div>
              <div className="border-t border-border/60 pt-4">
                <ConversationalWizard />
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="outline" className="rounded-xl" onClick={() => router.push(backHref)}>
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

export default function CreateCoursePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-2xl py-12 text-center text-sm text-muted-foreground">Loading course setup…</div>
      }
    >
      <CreateCourseContent />
    </Suspense>
  );
}
