'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ConversationalWizard } from '@/features/hatch-course/components/ConversationalWizard';
import { DnaCourseGeneratePanel } from '@/features/hatch-course/components/DnaCourseGeneratePanel';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import {
  ChapterLabel,
  SetupHeadline,
  DnaLiveAiTips,
  SegmentedControl,
  SetupAiCoachBanner,
} from '@/features/hatch-setup/components';
import { getCourseCreateCoachInsight, getCourseCreateLiveTipLines } from '@/features/hatch-setup/lib/hatchSetupInsights';
import { CourseAudienceContextBanner } from '@/features/hatch-admin/components/CourseAudienceContextBanner';
import { HatchLeadLibraryPageChrome } from '@/components/hatch/HatchLeadLibraryPageChrome';
import {
  HATCH_SETUP_FLOW_CONTENT_MAX,
  HATCH_SETUP_FLOW_FOOTER_BAR_CLASS,
  HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS,
  HATCH_SETUP_FLOW_MAIN_SHELL_CLASS,
} from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';

type CreateMode = 'dna' | 'wizard';

export default function CreateCoursePage() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { isSetup } = paths;
  const { reset } = useHatchCourseStore();
  const [mode, setMode] = useState<CreateMode>('wizard');

  useEffect(() => {
    reset();
  }, [reset]);

  const createLiveTips = useMemo(() => getCourseCreateLiveTipLines(mode), [mode]);

  const pageBody = (
    <div className={cn('mx-auto w-full', HATCH_SETUP_FLOW_CONTENT_MAX)}>
      <Suspense fallback={null}>
        <CourseAudienceContextBanner />
      </Suspense>

      <header className="mb-8 mt-2 space-y-3">
        <ChapterLabel>Chapter four</ChapterLabel>
        <SetupHeadline className="text-balance text-[1.625rem] font-semibold sm:text-[1.75rem]">
          Create your course
        </SetupHeadline>
        <div className={HATCH_SETUP_FLOW_HEADLINE_ACCENT_CLASS} aria-hidden />
        <p className="max-w-3xl text-[15px] font-normal leading-relaxed text-muted-foreground">
          Generate a tailored module path from Company DNA, or walk through a short guided wizard—then polish in
          the course editor.
        </p>
      </header>

      <div className="mb-6">
        <SetupAiCoachBanner>{getCourseCreateCoachInsight()}</SetupAiCoachBanner>
      </div>

      <div className="mb-8 border-b border-border/60 pb-8 dark:border-white/[0.06]">
        <SegmentedControl<CreateMode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'wizard', label: 'Use guided wizard' },
            { value: 'dna', label: 'Generate from DNA' },
          ]}
        />
      </div>

      <div className="flex flex-col gap-6">
        <div className={HATCH_SETUP_FLOW_MAIN_SHELL_CLASS}>
          <div className="relative space-y-5 p-5 sm:p-6">
            <DnaLiveAiTips title="Suggestions for this step" lines={createLiveTips} />
            {mode === 'dna' ? (
              <DnaCourseGeneratePanel />
            ) : (
              <>
                <div className="border-b border-border/50 pb-5 dark:border-white/[0.06]">
                  <h2 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">Guided wizard</h2>
                  <p className="mt-1 text-[14px] font-normal leading-relaxed text-muted-foreground">
                    Answer a few questions—we&apos;ll draft your course structure from your replies.
                  </p>
                </div>
                <ConversationalWizard />
              </>
            )}
          </div>
        </div>

        <div className={HATCH_SETUP_FLOW_FOOTER_BAR_CLASS}>
          <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" onClick={() => router.push(paths.configure)}>
            Back
          </Button>
          <button
            type="button"
            onClick={() => router.push(paths.courseOverview)}
            className="text-right text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground sm:min-w-[140px]"
          >
            Course management
          </button>
        </div>
      </div>
    </div>
  );

  return isSetup ? pageBody : <HatchLeadLibraryPageChrome>{pageBody}</HatchLeadLibraryPageChrome>;
}
