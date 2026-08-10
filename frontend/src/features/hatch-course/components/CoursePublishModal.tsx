'use client';

import { CheckCircle2, XCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { Course } from '@/store/hatchCourseStore';
import { moduleHasCompleteLessons } from '@/features/hatch-course/lib/moduleContentComplete';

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
  const allModulesHaveBlocks = course.modules.every((m) => moduleHasCompleteLessons(m));
  const modulesNotReady = course.modules.filter((m) => m.status !== 'ready');
  const allModulesReady = modulesNotReady.length === 0;
  const hasDescription = Boolean(course.description && course.description.trim().length > 0);
  const incomplete = course.modules.filter((m) => !moduleHasCompleteLessons(m));

  return [
    {
      label: 'Course has modules',
      passed: hasModules,
      hint: hasModules ? undefined : 'Add modules from the curriculum before publishing.',
    },
    {
      label: 'Every module has all lessons with content',
      passed: hasModules && allModulesHaveBlocks,
      hint:
        hasModules && !allModulesHaveBlocks
<<<<<<< HEAD
          ? `${draftWithoutContent.length || 'Some'} module(s) still need lessons , open the curriculum to finish.`
=======
          ? `${incomplete.length || 'Some'} module(s) still need every lesson filled — open the curriculum to finish.`
>>>>>>> 25f913dc10f71e06cd6fa20a6b805fe9fa0ca3c2
          : undefined,
    },
    {
      label: 'Every module is ready',
      passed: hasModules && allModulesReady,
      hint:
        hasModules && !allModulesReady
          ? `${modulesNotReady.length} module${modulesNotReady.length === 1 ? '' : 's'} still ${
              modulesNotReady.length === 1 ? 'needs' : 'need'
            } to be marked Ready.`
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
    <Dialog open={isOpen} onOpenChange={(open) => !open && !publishing && onClose()}>
      <DialogContent
        className="w-full max-w-[520px] gap-0 overflow-hidden rounded-2xl bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[520px]"
        overlayClassName="bg-black/50 backdrop-blur-sm"
      >
        <DialogHeader className="px-6 pb-5 pt-6 text-left sm:px-7 sm:pt-7">
          <div className="mb-4 flex size-11 items-center justify-center rounded-xl bg-[color:var(--bt)] text-[color:var(--blue)]">
            <CheckCircle2 className="size-5" aria-hidden />
          </div>
          <DialogTitle className="text-[22px] font-semibold tracking-[-0.025em] text-[color:var(--t1)]">
            Publish course
          </DialogTitle>
          <DialogDescription className="mt-1 text-[13px] leading-relaxed text-[color:var(--t2)]">
            <span className="font-medium text-[color:var(--t1)]">{course.title}</span>
            {' · '}
            {course.modules.length} module{course.modules.length !== 1 ? 's' : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 pb-6 sm:px-7">
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
            Readiness check
          </h3>
          <ul className="space-y-2">
            {checklist.map((item) => (
              <li
                key={item.label}
                className="flex items-start gap-3 rounded-xl bg-[color:var(--s2)] px-4 py-3"
              >
                {item.passed ? (
                  <CheckCircle2 className="mt-0.5 size-4.5 shrink-0 text-[color:var(--g)]" />
                ) : (
                  <XCircle className="mt-0.5 size-4.5 shrink-0 text-[color:var(--r)]" />
                )}
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-[color:var(--t1)]">{item.label}</p>
                  {!item.passed && item.hint ? (
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[color:var(--t2)]">
                      {item.hint}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-start gap-3 rounded-xl bg-[color:var(--at)] px-4 py-3.5">
            <AlertTriangle className="mt-0.5 size-4.5 shrink-0 text-[color:var(--a)]" />
            <p className="text-[12px] leading-relaxed text-[color:var(--t2)]">
              Publishing makes this course available to assign. The previous live version is
              archived, and enrolled reps move to this version.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 bg-[color:var(--s2)] px-6 py-4 sm:px-7">
          <Button
            variant="ghost"
            onClick={onClose}
            disabled={publishing}
            className="h-9 rounded-lg px-4 text-[13px] font-medium text-[color:var(--t2)] hover:bg-[color:var(--s3)]"
          >
            Cancel
          </Button>
          <Button
            onClick={onPublish}
            disabled={!allPassed || publishing}
            className="h-9 min-w-[118px] rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
          >
            {publishing ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Publishing…
              </>
            ) : (
              'Publish course'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
