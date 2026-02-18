'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Sparkles, Send, BookOpen, Loader2, Eye, Play } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { useHatchLearningStore } from '@/store/hatchLearningStore';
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
    generatingContent,
    publishing,
    error,
    fetchCourse,
    fetchAllCourses,
    fetchDraftCourse,
    fetchActiveCourse,
    addModule,
    deleteModule,
    reorderModules,
    generateContent,
    publishCourse,
    clearError,
  } = useHatchCourseStore();

  const [showPublishModal, setShowPublishModal] = useState(false);
  const [enrolling, setEnrolling] = useState(false);

  useEffect(() => {
    // Fetch all courses for selector
    fetchAllCourses();
    // Try draft first, fall back to active
    fetchDraftCourse().then(() => {
      const { course: c } = useHatchCourseStore.getState();
      if (!c) fetchActiveCourse();
    });
  }, [fetchAllCourses, fetchDraftCourse, fetchActiveCourse]);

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

  const handleGenerateContent = async () => {
    if (!course) return;
    await generateContent(course.id);
  };

  const handlePublish = async () => {
    if (!course) return;
    const success = await publishCourse(course.id);
    if (success) {
      setShowPublishModal(false);
    }
  };

  const handleTryAsLearner = async () => {
    if (!course) return;
    setEnrolling(true);
    try {
      const result = await api.post<{ success: boolean; message: string }>(
        `/api/hatch/admin/dev/self-enroll?course_id=${course.id}`
      );
      if (result.data?.success) {
        // Reset the learning store so it fetches fresh enrollment data
        useHatchLearningStore.getState().reset();
        router.push('/hatch/learn');
      }
    } catch {
      // Ignore errors, just don't redirect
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

  const hasModulesWithoutContent = course.modules.some(
    (m) => m.content_blocks.length === 0
  );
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

      {/* Course Header */}
      <div className="flex items-start justify-between">
        <div>
          {courses.length > 1 && (
            <div className="mb-3">
              <CourseSelector
                courses={courses}
                selectedId={course?.id || null}
                onSelect={(id) => fetchCourse(id)}
              />
            </div>
          )}
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold">{course.title}</h1>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                course.status === 'published'
                  ? 'bg-success/20 text-success'
                  : course.status === 'draft'
                    ? 'bg-muted text-muted-foreground'
                    : 'bg-warning/20 text-warning'
              }`}
            >
              {course.status}
            </span>
            <span className="text-sm text-muted-foreground">v{course.version}</span>
          </div>
          {course.description && (
            <p className="text-muted-foreground">{course.description}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {hasModulesWithoutContent && course.modules.length > 0 && (
            <Button
              onClick={handleGenerateContent}
              disabled={generatingContent}
              variant="outline"
            >
              {generatingContent ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 mr-2" />
              )}
              Generate Content
            </Button>
          )}
          {course.modules.length > 0 && (
            <Link href={`/hatch/admin/preview/${course.modules.sort((a, b) => a.order_index - b.order_index)[0].id}`}>
              <Button variant="outline">
                <Eye className="h-4 w-4 mr-2" />
                Preview Course
              </Button>
            </Link>
          )}
          {course.status === 'published' && (
            <Button
              variant="outline"
              onClick={handleTryAsLearner}
              disabled={enrolling}
            >
              {enrolling ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Play className="h-4 w-4 mr-2" />
              )}
              Try as Learner
            </Button>
          )}
          <Link href={`/hatch/admin/course/edit`}>
            <Button variant="outline">
              <Sparkles className="h-4 w-4 mr-2" />
              Edit with AI
            </Button>
          </Link>
          {canPublish && (
            <Button
              onClick={() => setShowPublishModal(true)}
              className="bg-gradient-primary"
            >
              <Send className="h-4 w-4 mr-2" />
              Publish
            </Button>
          )}
        </div>
      </div>

      {/* Pipeline Path */}
      <AdminPipelineView
        modules={course.modules}
        onEnterModule={(moduleId) => router.push(`/hatch/admin/course/modules/${moduleId}`)}
        onReorder={handleReorder}
        onAddModule={handleAddModule}
        onDeleteModule={handleDeleteModule}
      />

      {/* Bottom Bar */}
      <div className="flex items-center justify-between border-t border-border pt-4">
        <p className="text-sm text-muted-foreground">
          {course.modules.length} module{course.modules.length !== 1 ? 's' : ''}
        </p>
        <Button onClick={() => handleAddModule(course.modules.length - 1)} disabled={saving} variant="outline">
          <Plus className="h-4 w-4 mr-2" />
          Add Module
        </Button>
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
