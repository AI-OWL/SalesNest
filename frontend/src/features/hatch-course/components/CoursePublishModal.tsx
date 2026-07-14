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
  hint?: string;
}

function getChecklist(course: Course): ChecklistItemResult[] {
  const hasModules = course.modules.length > 0;
  const allModulesHaveBlocks = course.modules.every(
    (m) => m.content_blocks && m.content_blocks.length > 0,
  );
  const hasDescription = Boolean(course.description && course.description.trim().length > 0);
  const draftWithoutContent = course.modules.filter(
    (m) => m.status === 'draft' && !(m.content_blocks && m.content_blocks.length > 0),
  );

  return [
    {
      label: 'Course has modules',
      passed: hasModules,
      hint: hasModules ? undefined : 'Add modules from the curriculum before publishing.',
    },
    {
      label: 'Every module has lessons',
      passed: hasModules && allModulesHaveBlocks,
      hint:
        hasModules && !allModulesHaveBlocks
          ? `${draftWithoutContent.length || 'Some'} module(s) still need lessons — open the curriculum to finish.`
          : undefined,
    },
    {
      label: 'Course has a description',
      passed: hasDescription,
      hint: hasDescription ? undefined : 'Add a short description so reps know what this course covers.',
    },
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
      <div
        className="absolute inset-0 bg-background/90"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-md mx-4 p-6 rounded-xl bg-card border border-border shadow-elevated space-y-5">
        <div>
          <h2 className="text-xl font-bold text-foreground">Publish</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {course.title} &middot; {course.modules.length} module{course.modules.length !== 1 ? 's' : ''}
          </p>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">Before you publish</h3>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li key={item.label} className="space-y-0.5">
                <div className="flex items-center gap-2">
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
                </div>
                {!item.passed && item.hint ? (
                  <p className="pl-7 text-xs text-muted-foreground">{item.hint}</p>
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-start gap-3 p-3 rounded-lg bg-warning/10 border border-warning/30">
          <AlertTriangle className="w-5 h-5 text-warning flex-shrink-0 mt-0.5" />
          <p className="text-sm text-foreground">
            Publishing makes this course available to assign. Any previously live version for
            your org is archived, and enrolled reps move to this version.
          </p>
        </div>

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
                Publishing…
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
