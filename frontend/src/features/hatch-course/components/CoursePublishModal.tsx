'use client';

import { CheckCircle2, XCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Course } from '@/store/hatchCourseStore';

interface CoursePublishModalProps {
  course: Course;
  isOpen: boolean;
  onClose: () => void;
  onPublish: () => void;
  publishing?: boolean;
}

interface ChecklistItemResult {
  label: string;
  passed: boolean;
}

function getChecklist(course: Course): ChecklistItemResult[] {
  const allModulesReady = course.modules.every((m) => m.status === 'ready');
  const allModulesHaveBlocks = course.modules.every(
    (m) => m.content_blocks && m.content_blocks.length > 0,
  );
  const hasDescription = Boolean(course.description && course.description.trim().length > 0);

  return [
    { label: 'All modules have "ready" status', passed: allModulesReady },
    { label: 'All modules have content blocks', passed: allModulesHaveBlocks },
    { label: 'Course has a description', passed: hasDescription },
  ];
}

export function CoursePublishModal({
  course,
  isOpen,
  onClose,
  onPublish,
  publishing = false,
}: CoursePublishModalProps) {
  if (!isOpen) return null;

  const checklist = getChecklist(course);
  const allPassed = checklist.every((item) => item.passed);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-background/80 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal card */}
      <div className="relative z-10 w-full max-w-md mx-4 p-6 rounded-xl bg-card border border-border shadow-elevated space-y-5">
        {/* Header */}
        <div>
          <h2 className="text-xl font-bold text-foreground">Publish Course</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {course.title} &middot; {course.modules.length} module{course.modules.length !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Pre-publish checklist */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Pre-publish Checklist</h3>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li key={item.label} className="flex items-center gap-2">
                {item.passed ? (
                  <CheckCircle2 className="w-5 h-5 text-success flex-shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-destructive flex-shrink-0" />
                )}
                <span
                  className={`text-sm ${
                    item.passed ? 'text-foreground' : 'text-muted-foreground'
                  }`}
                >
                  {item.label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Warning */}
        <div className="flex items-start gap-3 p-3 rounded-lg bg-warning/10 border border-warning/30">
          <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
          <p className="text-sm text-foreground">
            Publishing will archive the previously published version. Enrolled reps will be
            migrated to the new course version.
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={publishing}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            onClick={onPublish}
            disabled={!allPassed || publishing}
            className="flex-1"
          >
            {publishing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Publishing...
              </>
            ) : (
              'Publish'
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
