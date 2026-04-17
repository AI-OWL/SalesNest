'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { generateCourseModulesFromDna } from '@/features/hatch-admin/api';
import { api } from '@/lib/api/authFetch';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';
import { cn } from '@/lib/utils';

/**
 * Optional fast path on Create Course: scaffold modules from Company DNA, then generate AI content.
 */
export function DnaCourseGeneratePanel() {
  const router = useRouter();
  const paths = useHatchSetupPaths();
  const { fetchCourse, fetchCourseWithFallback } = useHatchCourseStore();
  const [generatingModules, setGeneratingModules] = useState(false);
  const [generatingContent, setGeneratingContent] = useState(false);
  const [modulesDone, setModulesDone] = useState(false);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateModules = async () => {
    setGeneratingModules(true);
    setError(null);
    try {
      const res = await generateCourseModulesFromDna();
      if (res.error || !res.data?.course_id) {
        setError(res.error || 'Could not generate modules. Complete Company DNA and try again.');
        return;
      }
      setCourseId(res.data.course_id);
      setModulesDone(true);
      await fetchCourse(res.data.course_id);
    } catch {
      setError('Module generation failed.');
    } finally {
      setGeneratingModules(false);
    }
  };

  const handleGenerateContent = async () => {
    if (!courseId) return;
    setGeneratingContent(true);
    setError(null);
    try {
      const res = await api.post(`/api/hatch/courses/${courseId}/generate-content`);
      if (res.error) {
        setError(res.error || 'Content generation failed.');
        return;
      }
      await fetchCourse(courseId);
      await fetchCourseWithFallback();
      router.push(paths.courseOverview);
    } catch {
      setError('Content generation failed.');
    } finally {
      setGeneratingContent(false);
    }
  };

  return (
    <div
      className={cn(
        'space-y-4 overflow-visible rounded-xl border border-border/60 p-6 shadow-sm dark:border-white/[0.07]',
        'border-l-[3px] border-l-violet-500/70 bg-gradient-to-br from-violet-500/[0.1] via-transparent to-transparent dark:border-violet-400/55 dark:from-violet-500/14',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-800 dark:text-violet-200">
          <Sparkles className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">Generate from Company DNA</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Skip the conversation wizard: create six company-specific modules from your saved Company DNA,
            then run the standard AI content pass for the draft course.
          </p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-4 py-3 text-sm text-[var(--sn-red)] shadow-sm"
        >
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={handleGenerateModules}
          disabled={generatingModules || generatingContent}
        >
          {generatingModules ? (
            <>
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              Generating modules…
            </>
          ) : (
            'Generate modules'
          )}
        </Button>
        {modulesDone && courseId && (
          <Button
            type="button"
            variant="secondary"
            onClick={handleGenerateContent}
            disabled={generatingContent}
          >
            {generatingContent ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Generating content…
              </>
            ) : (
              'Generate all content'
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
