'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Sparkles, Send, BookOpen, Loader2, GraduationCap, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import {
  devSelfEnroll,
  dismissCurriculumRegen,
  generateCourseModulesFromDna,
} from '@/features/hatch-admin/api';
import { AdminPipelineView } from '@/features/hatch-course/components/AdminPipelineView';
import { CoursePublishModal } from '@/features/hatch-course/components/CoursePublishModal';
import { CourseSelector } from '@/features/hatch-course/components/CourseSelector';

export default function CourseOverviewPage() {
  const router = useRouter();
  const {
    course,
    courses,
    loading,
    saving,
    publishing,
    error,
    initialized,
    fetchCourse,
    fetchAllCourses,
    fetchCourseWithFallback,
    addModule,
    updateModule,
    deleteModule,
    reorderModules,
    publishCourse,
    clearError,
  } = useHatchCourseStore();

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const [learnerError, setLearnerError] = useState<string | null>(null);
  const [curriculumBannerBusy, setCurriculumBannerBusy] = useState(false);

  const { companyDna, fetchCompanyDna } = useHatchAdminStore();

  useEffect(() => {
    void fetchCompanyDna();
  }, [fetchCompanyDna]);

  const curriculumSector = (() => {
    const raw = companyDna?.ai_insights;
    if (!raw || typeof raw !== 'object') return null;
    const cs = (raw as Record<string, unknown>).curriculum_sector;
    if (!cs || typeof cs !== 'object') return null;
    return cs as { needs_regen?: boolean; previous_sector_id?: string | null; current_sector_id?: string | null };
  })();

  useEffect(() => {
    if (!initialized && !loading) {
      fetchCourseWithFallback();
    }
  }, [initialized, loading, fetchCourseWithFallback]);

  // Always fetch course list independently — initialized guard above
  // only covers the single-course fetch, but we need the full list for the selector
  useEffect(() => {
    fetchAllCourses();
  }, [fetchAllCourses]);

  const handleAddModule = async (afterIndex: number) => {
    if (!course) return;
    const sorted = [...course.modules].sort((a, b) => a.order_index - b.order_index);
    // Compute order_index so the new module lands after afterIndex
    let orderIndex: number;
    if (afterIndex < 0 || sorted.length === 0) {
      orderIndex = 0;
    } else if (afterIndex >= sorted.length - 1) {
      orderIndex = (sorted[sorted.length - 1]?.order_index ?? 0) + 1;
    } else {
      // Insert between afterIndex and afterIndex+1
      orderIndex = Math.floor(
        (sorted[afterIndex].order_index + sorted[afterIndex + 1].order_index) / 2,
      );
      // If the gap is 0, push to afterIndex + 1 and rely on backend ordering
      if (orderIndex === sorted[afterIndex].order_index) {
        orderIndex = sorted[afterIndex].order_index + 1;
      }
    }
    await addModule(course.id, {
      title: 'New Module',
      description: 'Module description',
      order_index: orderIndex,
    });
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!course) return;
    await deleteModule(course.id, moduleId);
  };

  const handleReorder = async (items: { id: string; order_index: number }[]) => {
    if (!course) return;
    await reorderModules(course.id, items);
  };

  const handlePublish = async () => {
    if (!course) return;
    const success = await publishCourse(course.id);
    if (success) {
      setShowPublishModal(false);
    }
  };

  const handleTryAsLearner = async () => {
    if (!course || enrolling) return;
    setEnrolling(true);
    setLearnerError(null);
    try {
      const result = await devSelfEnroll(course.id);
      if (result.error || !result.data?.success) {
        setLearnerError(result.error || result.data?.message || 'Failed to start learner view');
        return;
      }
      router.push('/hatch/learn');
    } catch {
      setLearnerError('Failed to start learner view');
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Empty state - no course exists
  if (!course) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <BookOpen className="h-16 w-16 text-muted-foreground mb-4" />
        <h2 className="text-2xl font-semibold mb-2">No Course Yet</h2>
        <p className="text-muted-foreground mb-6 max-w-md">
          Create your first sales training course using our AI-powered wizard.
          It will guide you through designing the perfect onboarding curriculum.
        </p>
        <Button
          onClick={() => router.push('/hatch/admin/course/create')}
          className="bg-gradient-primary"
          size="lg"
        >
          <Sparkles className="h-5 w-5 mr-2" />
          Create Course with AI
        </Button>
      </div>
    );
  }

  const allModulesReady = course.modules.every((m) => m.status === 'ready');
  const canPublish = course.status === 'draft' && allModulesReady && course.modules.length > 0;

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-4 flex items-center justify-between">
          <p className="text-sm text-destructive">{error}</p>
          <Button variant="ghost" size="sm" onClick={clearError}>
            Dismiss
          </Button>
        </div>
      )}

      {curriculumSector?.needs_regen ? (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex gap-3">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
            <div>
              <p className="text-sm font-semibold text-foreground">Training sector changed</p>
              <p className="mt-1 text-xs text-muted-foreground max-w-xl">
                Your Company DNA sector no longer matches the assumptions baked into this course. Regenerate modules from
                updated DNA, or dismiss if you plan to handle it later.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Button
              variant="outline"
              size="sm"
              disabled={curriculumBannerBusy || !course}
              onClick={async () => {
                setCurriculumBannerBusy(true);
                try {
                  const res = await dismissCurriculumRegen();
                  if (!res.error) await fetchCompanyDna();
                } finally {
                  setCurriculumBannerBusy(false);
                }
              }}
            >
              Dismiss
            </Button>
            <Button
              size="sm"
              className="gap-1.5 bg-gradient-primary"
              disabled={curriculumBannerBusy || !course}
              onClick={async () => {
                setCurriculumBannerBusy(true);
                try {
                  const gen = await generateCourseModulesFromDna();
                  if (!gen.error) {
                    await fetchCourse(course.id);
                    await fetchAllCourses();
                    await dismissCurriculumRegen();
                    await fetchCompanyDna();
                  }
                } finally {
                  setCurriculumBannerBusy(false);
                }
              }}
            >
              {curriculumBannerBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Regenerate from DNA
            </Button>
          </div>
        </div>
      ) : null}

      {/* Course Header */}
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-foreground tracking-tight truncate">{course.title}</h1>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 ${
                course.status === 'published'
                  ? 'bg-success/20 text-success'
                  : course.status === 'draft'
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-warning/20 text-warning'
              }`}
            >
              {course.status}
            </span>
            <span className="text-sm text-muted-foreground shrink-0">v{course.version}</span>
          </div>
          {course.description && (
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{course.description}</p>
          )}
        </div>
        {courses.length > 1 && (
          <CourseSelector
            courses={courses}
            selectedId={course?.id || null}
            onSelect={(id) => fetchCourse(id)}
          />
        )}
      </div>

      {/* Pipeline Path */}
      <AdminPipelineView
        modules={course.modules}
        onEnterModule={(moduleId) => router.push(`/hatch/admin/course/modules/${moduleId}`)}
        onReorder={handleReorder}
        onAddModule={handleAddModule}
        onDeleteModule={handleDeleteModule}
        onUpdateModule={(moduleId, data) => updateModule(course.id, moduleId, data)}
      />

      {/* Bottom Bar */}
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        {learnerError && (
          <p className="text-sm text-destructive" role="alert">
            {learnerError}
          </p>
        )}
        <div className="flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-muted-foreground">
          {course.modules.length} module{course.modules.length !== 1 ? 's' : ''}
        </p>
        <div className="flex items-center gap-2">
          {course.status === 'published' && (
            <Button
              variant="outline"
              onClick={handleTryAsLearner}
              className="gap-2"
              disabled={enrolling}
            >
              {enrolling ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <GraduationCap className="h-4 w-4" />
              )}
              {enrolling ? 'Preparing…' : 'Try as learner'}
            </Button>
          )}
          <Button onClick={() => handleAddModule(course.modules.length - 1)} disabled={saving} variant="outline">
            <Plus className="h-4 w-4 mr-2" />
            Add Module
          </Button>
          {canPublish && (
            <Button
              onClick={() => setShowPublishModal(true)}
              className="bg-primary text-primary-foreground hover:bg-primary-hover shadow-btn-3d"
            >
              <Send className="h-4 w-4 mr-2" />
              Publish
            </Button>
          )}
        </div>
        </div>
      </div>

      {/* Publish Modal */}
      {showPublishModal && (
        <CoursePublishModal
          course={course}
          isOpen={showPublishModal}
          onClose={() => setShowPublishModal(false)}
          onPublish={handlePublish}
          publishing={publishing}
        />
      )}
    </div>
  );
}
