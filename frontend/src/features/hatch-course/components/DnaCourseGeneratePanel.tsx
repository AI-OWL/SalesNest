'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  fetchDnaModuleGenerationJobStatus,
  generateCourseModulesFromDna,
} from '@/features/hatch-admin/api';
import { api } from '@/lib/api/authFetch';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { verifyLibraryCourseExists } from '@/lib/library/fetchLibraryCourseById';
import { useHatchSetupPaths } from '@/lib/hooks/useHatchSetupPaths';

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
  const [contentAlreadyFilled, setContentAlreadyFilled] = useState(false);
  const [courseId, setCourseId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerateModules = async () => {
    setGeneratingModules(true);
    setError(null);
    setContentAlreadyFilled(false);
    try {
      const res = await generateCourseModulesFromDna();
      if (res.error) {
        setError(res.error || 'Could not generate modules. Complete Company DNA and try again.');
        return;
      }
      let courseIdResolved: string | null = null;
      if (res.status === 202 && res.data && 'queued' in res.data && res.data.queued) {
        const jobId = res.data.job_id;
        const pollIntervalMs = 2000;
        const maxAttempts = 240;
        for (let i = 0; i < maxAttempts; i++) {
          const statusRes = await fetchDnaModuleGenerationJobStatus(jobId);
          if (statusRes.error) {
            setError(statusRes.error);
            return;
          }
          const st = statusRes.data?.status;
          if (st === 'failed') {
            setError(statusRes.data?.error || 'Module generation failed.');
            return;
          }
          if (st === 'succeeded' && statusRes.data?.course_id) {
            courseIdResolved = statusRes.data.course_id;
            break;
          }
          await new Promise((r) => setTimeout(r, pollIntervalMs));
        }
        if (!courseIdResolved) {
          setError('Module generation is still running. Refresh this page and try again in a few minutes.');
          return;
        }
      } else if (res.data && 'course_id' in res.data) {
        courseIdResolved = res.data.course_id;
      }
      if (!courseIdResolved) {
        setError('Could not generate modules. Complete Company DNA and try again.');
        return;
      }
      const verified = await verifyLibraryCourseExists(courseIdResolved);
      if (!verified.exists) {
        setError(verified.error ?? 'Modules were generated but the course is not in your library yet.');
        return;
      }
      setCourseId(courseIdResolved);
      setModulesDone(true);
      await fetchCourse(courseIdResolved);
      const c = useHatchCourseStore.getState().course;
      const hasBlocks =
        c?.id === courseIdResolved &&
        (c.modules?.length ?? 0) > 0 &&
        c.modules!.every((m) => (m.content_blocks?.length ?? 0) > 0);
      setContentAlreadyFilled(!!hasBlocks);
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
    <div className="space-y-4 overflow-visible rounded-xl border border-dashed border-border/80 bg-card p-6 dark:border-white/[0.08]">
      <div className="flex items-start gap-3">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-lg shrink-0"
          style={{ background: 'var(--sn-red-soft)' }}
        >
          <Sparkles className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-foreground">Generate from Company DNA</h2>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
            Skip the conversation wizard: create six company-specific modules from your saved Company DNA,
            then run the standard AI content pass for the draft course.
          </p>
        </div>
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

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
        {modulesDone && courseId && !contentAlreadyFilled && (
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
        {modulesDone && courseId && contentAlreadyFilled && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              void (async () => {
                const verified = await verifyLibraryCourseExists(courseId);
                if (!verified.exists) {
                  setError(verified.error ?? 'Course is not available yet.');
                  return;
                }
                await fetchCourse(courseId);
                await fetchCourseWithFallback();
                router.push(paths.courseOverview);
              })();
            }}
          >
            Open course
          </Button>
        )}
      </div>
    </div>
  );
}
