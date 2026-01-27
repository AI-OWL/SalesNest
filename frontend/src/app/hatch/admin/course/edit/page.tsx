'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AiEditPanel } from '@/features/hatch-course/components/AiEditPanel';

export default function CourseEditWithAiPage() {
  const router = useRouter();
  const { course, loading, fetchDraftCourse, fetchActiveCourse, fetchCourse } =
    useHatchCourseStore();

  useEffect(() => {
    if (!course) {
      fetchDraftCourse().then(() => {
        const { course: c } = useHatchCourseStore.getState();
        if (!c) fetchActiveCourse();
      });
    }
  }, [course, fetchDraftCourse, fetchActiveCourse]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground mb-4">No course found to edit.</p>
        <Button onClick={() => router.push('/hatch/admin/course')}>
          Go to Course Overview
        </Button>
      </div>
    );
  }

  const handleChangesApplied = () => {
    fetchCourse(course.id);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push('/hatch/admin/course')}
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Course
        </Button>
        <h1 className="text-2xl font-bold">Edit with AI</h1>
      </div>

      {/* Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Current Course Structure */}
        <div className="bg-card border border-border rounded-lg p-6">
          <h2 className="text-lg font-semibold mb-4">Current Course Structure</h2>
          <div className="space-y-3">
            <div>
              <span className="text-sm text-muted-foreground">Title</span>
              <p className="font-medium">{course.title}</p>
            </div>
            {course.description && (
              <div>
                <span className="text-sm text-muted-foreground">Description</span>
                <p className="text-sm">{course.description}</p>
              </div>
            )}
            <div>
              <span className="text-sm text-muted-foreground">
                Modules ({course.modules.length})
              </span>
              <div className="mt-2 space-y-2">
                {course.modules
                  .sort((a, b) => a.order_index - b.order_index)
                  .map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center gap-2 text-sm p-2 rounded bg-surface"
                    >
                      <span className="text-muted-foreground font-mono w-6">
                        {m.order_index}.
                      </span>
                      <span className="flex-1 truncate">{m.title}</span>
                      <span
                        className={`text-xs px-1.5 py-0.5 rounded ${
                          m.status === 'ready'
                            ? 'bg-success/20 text-success'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        {m.status}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.content_blocks.length} blocks
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right: AI Edit Panel */}
        <AiEditPanel
          courseId={course.id}
          course={course}
          onChangesApplied={handleChangesApplied}
        />
      </div>
    </div>
  );
}
