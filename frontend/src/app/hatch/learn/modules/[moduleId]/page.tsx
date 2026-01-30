'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, ArrowLeft } from 'lucide-react';
import { useHatchLearningStore } from '@/store/hatchLearningStore';
import {
  LessonView,
  MilestoneCallSection,
  AssessmentQuizSection,
  ModuleCompletionBanner,
} from '@/features/hatch-learning';

export default function ModuleLearningPage() {
  const params = useParams();
  const router = useRouter();
  const moduleId = params.moduleId as string;

  const {
    currentModule,
    moduleLoading,
    error,
    startModule,
    fetchModule,
    completeBlock,
    submitInlineQuiz,
    submitAssessmentQuiz,
    startMilestoneCall,
    completeMilestoneCall,
    startInlineCall,
    completeInlineCall,
    completeModule,
  } = useHatchLearningStore();

  const [moduleCompleted, setModuleCompleted] = useState(false);
  const [completionResult, setCompletionResult] = useState<{
    next_module_id: string | null;
    is_last_module: boolean;
    course_completed: boolean;
  } | null>(null);

  useEffect(() => {
    if (moduleId) {
      startModule(moduleId);
    }
  }, [moduleId, startModule]);

  const handleBlockComplete = useCallback(
    (blockId: string) => {
      completeBlock(blockId);
    },
    [completeBlock]
  );

  const handleQuizSubmit = useCallback(
    async (blockId: string, answers: Array<{ question_id: string; selected_answer: string }>) => {
      await submitInlineQuiz(moduleId, blockId, answers);
    },
    [moduleId, submitInlineQuiz]
  );

  const handleCallStart = useCallback(
    async (blockId: string) => {
      return await startInlineCall(moduleId, blockId);
    },
    [moduleId, startInlineCall]
  );

  const handleCallComplete = useCallback(
    async (blockId: string, data: { score?: number; objectives_met?: Record<string, unknown>; duration_seconds?: number }) => {
      await completeInlineCall(moduleId, blockId, data);
      // Refresh module to get updated progress
      fetchModule(moduleId);
    },
    [moduleId, completeInlineCall, fetchModule]
  );

  const handleMilestoneCallStart = useCallback(async () => {
    return await startMilestoneCall(moduleId);
  }, [moduleId, startMilestoneCall]);

  const handleMilestoneCallComplete = useCallback(
    async (data: {
      score?: number;
      objectives_met?: Record<string, unknown>;
      duration_seconds?: number;
    }) => {
      await completeMilestoneCall(moduleId, data);
      fetchModule(moduleId);
    },
    [moduleId, completeMilestoneCall, fetchModule]
  );

  const handleAssessmentSubmit = useCallback(
    async (answers: Array<{ question_id: string; selected_answer: string }>) => {
      await submitAssessmentQuiz(moduleId, answers);
    },
    [moduleId, submitAssessmentQuiz]
  );

  const handleModuleComplete = useCallback(async () => {
    const result = await completeModule(moduleId);
    if (result) {
      setModuleCompleted(true);
      setCompletionResult({
        next_module_id: result.next_module_id,
        is_last_module: result.is_last_module,
        course_completed: result.course_completed,
      });
    }
  }, [moduleId, completeModule]);

  const handleNext = useCallback(() => {
    if (completionResult?.next_module_id) {
      router.push(`/hatch/learn/modules/${completionResult.next_module_id}`);
    }
  }, [completionResult, router]);

  const handleGraduate = useCallback(() => {
    router.push('/hatch/learn/complete');
  }, [router]);

  if (moduleLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6 text-center">
        <p className="text-destructive">{error}</p>
      </div>
    );
  }

  if (!currentModule) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-center">
        <p className="text-muted-foreground">Module not found.</p>
      </div>
    );
  }

  // Check if all content blocks, milestone call, and assessment are done
  const allBlocksDone =
    currentModule.content_blocks.length === 0 ||
    currentModule.content_blocks.every((b) => b.is_completed);
  const milestoneDone =
    !currentModule.has_milestone_call || currentModule.milestone_call_passed === true;
  const assessmentDone =
    !currentModule.has_assessment_quiz || currentModule.assessment_quiz_passed === true;
  const canComplete =
    allBlocksDone && milestoneDone && assessmentDone && currentModule.progress_status !== 'completed';

  return (
    <div className="space-y-8">
      {/* Back navigation */}
      <button
        onClick={() => router.push('/hatch/learn')}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Course
      </button>

      {/* Module header */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{currentModule.title}</h1>
        {currentModule.description && (
          <p className="mt-2 text-muted-foreground">{currentModule.description}</p>
        )}
      </div>

      {/* Content blocks */}
      <LessonView
        blocks={currentModule.content_blocks}
        onBlockComplete={handleBlockComplete}
        onQuizSubmit={handleQuizSubmit}
        onCallStart={handleCallStart}
        onCallComplete={handleCallComplete}
      />

      {/* Milestone Call Section */}
      {currentModule.has_milestone_call && (
        <MilestoneCallSection
          callConfig={currentModule.milestone_call_config}
          progress={{
            passed: currentModule.milestone_call_passed,
            score: currentModule.milestone_call_score,
            attempts: currentModule.milestone_call_attempts,
          }}
          canRetry={currentModule.milestone_call_passed !== true}
          onStart={handleMilestoneCallStart}
          onComplete={handleMilestoneCallComplete}
        />
      )}

      {/* Assessment Quiz Section */}
      {currentModule.has_assessment_quiz && (
        <AssessmentQuizSection
          quizConfig={currentModule.assessment_quiz_config}
          progress={{
            passed: currentModule.assessment_quiz_passed,
            score: currentModule.assessment_quiz_score,
            attempts: currentModule.assessment_quiz_attempts,
          }}
          canRetry={currentModule.assessment_quiz_passed !== true}
          onSubmit={handleAssessmentSubmit}
        />
      )}

      {/* Complete Module Button */}
      {canComplete && !moduleCompleted && (
        <div className="flex justify-center pt-4">
          <button
            onClick={handleModuleComplete}
            className="rounded-lg bg-primary px-8 py-3 text-lg font-semibold text-primary-foreground hover:bg-primary-hover transition-colors"
          >
            Complete Module
          </button>
        </div>
      )}

      {/* Completion Banner */}
      {moduleCompleted && completionResult && (
        <ModuleCompletionBanner
          moduleTitle={currentModule.title}
          nextModuleId={completionResult.next_module_id}
          isLastModule={completionResult.is_last_module}
          courseCompleted={completionResult.course_completed}
          onNext={handleNext}
          onGraduate={handleGraduate}
        />
      )}
    </div>
  );
}
